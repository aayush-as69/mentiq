import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

// Set isolated data dir BEFORE importing db modules so PGlite mounts into a fresh temp workspace.
const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-integ-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { updatePack, rollbackPack } = await import("../src/packs/install.js");
const { addBundledPack, deletePack } = await import("../src/services/packs.js");
const { saveOnboarding, setActiveSubject } = await import("../src/services/students.js");
const { getLearnerSnapshot } = await import("../src/services/learner.js");
const { recordAnswer } = await import("../src/services/learning.js");
const { getTodayPlan } = await import("../src/services/plan.js");
const { getProgressAnalytics } = await import("../src/services/analytics.js");
const { askTutor, getTutorHistory } = await import("../src/services/tutor.js");
const { getSyllabus, invalidateSyllabus } = await import("../src/services/syllabus.js");
const { users, subjects } = await import("../src/db/schema.js");
const { eq, sql } = await import("drizzle-orm");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Phase 1 integration: migrations, multi-subject isolation, pack update/rollback, and retain-progress", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.ok(local);

  // Onboard with Class 10 Physics
  await saveOnboarding(local.id, {
    name: "Integration Student",
    studyLevel: "school",
    board: "CBSE",
    grade: 10,
    packs: ["class10-physics"],
    skip: true,
    dailyMinutes: 45,
  });

  // Install Data Structures via packs service
  const dsInstall = await addBundledPack(local.id, "data-structures-btech");
  assert.equal(dsInstall.installed, true);
  invalidateSyllabus();

  const allSubjects = await db.select().from(subjects);
  const phySubject = allSubjects.find((s) => s.slug === "physics-10");
  const dsSubject = allSubjects.find((s) => s.slug === "data-structures");
  assert.ok(phySubject && dsSubject);

  // Practice 1 question in Physics and ask Physics tutor
  await setActiveSubject(local.id, phySubject.id);
  const phySyl = await getSyllabus(phySubject.id);
  const phyQ = phySyl.questions[0];
  await recordAnswer({ userId: local.id, questionId: phyQ.id, answer: phyQ.correctAnswer, timeSeconds: 20 });
  await askTutor(local.id, "Explain reflection");
  await getTodayPlan(local.id);

  // Switch to DS and verify isolated attempts, tutor history, and learner model
  await setActiveSubject(local.id, dsSubject.id);
  const dsSnapBefore = await getLearnerSnapshot(local.id);
  assert.equal(dsSnapBefore.subject.id, dsSubject.id);
  assert.equal(dsSnapBefore.assessedCount, 0);
  const dsTutorBefore = await getTutorHistory(local.id, dsSubject.id);
  assert.equal(dsTutorBefore.length, 0);

  const dsSyl = await getSyllabus(dsSubject.id);
  const dsQ = dsSyl.questions.find((q) => q.conceptSlug === "ds-stacks");
  await recordAnswer({ userId: local.id, questionId: dsQ.id, answer: dsQ.correctAnswer, timeSeconds: 25 });
  await askTutor(local.id, "Explain stacks");
  await getTodayPlan(local.id);

  const dsAnalytics = await getProgressAnalytics(local.id, dsSubject.id);
  const phyAnalytics = await getProgressAnalytics(local.id, phySubject.id);
  assert.equal(dsAnalytics.totalAttempts, 1);
  assert.equal(phyAnalytics.totalAttempts, 1);

  // Verify FTS GIN search query works on concepts
  const fts = await db.execute(
    sql`SELECT slug FROM concepts WHERE to_tsvector('english', coalesce(name,'') || ' ' || coalesce(summary,'')) @@ websearch_to_tsquery('english', 'stacks')`,
  );
  assert.ok(fts.rows.some((r) => r.slug === "ds-stacks"));

  // Pack Update: bump DS pack to 1.1.0, preserve ds-stacks mastery, then Rollback to 1.0.0
  const dsJson = JSON.parse(readFileSync(new URL("../packs/data-structures-btech.json", import.meta.url), "utf8"));
  const upgraded = { ...dsJson, version: "1.1.0", description: "Updated DS pack 1.1.0" };
  const upRes = await updatePack("data-structures-btech", upgraded);
  assert.equal(upRes.updated, true);
  assert.equal(upRes.summary.fromVersion, "1.0.0");
  assert.equal(upRes.summary.toVersion, "1.1.0");
  assert.ok(upRes.summary.preservedProgressCount >= 1);

  const rbRes = await rollbackPack("data-structures-btech");
  assert.equal(rbRes.summary.toVersion, "1.0.0");

  // Uninstall DS with retainProgress=true, reinstall, and confirm ds-stacks mastery survives!
  await deletePack(local.id, "data-structures-btech", { retainProgress: true });
  invalidateSyllabus();
  await addBundledPack(local.id, "data-structures-btech");
  invalidateSyllabus();
  const dsSnapAfterReinstall = await getLearnerSnapshot(local.id, (await db.select().from(subjects)).find((s) => s.slug === "data-structures").id);
  const stacksAfter = dsSnapAfterReinstall.conceptBySlug["ds-stacks"];
  assert.ok(stacksAfter.attempts >= 1, "Retained progress should restore attempts upon reinstall");
});
