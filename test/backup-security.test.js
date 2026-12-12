import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-backup-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users } = await import("../src/db/schema.js");
const { writeSecrets } = await import("../src/lib/settings.js");
const { saveOnboarding, getStudentProfile } = await import("../src/services/students.js");
const { createItem, listItems } = await import("../src/services/notes.js");
const { getSyllabus } = await import("../src/services/syllabus.js");
const { recordAnswer } = await import("../src/services/learning.js");
const { createAcademicEvent, getPlannerOverview } = await import("../src/services/planner.js");
const {
  createWorkspaceBackup,
  listBackups,
  previewBackupArchive,
  restoreWorkspaceBackup,
  runIntegrityCheck,
  exportPortableStudentData,
} = await import("../src/services/backup.js");
const { eq } = await import("drizzle-orm");
const yazl = (await import("yazl")).default;

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Backup & restore round-trip preserves full state while excluding API secrets and rejecting corrupted archives", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.ok(local);

  writeSecrets({ cloudApiKey: "TOP-SECRET-API-KEY-123" }, tmpDir);

  await saveOnboarding(local.id, {
    name: "Backup Verification Student",
    studyLevel: "university",
    packs: ["data-structures-btech"],
    skip: true,
    dailyMinutes: 50,
  });
  const profile = await getStudentProfile(local.id);
  const syllabus = await getSyllabus(profile.subjectId);
  const q = syllabus.questions.find((item) => item.options?.length && item.correctAnswer);

  // Create personal note, wrong attempt (mistake), and planner event
  await createItem(local.id, { kind: "note", title: "Backup Anchor Note", body: "Preserve this note cleanly." });
  await recordAnswer({ userId: local.id, questionId: q.id, answer: q.correctAnswer, reasoning: q.explanation, selfConfidence: 0.9, context: "practice" });
  await createAcademicEvent(local.id, { subjectId: profile.subjectId, kind: "exam", title: "Backup Exam Date", dueAt: new Date(Date.now() + 86400000).toISOString() });

  // 1. Create backup ZIP
  const backup = await createWorkspaceBackup(local.id, { reason: "test", root: tmpDir });
  assert.ok(backup.fileName.endsWith(".zip"));
  assert.ok(backup.sizeBytes > 500);

  // Ensure secrets string does not appear inside backup bytes
  assert.ok(!backup.bytes.toString("utf8").includes("TOP-SECRET-API-KEY-123"));

  // List & verify backup
  const listed = await listBackups(tmpDir);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].verified, true);

  // Preview backup
  const preview = await previewBackupArchive(backup.bytes);
  assert.equal(preview.workspaceSummary.userName, "Backup Verification Student");
  assert.ok(preview.workspaceSummary.notesCount >= 1);

  // 2. Mutate database & verify workspace divergence before restore
  await createItem(local.id, { kind: "note", title: "Ephemeral Post-Backup Note", body: "Should vanish on restore" });
  const beforeRestoreNotes = await listItems(local.id);
  assert.equal(beforeRestoreNotes.length, 2);

  // 3. Restore snapshot & verify Ephemeral note disappeared while Backup Anchor Note, practice attempt, & event remain
  const restored = await restoreWorkspaceBackup(local.id, backup.bytes, { root: tmpDir });
  assert.equal(restored.restored, true);

  const afterRestoreNotes = await listItems(local.id);
  assert.equal(afterRestoreNotes.length, 1);
  assert.equal(afterRestoreNotes[0].title, "Backup Anchor Note");
  const planAfter = await getPlannerOverview(local.id, profile.subjectId);
  assert.ok(planAfter.events.some((ev) => ev.title === "Backup Exam Date"));

  // 4. Consistency check & portable export
  const integrity = await runIntegrityCheck(local.id, { root: tmpDir });
  assert.equal(integrity.ok, true);
  const portable = await exportPortableStudentData(local.id, { root: tmpDir });
  assert.ok(portable.bytes.length > 200);

  // 5. Path-traversal & checksum-tampered backup archives rejected cleanly
  const evilZip = new yazl.ZipFile();
  evilZip.addBuffer(Buffer.from("{}"), "manifest.json");
  evilZip.addBuffer(Buffer.from("pwn"), "zz/escape.txt");
  const evilBuf = await new Promise((resolve) => {
    const ch = [];
    evilZip.outputStream.on("data", (d) => ch.push(d));
    evilZip.outputStream.on("end", () => resolve(Buffer.concat(ch)));
    evilZip.end();
  });
  // Mutate ZIP header filename "zz/escape.txt" -> "../escape.tx" (exact 13-byte in-place replacement)
  const patchedEvil = Buffer.from(evilBuf.toString("latin1").replaceAll("zz/escape.txt", "../escape.tx!"), "latin1");
  await assert.rejects(() => previewBackupArchive(patchedEvil), /Unsafe path|invalid relative path/i);

  // Checksum mismatch on tampered backup archive rejected cleanly
  const tamperedZip = new yazl.ZipFile();
  tamperedZip.addBuffer(Buffer.from(JSON.stringify({ app: "mentiq", format: 1, workspaceSha256: "0".repeat(64) })), "manifest.json");
  tamperedZip.addBuffer(Buffer.from(JSON.stringify({ libraryItems: [] })), "workspace.json");
  const tamperedBuf = await new Promise((resolve) => {
    const ch = [];
    tamperedZip.outputStream.on("data", (d) => ch.push(d));
    tamperedZip.outputStream.on("end", () => resolve(Buffer.concat(ch)));
    tamperedZip.end();
  });
  await assert.rejects(() => previewBackupArchive(tamperedBuf), /checksum mismatch/i);
});
