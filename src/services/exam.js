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

/**
 * Selects questions honoring difficulty distribution, chapter/unit filters, and strict coverage checks.
 * Never silently generates an invalid exam if the question bank does not have enough validated questions.
 */
export function pickQuestionsForBlueprint(syllabus, { questionCount, distribution = {}, chapterSlugs = null, difficulties = null, strict = false }) {
  let pool = syllabus.questions.filter((q) => q.validated);
  if (chapterSlugs?.length) {
    const allowedConcepts = new Set(
      syllabus.chapters
        .filter((ch) => chapterSlugs.includes(ch.slug))
        .flatMap((ch) => ch.concepts.map((c) => c.slug)),
    );
    pool = pool.filter((q) => allowedConcepts.has(q.conceptSlug));
  }
  if (difficulties?.length) {
    pool = pool.filter((q) => difficulties.includes(q.difficulty));
  }

  if (strict && pool.length < questionCount) {
    throw new ApiError(
      409,
      `Insufficient validated questions for this exam blueprint: requested ${questionCount}, but only ${pool.length} matching questions exist.`,
    );
  }

  const picked = [];
  const perConcept = {};
  const entries = Object.entries(distribution);
  if (entries.length) {
    const quotas = entries.map(([level, share]) => [Number(level), Math.round(share * questionCount)]);
    for (const [level, quota] of quotas) {
      for (let i = 0; i < quota; i += 1) {
        const candidates = shuffle(pool.filter((q) => q.difficulty === level && !picked.includes(q)));
        candidates.sort((a, b) => (perConcept[a.conceptSlug] ?? 0) - (perConcept[b.conceptSlug] ?? 0));
        if (candidates[0]) {
          picked.push(candidates[0]);
          perConcept[candidates[0].conceptSlug] = (perConcept[candidates[0].conceptSlug] ?? 0) + 1;
        }
      }
    }
  }

  // Top up cleanly if rounding or missing difficulty levels left room while staying under pool size.
  while (picked.length < Math.min(questionCount, pool.length)) {
    const rest = shuffle(pool.filter((q) => !picked.includes(q)));
    rest.sort((a, b) => (perConcept[a.conceptSlug] ?? 0) - (perConcept[b.conceptSlug] ?? 0));
    if (!rest[0]) break;
    picked.push(rest[0]);
    perConcept[rest[0].conceptSlug] = (perConcept[rest[0].conceptSlug] ?? 0) + 1;
  }

  if (strict && picked.length < questionCount) {
    throw new ApiError(
      409,
      `Could not satisfy blueprint question count: generated ${picked.length} of ${questionCount} questions.`,
    );
  }

  return shuffle(picked);
}

/** The active mock exam templates for a subject. */
export async function getExamDefinition(subjectId) {
  if (!subjectId) return null;
  const [exam] = await db
    .select()
    .from(t.exams)
    .where(and(eq(t.exams.isActive, true), eq(t.exams.subjectId, subjectId)))
    .orderBy(t.exams.id)
    .limit(1);
  return exam ?? null;
}

export async function listSubjectExams(subjectId) {
  if (!subjectId) return [];
  return db
    .select()
    .from(t.exams)
    .where(and(eq(t.exams.isActive, true), eq(t.exams.subjectId, subjectId)))
    .orderBy(t.exams.id);
}

export async function startExam(userId, options = {}) {
  const profile = await loadProfile(userId);
  const subjectId = options.subjectId ?? profile?.subjectId;
  if (!subjectId) throw new ApiError(409, "Add or select a subject first.");

  const baseExam = options.examId
    ? (await db.select().from(t.exams).where(and(eq(t.exams.id, options.examId), eq(t.exams.subjectId, subjectId))).limit(1))[0]
    : await getExamDefinition(subjectId);

  if (!baseExam && !options.custom) throw new ApiError(404, "No exam template is available for this subject.");

  // Check for an already-open exam in THIS subject (unless starting a distinct custom test when none open).
  const open = await db
    .select()
    .from(t.examAttempts)
    .where(and(eq(t.examAttempts.userId, userId), eq(t.examAttempts.subjectId, subjectId), eq(t.examAttempts.status, "in_progress")));

  for (const existing of open) {
    const [own] = await db.select().from(t.exams).where(eq(t.exams.id, existing.examId)).limit(1);
    const dur = existing.customConfig?.durationMinutes ?? own?.durationMinutes ?? 30;
    if (Date.now() <= examDeadline(existing.startedAt, dur)) {
      if (!options.custom) return { attemptId: existing.id };
      throw new ApiError(409, "You already have an exam in progress in this subject. Submit or finish it first.");
    }
    await submitExam(userId, existing.id, null);
  }

  const syllabus = await getSyllabus(subjectId);
  let examRow = baseExam;
  let customConfig = {};
  let blueprint = {
    questionCount: baseExam?.questionCount ?? 20,
    distribution: baseExam?.distribution ?? { 1: 0.25, 2: 0.4, 3: 0.25, 4: 0.1 },
    chapterSlugs: null,
    difficulties: null,
    strict: false,
  };

  if (options.custom) {
    const count = Math.max(3, Math.min(100, Number(options.custom.questionCount) || 15));
    const durationMinutes = Math.max(5, Math.min(240, Number(options.custom.durationMinutes) || 25));
    const negativeMarking = Math.max(0, Math.min(2, Number(options.custom.negativeMarking) || 0));
    const partialMarking = Boolean(options.custom.partialMarking);
    const kind = options.custom.kind || "custom";
    const title = options.custom.title || (kind === "unit" ? "Unit Test" : "Custom Exam");
    if (!examRow) {
      const [createdExam] = await db
        .insert(t.exams)
        .values({
          title,
          subjectId,
          kind,
          durationMinutes,
          questionCount: count,
          distribution: options.custom.distribution ?? {},
          negativeMarking,
          partialMarking,
          isActive: false,
        })
        .returning();
      examRow = createdExam;
    }
    customConfig = {
      title,
      kind,
      durationMinutes,
      questionCount: count,
      negativeMarking,
      partialMarking,
      chapterSlugs: options.custom.chapterSlugs ?? null,
      difficulties: options.custom.difficulties ?? null,
    };
    blueprint = {
      questionCount: count,
      distribution: options.custom.distribution ?? {},
      chapterSlugs: options.custom.chapterSlugs ?? null,
      difficulties: options.custom.difficulties ?? null,
      strict: true,
    };
  }

  const questions = pickQuestionsForBlueprint(syllabus, blueprint);
  if (!questions.length) {
    throw new ApiError(409, "There are no validated questions to build an exam from yet.");
  }

  const [attempt] = await db
    .insert(t.examAttempts)
    .values({
      examId: examRow.id,
      userId,
      subjectId,
      questionIds: questions.map((q) => q.id),
      customConfig,
    })
    .returning({ id: t.examAttempts.id });

  return { attemptId: attempt.id };
}

async function ownedAttempt(userId, attemptId) {
  const [attempt] = await db
    .select()
    .from(t.examAttempts)
    .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.userId, userId)))
    .limit(1);
  if (!attempt) throw new ApiError(404, "Exam attempt not found.");
  return attempt;
}

async function examFor(attempt) {
  const [exam] = await db.select().from(t.exams).where(eq(t.exams.id, attempt.examId)).limit(1);
  const cfg = attempt.customConfig && Object.keys(attempt.customConfig).length ? attempt.customConfig : null;
  return cfg ? { ...exam, ...cfg } : exam;
}

export async function getExamSession(userId, attemptId) {
  const attempt = await ownedAttempt(userId, attemptId);
  const [syllabus, exam] = await Promise.all([getSyllabus(), examFor(attempt)]);
  const questions = attempt.questionIds.map((id) => syllabus.questionById[id]).filter(Boolean);
  return {
    attempt,
    exam,
    questions: questions.map((q) => ({
      ...toClientQuestion(q),
      chapterName: syllabus.conceptById[q.conceptId]?.chapterName ?? "",
      marks: q.marks ?? 1,
    })),
    endsAt: new Date(attempt.startedAt).getTime() + exam.durationMinutes * 60000,
  };
}

function cleanAnswers(attempt, answers, marked, timeSpentByQuestion) {
  const ids = new Set(attempt.questionIds.map(String));
  return {
    answers: Object.fromEntries(Object.entries(answers ?? {}).filter(([id]) => ids.has(id))),
    marked: (marked ?? []).filter((id) => ids.has(String(id))),
    ...(timeSpentByQuestion
      ? { timeSpentByQuestion: Object.fromEntries(Object.entries(timeSpentByQuestion).filter(([id]) => ids.has(id))) }
      : {}),
  };
}

export async function saveExamProgress(userId, attemptId, { answers, marked, timeSpentByQuestion }) {
  const attempt = await ownedAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") throw new ApiError(409, "This exam has already been submitted.");
  const exam = await examFor(attempt);
  if (Date.now() > examDeadline(attempt.startedAt, exam.durationMinutes)) {
    throw new ApiError(409, "Time is up for this exam, so new answers can't be saved. Submit it to see your results.");
  }
  const [saved] = await db
    .update(t.examAttempts)
    .set(cleanAnswers(attempt, answers, marked, timeSpentByQuestion))
    .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.status, "in_progress")))
    .returning({ id: t.examAttempts.id });
  if (!saved) throw new ApiError(409, "This exam has already been submitted.");
  return { saved: true };
}

export async function submitExam(userId, attemptId, input) {
  const attempt = await ownedAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") return { attemptId };
  const exam = await examFor(attempt);
  const late = Date.now() > examDeadline(attempt.startedAt, exam.durationMinutes);
  const chosen = late || !input ? { answers: attempt.answers, marked: attempt.marked, timeSpentByQuestion: attempt.timeSpentByQuestion } : input;
  const { answers, marked, timeSpentByQuestion } = cleanAnswers(attempt, chosen.answers, chosen.marked, chosen.timeSpentByQuestion);

  const [claimed] = await db
    .update(t.examAttempts)
    .set({ status: "grading" })
    .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.userId, userId), eq(t.examAttempts.status, "in_progress")))
    .returning({ id: t.examAttempts.id });
  if (!claimed) return { attemptId };

  try {
    return await gradeClaimedAttempt({ userId, attempt, exam, answers, marked, timeSpentByQuestion: timeSpentByQuestion ?? {}, late });
  } catch (error) {
    await db
      .update(t.examAttempts)
      .set({ status: "in_progress" })
      .where(and(eq(t.examAttempts.id, attemptId), eq(t.examAttempts.status, "grading")));
    throw error;
  }
}

async function gradeClaimedAttempt({ userId, attempt, exam, answers, marked, timeSpentByQuestion, late }) {
  const syllabus = await getSyllabus();
  const questionCount = Math.max(1, attempt.questionIds.length);
  const elapsed = Math.min(exam.durationMinutes * 60, (Date.now() - new Date(attempt.startedAt).getTime()) / 1000);
  const fallbackSeconds = Math.round(elapsed / questionCount);

  const prepared = [];
  for (const id of attempt.questionIds) {
    const qTime = Number(timeSpentByQuestion[String(id)]) || fallbackSeconds;
    prepared.push(
      await prepareAnswer({
        userId,
        questionId: id,
        answer: String(answers[id] ?? ""),
        selfConfidence: 0.6,
        timeSeconds: qTime,
        context: "exam",
      }),
    );
  }

  let earned = 0;
  let total = 0;
  let marksObtained = 0;
  let maxMarks = 0;
  let unattemptedCount = 0;
  const negPenalty = Number(exam.negativeMarking ?? 0);

  const byConcept = {};
  const byUnit = {};
  const byDifficulty = {};
  const mistakes = [];
  const allResponses = [];
  const errorCounts = {};

  for (const p of prepared) {
    const q = p.question;
    const weight = WEIGHT[q.difficulty] ?? 1;
    const qMarks = Number(q.marks ?? 1);
    const qTime = p.seconds;
    total += weight;
    maxMarks += qMarks;

    if (p.grade.blank) unattemptedCount += 1;

    let qEarnedMarks = 0;
    if (p.grade.isCorrect) {
      earned += weight;
      qEarnedMarks = qMarks;
    } else if (!p.grade.blank && exam.partialMarking && typeof p.grade.partialCredit === "number" && p.grade.partialCredit > 0) {
      earned += weight * p.grade.partialCredit;
      qEarnedMarks = qMarks * p.grade.partialCredit;
    } else if (!p.grade.blank && negPenalty > 0) {
      qEarnedMarks = -(Number(q.negativeMarks || negPenalty));
    }
    marksObtained += qEarnedMarks;

    const unitName = q.chapterName || syllabus.conceptById[q.conceptId]?.chapterName || "General";
    const uRow = (byUnit[unitName] ??= { unit: unitName, asked: 0, correct: 0, marksObtained: 0, maxMarks: 0 });
    uRow.asked += 1;
    uRow.correct += p.grade.isCorrect ? 1 : 0;
    uRow.marksObtained += qEarnedMarks;
    uRow.maxMarks += qMarks;

    const dRow = (byDifficulty[q.difficulty] ??= { difficulty: q.difficulty, asked: 0, correct: 0, totalSeconds: 0 });
    dRow.asked += 1;
    dRow.correct += p.grade.isCorrect ? 1 : 0;
    dRow.totalSeconds += qTime;

    const row = (byConcept[q.conceptSlug] ??= { slug: q.conceptSlug, name: q.conceptName, asked: 0, correct: 0 });
    row.asked += 1;
    row.correct += p.grade.isCorrect ? 1 : 0;

    allResponses.push({
      questionId: q.id,
      code: q.code,
      conceptSlug: q.conceptSlug,
      concept: q.conceptName,
      prompt: q.prompt,
      difficulty: q.difficulty,
      yourAnswer: String(answers[q.id] ?? "") || "(unanswered)",
      correctAnswer: p.grade.expectedText,
      isCorrect: p.grade.isCorrect,
      marks: qEarnedMarks,
      maxMarks: qMarks,
      timeSeconds: qTime,
      errorType: p.analysis.errorType,
      explanation: q.explanation,
    });

    if (!p.grade.isCorrect) {
      errorCounts[p.analysis.errorType] = (errorCounts[p.analysis.errorType] ?? 0) + 1;
      mistakes.push({
        questionId: q.id,
        prompt: q.prompt,
        concept: q.conceptName,
        conceptSlug: q.conceptSlug,
        yourAnswer: String(answers[q.id] ?? "") || "(unanswered)",
        correctAnswer: p.grade.expectedText,
        errorType: p.analysis.errorType,
        misconception: p.analysis.misconception?.name ?? null,
        explanation: q.explanation,
      });
    }
  }

  const subjectId = attempt.subjectId ?? exam.subjectId ?? prepared[0]?.question?.subjectId ?? null;

  await db.transaction(async (tx) => {
    const [session] = await tx
      .insert(t.learningSessions)
      .values({ userId, subjectId, kind: "exam", mode: exam.kind || "mock" })
      .returning({ id: t.learningSessions.id });
    for (const p of prepared) await persistAnswer(tx, p, { sessionId: session.id, subjectId });
  });
  await refreshLearnerModel(userId, subjectId);

  const conceptIds = [...new Set(prepared.map((p) => p.question.conceptId))];
  const records = conceptIds.length
    ? await db
        .select({ conceptId: t.masteryRecords.conceptId, mastery: t.masteryRecords.mastery })
        .from(t.masteryRecords)
        .where(and(eq(t.masteryRecords.userId, userId), inArray(t.masteryRecords.conceptId, conceptIds)))
    : [];
  const masteryBySlug = Object.fromEntries(records.map((r) => [syllabus.conceptById[r.conceptId]?.slug, r.mastery]));

  const breakdown = Object.values(byConcept)
    .map((row) => {
      const mastery = masteryBySlug[row.slug] ?? 0;
      return { ...row, accuracy: row.correct / row.asked, mastery, priority: row.correct / row.asked < 0.5 || mastery < 0.5 };
    })
    .sort((a, b) => a.mastery - b.mastery);

  const unitBreakdown = Object.values(byUnit).map((u) => ({
    ...u,
    accuracy: u.asked ? u.correct / u.asked : 0,
  }));
  const difficultyBreakdown = Object.values(byDifficulty).map((d) => ({
    ...d,
    accuracy: d.asked ? d.correct / d.asked : 0,
    avgSeconds: d.asked ? Math.round(d.totalSeconds / d.asked) : 0,
  }));

  const recommendations = breakdown
    .filter((b) => b.priority)
    .slice(0, 4)
    .map((b) => ({
      conceptSlug: b.slug,
      text: `Revisit ${b.name}: ${b.correct}/${b.asked} correct in the exam and estimated mastery is ${Math.round(b.mastery * 100)}%.`,
    }));

  const score = total ? Math.max(0, earned / total) : 0;

  await db
    .update(t.examAttempts)
    .set({
      status: "submitted",
      submittedAt: new Date(),
      answers,
      marked,
      timeSpentByQuestion,
      score,
      maxMarks,
      marksObtained: Math.max(0, marksObtained),
      conceptBreakdown: breakdown,
      unitBreakdown,
      difficultyBreakdown,
      mistakeAnalysis: {
        errorCounts,
        mistakes,
        allResponses,
        unattemptedCount,
        elapsedSeconds: Math.round(elapsed),
        gradedSavedAnswersAfterDeadline: late,
      },
      recommendations,
    })
    .where(and(eq(t.examAttempts.id, attempt.id), eq(t.examAttempts.status, "grading")));

  return { attemptId: attempt.id, score, marksObtained: Math.max(0, marksObtained), maxMarks, late };
}

export async function getExamResult(userId, attemptId) {
  const attempt = await ownedAttempt(userId, attemptId);
  if (attempt.status !== "submitted") return null;
  const exam = await examFor(attempt);
  return { attempt, exam };
}

export async function listExamAttempts(userId, subjectId = null) {
  const conditions = [eq(t.examAttempts.userId, userId)];
  if (subjectId) conditions.push(eq(t.examAttempts.subjectId, subjectId));
  return db
    .select()
    .from(t.examAttempts)
    .where(and(...conditions))
    .orderBy(desc(t.examAttempts.startedAt))
    .limit(20);
}
