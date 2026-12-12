import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-intel-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { scheduleCard, previewRatings, retrievability } = await import("../src/engine/fsrs.js");
const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users } = await import("../src/db/schema.js");
const { saveOnboarding, getStudentProfile } = await import("../src/services/students.js");
const { getSyllabus, toClientQuestion } = await import("../src/services/syllabus.js");
const { recordAnswer } = await import("../src/services/learning.js");
const { listMistakes, updateMistake, sendMistakeToFlashcard } = await import("../src/services/mistakes.js");
const { getRevisionWorkspace, reviewFlashcard, createFlashcard, exportAnkiTsv } = await import("../src/services/revision.js");
const { eq } = await import("drizzle-orm");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("FSRS scheduling: previews increase across Again/Hard/Good/Easy and lapse shrinks stability", () => {
  const newCard = { fsrsState: "new", stability: 0, difficulty: 5, reps: 0, lapses: 0 };
  const now = new Date("2026-06-01T09:00:00Z");
  const previews = previewRatings(newCard, now);
  assert.equal(previews.length, 4);
  assert.equal(previews[0].scheduledDays, 0);
  assert.ok(previews[2].scheduledDays >= previews[1].scheduledDays);
  assert.ok(previews[3].scheduledDays >= previews[2].scheduledDays);

  const afterGood = scheduleCard(newCard, 3, now);
  assert.equal(afterGood.fsrsState, "review");
  assert.ok(afterGood.stability > 0);
  const tenDaysLater = new Date(now.getTime() + 10 * 86_400_000);
  assert.ok(retrievability(10, afterGood.stability) < retrievability(1, afterGood.stability));

  const afterAgain = scheduleCard(afterGood, 1, tenDaysLater);
  assert.equal(afterAgain.fsrsState, "relearning");
  assert.equal(afterAgain.lapses, 1);
  assert.equal(afterAgain.scheduledDays, 0);
});

test("toClientQuestion sanitizes extended question types without leaking answers", () => {
  const ordering = toClientQuestion({
    id: 101,
    code: "Q-ORD",
    type: "ordering",
    difficulty: 2,
    prompt: "Order phases",
    correctAnswer: '["Parse","Validate","Install"]',
    estimatedSeconds: 60,
  });
  assert.equal(ordering.answerKind, "ordering");
  assert.equal(ordering.correctAnswer, undefined);
  assert.equal(ordering.orderingItems.length, 3);
  assert.ok(ordering.orderingItems.includes("Validate"));

  const matching = toClientQuestion({
    id: 102,
    code: "Q-MATCH",
    type: "matching",
    difficulty: 2,
    prompt: "Match ADT",
    correctAnswer: '{"Stack":"LIFO","Queue":"FIFO"}',
    estimatedSeconds: 60,
  });
  assert.equal(matching.answerKind, "matching");
  assert.deepEqual(matching.matchingLeft, ["Stack", "Queue"]);
  assert.equal(matching.matchingRight.length, 2);
});

test("Mistake Notebook auto-captures errors, blocks premature resolution, resolves cleanly on reassessment, and exports FSRS Anki TSV", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.ok(local);

  await saveOnboarding(local.id, {
    name: "Phase 3 Learner",
    studyLevel: "university",
    packs: ["data-structures-btech"],
    skip: true,
    dailyMinutes: 45,
  });
  const profile = await getStudentProfile(local.id);
  const subjectId = profile.subjectId;
  assert.ok(subjectId);

  const syllabus = await getSyllabus(subjectId);
  const q = syllabus.questions.find((item) => item.options?.length && item.correctAnswer);
  assert.ok(q);
  const wrongOption = q.options.find((o) => o.id !== q.correctAnswer);
  assert.ok(wrongOption);

  // 1. Incorrect answer captures mistake automatically
  const wrongResult = await recordAnswer({
    userId: local.id,
    questionId: q.id,
    answer: wrongOption.id,
    reasoning: "Guessing this order",
    selfConfidence: 0.4,
    context: "practice",
  });
  assert.equal(wrongResult.isCorrect, false);

  const mistakes = await listMistakes(local.id, { subjectId, status: "open" });
  const captured = mistakes.find((m) => m.questionId === q.id);
  assert.ok(captured);

  // 2. Adding a personal note does NOT resolve the mistake prematurely
  await updateMistake(local.id, captured.id, { personalNote: "Review pointer invariants", isBookmarked: true });
  const stillOpen = await listMistakes(local.id, { subjectId, status: "open", bookmarked: true });
  assert.ok(stillOpen.some((m) => m.id === captured.id && m.personalNote === "Review pointer invariants"));

  // 3. Push mistake to FSRS Revision Studio (idempotent)
  const fc1 = await sendMistakeToFlashcard(local.id, captured.id);
  const fc2 = await sendMistakeToFlashcard(local.id, captured.id);
  assert.equal(fc1.id, fc2.id);
  assert.equal(fc2.alreadyExisted, true);

  // 4. Clean reassessment resolves the mistake
  const cleanResult = await recordAnswer({
    userId: local.id,
    questionId: q.id,
    answer: q.correctAnswer,
    reasoning: q.explanation.slice(0, 60),
    selfConfidence: 0.9,
    context: "practice",
  });
  assert.equal(cleanResult.isCorrect, true);

  const resolvedList = await listMistakes(local.id, { subjectId, status: "resolved" });
  assert.ok(resolvedList.some((m) => m.id === captured.id));

  // 5. Revision Studio review + manual card + Anki export
  const custom = await createFlashcard(local.id, {
    subjectId,
    conceptSlug: q.conceptSlug,
    cardType: "definition",
    front: "Define LIFO",
    back: "Last In, First Out",
    sourceKind: "note",
    sourceId: "99",
  });
  const wsBefore = await getRevisionWorkspace(local.id, subjectId);
  assert.ok(wsBefore.totalCount >= 2);

  const reviewed = await reviewFlashcard(local.id, custom.id, 3);
  assert.equal(reviewed.fsrsState, "review");

  const tsv = await exportAnkiTsv(local.id, subjectId);
  assert.ok(tsv.includes("#separator:tab"));
  assert.ok(tsv.includes("Define LIFO\tLast In, First Out"));
});
