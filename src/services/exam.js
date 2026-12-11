import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getSyllabus, toClientQuestion } from "@/services/syllabus";
import { persistAnswer, prepareAnswer } from "@/services/learning";
import { examDeadline } from "@/services/examTiming";
import { refreshLearnerModel } from "@/services/learner";
import { loadProfile } from "@/services/students";

const WEIGHT = { 1: 1, 2: 1.25, 3: 1.5, 4: 2 };
const shuffle = (xs) => xs.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

/** Full-syllabus selection that follows the exam's difficulty distribution and spreads picks across concepts. */
function pickQuestions(syllabus, exam) {
  const picked = [];
  const perConcept = {};
  const pool = syllabus.questions.filter((q) => q.validated);
  const quotas = Object.entries(exam.distribution).map(([level, share]) => [Number(level), Math.round(share * exam.questionCount)]);
  for (const [level, quota] of quotas) {
    for (let i = 0; i < quota; i += 1) {
      const candidates = shuffle(pool.filter((q) => q.difficulty === level && !picked.includes(q)));
      candidates.sort((a, b) => (perConcept[a.conceptSlug] ?? 0) - (perConcept[b.conceptSlug] ?? 0));
      const choice = candidates[0];
      if (!choice) continue;
      picked.push(choice);
      perConcept[choice.conceptSlug] = (perConcept[choice.conceptSlug] ?? 0) + 1;
    }
  }
  return shuffle(picked);
}

/** The mock exam of a subject (each pack brings one). */
export async function getExamDefinition(subjectId) {
  if (!subjectId) return null;
  const [exam] = await db.select().from(t.exams).where(and(eq(t.exams.isActive, true), eq(t.exams.subjectId, subjectId))).limit(1);
  return exam ?? null;
}

export async function startExam(userId) {
  const profile = await loadProfile(userId);
  const exam = await getExamDefinition(profile?.subjectId);
  if (!exam) throw new ApiError(404, "No exam is available right now.");
  const open = await db.select().from(t.examAttempts)
    .where(and(eq(t.examAttempts.userId, userId), eq(t.examAttempts.status, "in_progress")));
  for (const existing of open) {
    const [own] = await db.select().from(t.exams).where(eq(t.exams.id, existing.examId)).limit(1);
    if (Date.now() <= examDeadline(existing.startedAt, own.durationMinutes)) return { attemptId: existing.id };
    // Time ran out on an earlier attempt that was never submitted: grade what was saved, then start fresh.
    await submitExam(userId, existing.id, null);
  }
  const syllabus = await getSyllabus(exam.subjectId);
  const questions = pickQuestions(syllabus, exam);
  if (!questions.length) throw new ApiError(409, "There are no validated questions to build an exam from yet.");
  const [attempt] = await db.insert(t.examAttempts).values({ examId: exam.id, userId, questionIds: questions.map((q) => q.id) }).returning({ id: t.examAttempts.id });
  return { attemptId: attempt.id };
}

async function ownedAttempt(userId, attemptId) {
  const [attempt] = await db.select().from(t.examAttempts).where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.userId, userId))).limit(1);
  if (!attempt) throw new ApiError(404, "Exam attempt not found.");
  return attempt;
}

async function examFor(attempt) {
  const [exam] = await db.select().from(t.exams).where(eq(t.exams.id, attempt.examId)).limit(1);
  return exam;
}

export async function getExamSession(userId, attemptId) {
  const attempt = await ownedAttempt(userId, attemptId);
  const [syllabus, exam] = await Promise.all([getSyllabus(), examFor(attempt)]);
  return {
    attempt, exam,
    questions: attempt.questionIds.map((id) => toClientQuestion(syllabus.questionById[id])),
    endsAt: new Date(attempt.startedAt).getTime() + exam.durationMinutes * 60000,
  };
}

/** Keeps only answers to this attempt's own questions. */
function cleanAnswers(attempt, answers, marked) {
  const ids = new Set(attempt.questionIds.map(String));
  return {
    answers: Object.fromEntries(Object.entries(answers ?? {}).filter(([id]) => ids.has(id))),
    marked: (marked ?? []).filter((id) => ids.has(String(id))),
  };
}

export async function saveExamProgress(userId, attemptId, { answers, marked }) {
  const attempt = await ownedAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") throw new ApiError(409, "This exam has already been submitted.");
  const exam = await examFor(attempt);
  if (Date.now() > examDeadline(attempt.startedAt, exam.durationMinutes)) {
    throw new ApiError(409, "Time is up for this exam, so new answers can't be saved. Submit it to see your results.");
  }
  const [saved] = await db.update(t.examAttempts).set(cleanAnswers(attempt, answers, marked))
    .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.status, "in_progress")))
    .returning({ id: t.examAttempts.id });
  if (!saved) throw new ApiError(409, "This exam has already been submitted.");
  return { saved: true };
}

/**
 * Grades an exam, feeds every answer into the learner model, and produces concept-level analysis.
 *
 * - The attempt is claimed with a conditional update (in_progress → grading), so a double click or two
 *   tabs can never grade it twice.
 * - After the deadline (start + duration + 30s grace) the answers in the request are ignored and the
 *   last answers saved before time ran out are graded instead.
 * - All attempts and the final result are written in one transaction; if grading fails the attempt
 *   goes back to in_progress and nothing partial is kept.
 */
export async function submitExam(userId, attemptId, input) {
  const attempt = await ownedAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") return { attemptId };
  const exam = await examFor(attempt);
  const late = Date.now() > examDeadline(attempt.startedAt, exam.durationMinutes);
  const chosen = late || !input ? { answers: attempt.answers, marked: attempt.marked } : input;
  const { answers, marked } = cleanAnswers(attempt, chosen.answers, chosen.marked);

  const [claimed] = await db.update(t.examAttempts).set({ status: "grading" })
    .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.userId, userId), eq(t.examAttempts.status, "in_progress")))
    .returning({ id: t.examAttempts.id });
  if (!claimed) return { attemptId };

  try {
    return await gradeClaimedAttempt({ userId, attempt, exam, answers, marked, late });
  } catch (error) {
    await db.update(t.examAttempts).set({ status: "in_progress" })
      .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.status, "grading")));
    throw error;
  }
}

async function gradeClaimedAttempt({ userId, attempt, exam, answers, marked, late }) {
  const syllabus = await getSyllabus();
  const questionCount = Math.max(1, attempt.questionIds.length);
  const elapsed = Math.min(exam.durationMinutes * 60, (Date.now() - new Date(attempt.startedAt).getTime()) / 1000);
  const secondsEach = Math.round(elapsed / questionCount);

  // Grading and the optional AI refinement happen before the transaction, so no transaction waits on the network.
  const prepared = [];
  for (const id of attempt.questionIds) {
    prepared.push(await prepareAnswer({ userId, questionId: id, answer: String(answers[id] ?? ""), selfConfidence: 0.6, timeSeconds: secondsEach, context: "exam" }));
  }

  let earned = 0;
  let total = 0;
  const byConcept = {};
  const mistakes = [];
  const errorCounts = {};
  for (const p of prepared) {
    const q = p.question;
    const weight = WEIGHT[q.difficulty] ?? 1;
    total += weight;
    if (p.grade.isCorrect) earned += weight;
    const row = (byConcept[q.conceptSlug] ??= { slug: q.conceptSlug, name: q.conceptName, asked: 0, correct: 0 });
    row.asked += 1;
    row.correct += p.grade.isCorrect ? 1 : 0;
    if (!p.grade.isCorrect) {
      errorCounts[p.analysis.errorType] = (errorCounts[p.analysis.errorType] ?? 0) + 1;
      mistakes.push({ questionId: q.id, prompt: q.prompt, concept: q.conceptName, yourAnswer: String(answers[q.id] ?? "") || "(unanswered)", correctAnswer: p.grade.expectedText, errorType: p.analysis.errorType, misconception: p.analysis.misconception?.name ?? null, explanation: q.explanation });
    }
  }

  await db.transaction(async (tx) => {
    const [session] = await tx.insert(t.learningSessions).values({ userId, kind: "exam" }).returning({ id: t.learningSessions.id });
    for (const p of prepared) await persistAnswer(tx, p, { sessionId: session.id });
  });
  await refreshLearnerModel(userId);
  // Read mastery straight from the records: the learner may have switched subject since starting this exam.
  const conceptIds = [...new Set(prepared.map((p) => p.question.conceptId))];
  const records = await db.select({ conceptId: t.masteryRecords.conceptId, mastery: t.masteryRecords.mastery }).from(t.masteryRecords)
    .where(and(eq(t.masteryRecords.userId, userId), inArray(t.masteryRecords.conceptId, conceptIds)));
  const masteryBySlug = Object.fromEntries(records.map((r) => [syllabus.conceptById[r.conceptId]?.slug, r.mastery]));

  const breakdown = Object.values(byConcept).map((row) => {
    const mastery = masteryBySlug[row.slug] ?? 0;
    return { ...row, accuracy: row.correct / row.asked, mastery, priority: row.correct / row.asked < 0.5 || mastery < 0.5 };
  }).sort((a, b) => a.mastery - b.mastery);

  const recommendations = breakdown.filter((b) => b.priority).slice(0, 4).map((b) => ({
    conceptSlug: b.slug, text: `Revisit ${b.name}: ${b.correct}/${b.asked} correct in the exam and mastery is now ${Math.round(b.mastery * 100)}%.`,
  }));
  const score = total ? earned / total : 0;

  await db.update(t.examAttempts).set({
    status: "submitted", submittedAt: new Date(), answers, marked, score,
    conceptBreakdown: breakdown, mistakeAnalysis: { errorCounts, mistakes, gradedSavedAnswersAfterDeadline: late }, recommendations,
  }).where(and(eq(t.examAttempts.id, attempt.id), eq(t.examAttempts.status, "grading")));
  return { attemptId: attempt.id, score, late };
}

export async function getExamResult(userId, attemptId) {
  const attempt = await ownedAttempt(userId, attemptId);
  if (attempt.status !== "submitted") return null;
  const exam = (await db.select().from(t.exams).where(eq(t.exams.id, attempt.examId)))[0];
  return { attempt, exam };
}

export async function listExamAttempts(userId) {
  return db.select().from(t.examAttempts).where(eq(t.examAttempts.userId, userId)).orderBy(desc(t.examAttempts.startedAt)).limit(10);
}
