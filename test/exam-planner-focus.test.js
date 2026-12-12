import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-epf-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users } = await import("../src/db/schema.js");
const { saveOnboarding, getStudentProfile } = await import("../src/services/students.js");
const { getSyllabus } = await import("../src/services/syllabus.js");
const { pickQuestionsForBlueprint, startExam, submitExam, getExamResult } = await import("../src/services/exam.js");
const { createAcademicEvent, getPlannerOverview, updateAcademicEvent, generateIcsCalendar } = await import("../src/services/planner.js");
const { startFocusSession, updateFocusSession, getFocusWorkspace } = await import("../src/services/focus.js");
const { eq } = await import("drizzle-orm");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Phase 4 integration: exam blueprint validation, negative marking, planner workload & ICS, and focus sessions", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.ok(local);

  await saveOnboarding(local.id, {
    name: "Exam Planner Tester",
    studyLevel: "university",
    packs: ["data-structures-btech"],
    skip: true,
    dailyMinutes: 30,
  });
  const profile = await getStudentProfile(local.id);
  const subjectId = profile.subjectId;
  const syllabus = await getSyllabus(subjectId);

  // 1. Strict blueprint coverage validation must reject impossible question counts instead of silently generating short exams
  assert.throws(
    () => pickQuestionsForBlueprint(syllabus, { questionCount: 9999, strict: true }),
    /Insufficient validated questions/i,
  );

  // 2. Custom exam with negative marking computes marksObtained, unitBreakdown & difficultyBreakdown
  const unitSlug = syllabus.chapters[0].slug;
  const { attemptId } = await startExam(local.id, {
    subjectId,
    custom: {
      title: "Unit 1 Timed Check",
      kind: "unit",
      questionCount: 5,
      durationMinutes: 15,
      negativeMarking: 0.25,
      partialMarking: true,
      chapterSlugs: [unitSlug],
    },
  });
  assert.ok(attemptId);

  const preSession = await getSyllabus(subjectId);
  const { exam } = await (await import("../src/services/exam.js")).getExamSession(local.id, attemptId).then((s) => ({ exam: s.exam }));
  assert.equal(exam.negativeMarking, 0.25);

  const session = await (await import("../src/services/exam.js")).getExamSession(local.id, attemptId);
  const answers = {};
  session.questions.forEach((q, idx) => {
    const full = preSession.questionById[q.id];
    if (idx === 0) answers[q.id] = full.correctAnswer;
    else if (idx === 1 && full.options?.length) {
      const wrong = full.options.find((o) => o.id !== full.correctAnswer);
      answers[q.id] = wrong ? wrong.id : "wrong";
    }
    // Leave remaining unanswered -> should incur 0 penalty
  });

  await submitExam(local.id, attemptId, {
    answers,
    marked: [session.questions[0].id],
    timeSpentByQuestion: { [String(session.questions[0].id)]: 42 },
  });

  const report = await getExamResult(local.id, attemptId);
  assert.ok(report.attempt.unitBreakdown.length >= 1);
  assert.ok(report.attempt.difficultyBreakdown.length >= 1);
  // Question 0 = +1, Question 1 = -0.25 (or wrong penalty) -> marksObtained < maxMarks
  assert.ok(report.attempt.marksObtained < report.attempt.maxMarks);

  // 3. Planner: events + workload warning when exceeding dailyMinutes*7 + .ics calendar export
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
  const ev = await createAcademicEvent(local.id, {
    subjectId,
    kind: "exam",
    title: "Midterm DS Paper",
    dueAt: tomorrow,
    estimatedMinutes: 300,
  });
  await updateAcademicEvent(local.id, ev.id, { rescheduleDays: 1 });
  const overview = await getPlannerOverview(local.id, subjectId);
  assert.ok(overview.workload.overloadWarning, "Expected overload warning for 300m task + syllabus on 30m/day budget");

  const ics = await generateIcsCalendar(local.id, subjectId);
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("Midterm DS Paper"));

  // 4. Focus timer session create, update notes, and complete persistence
  const focus = await startFocusSession(local.id, { subjectId, goal: "Revise asymptotic bounds", plannedMinutes: 25 });
  await updateFocusSession(local.id, focus.id, { status: "completed", actualSeconds: 1200, notes: "Checked Master theorem" });
  const ws = await getFocusWorkspace(local.id, subjectId);
  assert.ok(ws.totalMinutes >= 20);
  assert.ok(ws.history.some((h) => h.goal === "Revise asymptotic bounds" && h.status === "completed"));
});
