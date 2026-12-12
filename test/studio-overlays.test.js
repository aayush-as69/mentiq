import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-studio-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { applyCurriculumOverlay, PRESET_OVERLAYS } = await import("../src/packs/overlays.js");
const { readBundledPack } = await import("../src/packs/install.js");
const { unpackMentiqArchive } = await import("../src/packs/archive.js");
const { validatePackReport } = await import("../src/packs/schema.js");
const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users, installedPacks } = await import("../src/db/schema.js");
const {
  createStudioPack,
  saveStudioPack,
  bumpStudioPackVersion,
  applyOverlayToStudioPack,
  installStudioPack,
  exportStudioPack,
} = await import("../src/services/studio.js");
const { eq } = await import("drizzle-orm");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Curriculum overlays adapt packs cleanly and reject invalid concept references", () => {
  const { pack } = readBundledPack("data-structures-btech");
  const adapted = applyCurriculumOverlay(pack, {
    ...PRESET_OVERLAYS[0],
    university: "Sample State Technical University",
    curriculum: "Adapted 2026 CSE Syllabus",
    exam: { durationMinutes: 90, questionCount: 25, negativeMarking: 0.25, partialMarking: true },
  });
  assert.equal(adapted.audience.university, "Sample State Technical University");
  assert.equal(adapted.exam.negativeMarking, 0.25);
  assert.ok(validatePackReport(adapted).valid);

  assert.throws(
    () =>
      applyCurriculumOverlay(pack, {
        id: "bad-overlay",
        optionalConcepts: ["nonexistent-concept-slug"],
      }),
    /not found/i,
  );
});

test("Pack Studio forks without clashing, bumps versions, installs as Personal pack, and exports valid .mentiqpack", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.ok(local);

  // Fork Class 10 Physics without colliding with original slugs/codes
  const fork = await createStudioPack(local.id, {
    mode: "fork",
    sourcePackId: "class10-physics",
    packId: "my-custom-physics",
    title: "My Custom Physics Copy",
  });
  assert.equal(fork.sourcePackId, "class10-physics");
  assert.equal(fork.content.reviewStatus, "personal");
  assert.ok(fork.validationReport.valid);

  // Edit & version bump
  const edited = { ...fork.content, description: "Customised revision pack with extra examples." };
  await saveStudioPack(local.id, fork.id, edited, "Updated description");
  const bumped = await bumpStudioPackVersion(local.id, fork.id, "minor");
  assert.equal(bumped.version, "0.2.0");

  // Apply overlay cleanly
  const overlaid = await applyOverlayToStudioPack(local.id, fork.id, PRESET_OVERLAYS[0]);
  assert.ok(overlaid.validationReport.valid);

  // Install into local library strictly as reviewStatus: "personal"
  const installed = await installStudioPack(local.id, fork.id);
  assert.ok(installed.subjectId);
  const [row] = await db.select().from(installedPacks).where(eq(installedPacks.packId, "my-custom-physics")).limit(1);
  assert.equal(row.reviewStatus, "personal");
  assert.equal(row.source, "studio");

  // Export .mentiqpack archive & verify integrity
  const exported = await exportStudioPack(local.id, fork.id, "mentiqpack");
  const unpacked = await unpackMentiqArchive(exported.bytes);
  assert.equal(unpacked.pack.id, "my-custom-physics");
  assert.equal(unpacked.pack.version, "0.2.0");
});
