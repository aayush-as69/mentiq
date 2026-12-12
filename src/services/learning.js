import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { emptyRecord, updateMastery, statusFor } from "@/engine/mastery";
import { nextReview, reviewReason } from "@/engine/spaced";
import { analyzeAttempt } from "@/engine/reasoning";
import { buildExplanation } from "@/engine/explain";
import { getHints, gradeAnswer, solutionText } from "@/engine/grading";
import { calibrate } from "@/engine/difficulty";
import { selectNext } from "@/engine/selector";
import { getSyllabus, toClientQuestion } from "@/services/syllabus";
import { loadRecentAttempts, loadSnapshot, refreshLearnerModel } from "@/services/learner";
import { refineWithAI } from "@/services/reasoningAi";
import { examDeadline } from "@/services/examTiming";

async function trackMisconception(tx, { userId, library, concept, analysis, grade, now }) {
  const sm = t.studentMisconceptions;
  if (analysis.misconception) {
    const confidence = analysis.confidence;
    await tx
      .insert(sm)
      .values({
        userId,
        misconceptionId: analysis.misconception.id,
        occurrences: 1,
        correctAfter: 0,
        status: "active",
        lastConfidence: confidence,
        lastDetectedAt: now,
      })
      .onConflictDoUpdate({
        target: [sm.userId, sm.misconceptionId],
        set: {
          occurrences: sql`${sm.occurrences} + 1`,
          correctAfter: 0,
          status: "active",
          lastConfidence: confidence,
          lastDetectedAt: now,
          resolvedAt: null,
        },
      });
    return;
  }
  if (!grade.isCorrect) return;
  const ids = library.filter((m) => m.conceptSlug === concept.slug).map((m) => m.id);
  if (!ids.length) return;
  await tx
    .update(sm)
    .set({
      correctAfter: sql`${sm.correctAfter} + 1`,
      status: sql`case when ${sm.correctAfter} + 1 >= 3 then 'resolved' when ${sm.correctAfter} + 1 >= 2 then 'improving' else ${sm.status} end`,
      resolvedAt: sql`case when ${sm.correctAfter} + 1 >= 3 then now() else ${sm.resolvedAt} end`,
    })
    .where(and(eq(sm.userId, userId), inArray(sm.misconceptionId, ids), ne(sm.status, "resolved")));
}

function classifyMistakeCategory({ grade, analysis, concept, snapshotConcepts }) {
  if (analysis.misconception) return "conceptual_misunderstanding";
  if (analysis.errorType === "calculation_error") return "calculation_error";
  if (analysis.errorType === "careless_error") return "possible_careless_error";
  if (grade.blank) return "incomplete_answer";
  const hasWeakPrereq = (concept.prerequisites ?? []).some((slug) => {
    const p = snapshotConcepts?.find((c) => c.slug === slug);
    return p && p.attempts > 0 && p.mastery < 0.45;
  });
  if (hasWeakPrereq) return "missing_prerequisite";
  if (analysis.errorType === "knowledge_gap") return "incorrect_procedure";
  return "unclassified";
}

async function recordMistakeEntry(tx, { userId, subjectId, attemptId, question, concept, grade, analysis, text, now, snapshotConcepts }) {
  if (!subjectId) return;
  if (!grade.isCorrect || analysis.flawedReasoning) {
    // Capture into Mistake Notebook only if genuine mistake or flawed reasoning.
    const category = classifyMistakeCategory({ grade, analysis, concept, snapshotConcepts });
    const [existing] = await tx
      .select({ id: t.mistakeEntries.id })
      .from(t.mistakeEntries)
      .where(and(eq(t.mistakeEntries.userId, userId), eq(t.mistakeEntries.questionId, question.id), ne(t.mistakeEntries.status, "resolved")))
      .limit(1);

    if (existing) {
      await tx
        .update(t.mistakeEntries)
        .set({
          attemptId,
          studentAnswer: grade.rawAnswer.slice(0, 500) || "(unanswered)",
          errorCategory: category,
          confidence: analysis.confidence,
          reasoning: text || null,
          misconceptionId: analysis.misconception?.id ?? null,
          reattemptCount: sql`${t.mistakeEntries.reattemptCount} + 1`,
          lastReattemptedAt: now,
          status: "open",
        })
        .where(eq(t.mistakeEntries.id, existing.id));
    } else {
      await tx.insert(t.mistakeEntries).values({
        userId,
        subjectId,
        attemptId,
        questionId: question.id,
        conceptId: concept.id,
        studentAnswer: grade.rawAnswer.slice(0, 500) || "(unanswered)",
        expectedAnswer: grade.expectedText,
        errorCategory: category,
        confidence: analysis.confidence,
        reasoning: text || null,
        misconceptionId: analysis.misconception?.id ?? null,
        status: "open",
        createdAt: now,
      });
    }
  } else if (grade.isCorrect && !analysis.flawedReasoning) {
    // Only resolve an open mistake when the student actually answers that question cleanly on reassessment.
    await tx
      .update(t.mistakeEntries)
      .set({
        status: "resolved",
        reattemptCount: sql`${t.mistakeEntries.reattemptCount} + 1`,
        lastReattemptedAt: now,
        resolvedAt: now,
      })
      .where(and(eq(t.mistakeEntries.userId, userId), eq(t.mistakeEntries.questionId, question.id), ne(t.mistakeEntries.status, "resolved")));
  }
}

export async function openExamQuestionIds(userId, executor = db) {
  const rows = await executor
    .select({ startedAt: t.examAttempts.startedAt, questionIds: t.examAttempts.questionIds, durationMinutes: t.exams.durationMinutes, customConfig: t.examAttempts.customConfig })
    .from(t.examAttempts)
    .innerJoin(t.exams, eq(t.exams.id, t.examAttempts.examId))
    .where(and(eq(t.examAttempts.userId, userId), eq(t.examAttempts.status, "in_progress")));
  const now = Date.now();
  return new Set(
    rows
      .filter((r) => now <= examDeadline(r.startedAt, r.customConfig?.durationMinutes ?? r.durationMinutes))
      .flatMap((r) => r.questionIds),
  );
}

export async function assertNotInOpenExam(userId, questionIds) {
  const open = await openExamQuestionIds(userId);
  if (questionIds.some((id) => open.has(id))) {
    throw new ApiError(409, "That question is part of your open mock exam. Hints and answers unlock after you submit it.");
  }
}

export async function prepareAnswer({ userId, questionId, answer, reasoning = "", selfConfidence = 0.6, timeSeconds = 0, hintsUsed = 0, context = "practice" }) {
  const question = (await getSyllabus()).questionById[questionId];
  if (!question) throw new ApiError(404, "That question could not be found.");
  const syllabus = await getSyllabus(question.subjectId);
  if (context === "practice") await assertNotInOpenExam(userId, [questionId]);
  const concept = syllabus.conceptById[question.conceptId];

  const [recordRow] = await db
    .select()
    .from(t.masteryRecords)
    .where(and(eq(t.masteryRecords.userId, userId), eq(t.masteryRecords.conceptId, concept.id)))
    .limit(1);
  const prev = recordRow ?? emptyRecord();
  const seconds = Math.max(0, Math.min(3600, Math.round(timeSeconds)));
  const hints = Math.max(0, Math.min(4, Math.round(hintsUsed)));
  const text = String(reasoning ?? "").slice(0, 1500);

  const grade = gradeAnswer(question, answer);
  let analysis = analyzeAttempt({
    question,
    concept,
    grade,
    reasoning: text,
    selfConfidence,
    timeSeconds: seconds,
    mastery: prev.mastery,
    attempts: prev.attempts,
    library: syllabus.misconceptions,
  });
  analysis = await refineWithAI({ analysis, grade, reasoning: text, question, concept, library: syllabus.misconceptions });
  return { userId, questionId, question, concept, grade, analysis, text, seconds, hints, selfConfidence, context, library: syllabus.misconceptions };
}

export async function persistAnswer(tx, prepared, { sessionId = null, subjectId = null, now = new Date(), snapshotConcepts = null } = {}) {
  const { userId, questionId, question, concept, grade, analysis, text, seconds, hints, selfConfidence, context, library } = prepared;
  const [[recordRow], [scheduleRow]] = [
    await tx.select().from(t.masteryRecords).where(and(eq(t.masteryRecords.userId, userId), eq(t.masteryRecords.conceptId, concept.id))).limit(1),
    await tx.select().from(t.reviewSchedules).where(and(eq(t.reviewSchedules.userId, userId), eq(t.reviewSchedules.conceptId, concept.id))).limit(1),
  ];
  const prev = recordRow ?? emptyRecord();
  const next = updateMastery(prev, {
    isCorrect: grade.isCorrect,
    difficulty: question.difficulty,
    selfConfidence,
    hintsUsed: hints,
    timeSeconds: seconds,
    expectedSeconds: question.estimatedSeconds,
    errorType: analysis.errorType,
    flawedReasoning: analysis.flawedReasoning,
  });
  const review = nextReview(scheduleRow ?? null, {
    isCorrect: grade.isCorrect,
    flawedReasoning: analysis.flawedReasoning,
    mastery: next.mastery,
    difficulty: question.difficulty,
    hintsUsed: hints,
    now,
  });

  const [attempt] = await tx
    .insert(t.questionAttempts)
    .values({
      userId,
      questionId,
      conceptId: concept.id,
      sessionId,
      context,
      answer: grade.rawAnswer.slice(0, 500),
      isCorrect: grade.isCorrect,
      timeSeconds: seconds,
      selfConfidence,
      hintsUsed: hints,
      errorType: analysis.errorType,
      difficulty: question.difficulty,
      questionType: question.type,
      masteryBefore: prev.mastery,
      masteryAfter: next.mastery,
      createdAt: now,
    })
    .returning({ id: t.questionAttempts.id });

  if (text.trim() || analysis.misconception) {
    await tx.insert(t.reasoningAttempts).values({
      attemptId: attempt.id,
      userId,
      reasoning: text || "(no written reasoning)",
      misconceptionId: analysis.misconception?.id ?? null,
      errorType: analysis.errorType,
      confidence: analysis.confidence,
      provider: analysis.provider ?? "rules",
      analysis: { signals: analysis.signals, flawedReasoning: analysis.flawedReasoning },
    });
  }

  const { delta: _delta, ...recordValues } = next;
  await tx
    .insert(t.masteryRecords)
    .values({ userId, conceptId: concept.id, ...recordValues, lastPracticedAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [t.masteryRecords.userId, t.masteryRecords.conceptId],
      set: { ...recordValues, lastPracticedAt: now, updatedAt: now },
    });
  await tx.insert(t.masterySnapshots).values({ userId, conceptId: concept.id, mastery: next.mastery, createdAt: now });
  await tx
    .insert(t.reviewSchedules)
    .values({ userId, conceptId: concept.id, ...review })
    .onConflictDoUpdate({ target: [t.reviewSchedules.userId, t.reviewSchedules.conceptId], set: review });

  await trackMisconception(tx, { userId, library, concept, analysis, grade, now });
  await recordMistakeEntry(tx, {
    userId,
    subjectId: subjectId ?? question.subjectId,
    attemptId: attempt.id,
    question,
    concept,
    grade,
    analysis,
    text,
    now,
    snapshotConcepts,
  });

  if (sessionId) {
    await tx
      .update(t.learningSessions)
      .set({
        questionsAnswered: sql`${t.learningSessions.questionsAnswered} + 1`,
        correctCount: sql`${t.learningSessions.correctCount} + ${grade.isCorrect ? 1 : 0}`,
        endedAt: now,
      })
      .where(and(eq(t.learningSessions.id, sessionId), eq(t.learningSessions.userId, userId)));
  }
  return { attemptId: attempt.id, prev, next, review, now };
}

export function answerResult(prepared, { attemptId, prev, next, review, now }) {
  const { question, concept, grade, analysis, text, hints, questionId } = prepared;
  const prerequisite = prepared.prerequisite ?? null;
  const explanation = buildExplanation({ question, concept, grade, analysis, mastery: prev.mastery, attempts: prev.attempts, reasoning: text, prerequisite });
  const misconception = analysis.misconception;
  return {
    attemptId,
    isCorrect: grade.isCorrect,
    selfAssessable: Boolean(grade.selfAssessable),
    rubric: grade.rubric ?? null,
    flawedReasoning: analysis.flawedReasoning,
    errorType: analysis.errorType,
    correctAnswer: grade.expectedText,
    signals: analysis.signals,
    hintsUsed: hints,
    concept: { slug: concept.slug, name: concept.name },
    misconception: misconception
      ? { code: misconception.code, name: misconception.name, confidence: analysis.confidence, severity: misconception.severity, concept: concept.name, correctModel: misconception.correctModel }
      : null,
    explanation,
    mastery: {
      before: prev.mastery,
      after: next.mastery,
      delta: next.delta,
      confidence: next.confidence,
      trend: next.trend,
      status: statusFor(next.mastery, next.attempts),
      attempts: next.attempts,
    },
    review: {
      dueAt: review.dueAt,
      intervalDays: review.intervalDays,
      lastResult: review.lastResult,
      reason: reviewReason({ concept, schedule: review, mastery: next.mastery, now }),
    },
    questionId,
  };
}

export async function recordAnswer({ userId, questionId, answer, reasoning = "", selfConfidence = 0.6, timeSeconds = 0, hintsUsed = 0, context = "practice", sessionId = null, deferRefresh = false }) {
  const prepared = await prepareAnswer({ userId, questionId, answer, reasoning, selfConfidence, timeSeconds, hintsUsed, context });
  const syllabus = await getSyllabus(prepared.question.subjectId);
  prepared.prerequisite = syllabus.conceptBySlug[prepared.concept.prerequisites[0]] ?? null;
  const snapshot = await loadSnapshot(userId, prepared.question.subjectId);
  const persisted = await db.transaction((tx) =>
    persistAnswer(tx, prepared, { sessionId, subjectId: prepared.question.subjectId, snapshotConcepts: snapshot.concepts }),
  );
  if (!deferRefresh) await refreshLearnerModel(userId, prepared.question.subjectId);
  return answerResult(prepared, persisted);
}

/** Chooses the next practice question from the learner model across adaptive, weak, mistake, exam-style, quick, and custom modes. */
export async function nextQuestion(userId, { concept, fix, challenge, mode = "adaptive", questionId, difficultyFilter, chapterSlug, sessionId } = {}) {
  const [snapshot, attempts] = await Promise.all([loadSnapshot(userId), loadRecentAttempts(userId, 80)]);
  if (!snapshot.subject) throw new ApiError(409, "Add a study pack from the Library first.");
  const syllabus = await getSyllabus(snapshot.subject.id);
  if (concept && !snapshot.conceptBySlug[concept]) throw new ApiError(404, "That topic isn't in the subject you have open.");

  let session = sessionId;
  let excluded = [];
  if (session) {
    const rows = await db
      .select({ q: t.questionAttempts.questionId })
      .from(t.questionAttempts)
      .where(and(eq(t.questionAttempts.sessionId, session), eq(t.questionAttempts.userId, userId)));
    excluded = rows.map((r) => r.q);
  } else {
    const [created] = await db
      .insert(t.learningSessions)
      .values({ userId, subjectId: snapshot.subject.id, kind: "practice", mode, focusConceptSlug: concept ?? null })
      .returning({ id: t.learningSessions.id });
    session = created.id;
  }

  const answeredInSession = excluded.length;
  const openExamIds = await openExamQuestionIds(userId);
  excluded = [...excluded, ...openExamIds];

  // Direct question reattempt (from Mistake Notebook)
  if (questionId) {
    const q = syllabus.questionById[Number(questionId)];
    if (!q || q.subjectId !== snapshot.subject.id) throw new ApiError(404, "Question not found in the open subject.");
    if (openExamIds.has(q.id)) throw new ApiError(409, "That question is in your open mock exam.");
    const target = snapshot.conceptBySlug[q.conceptSlug];
    return {
      sessionId: session,
      question: toClientQuestion(q),
      reason: {
        kind: "mistake_recovery",
        headline: "Targeted mistake reattempt",
        points: [`Re-practising ${target.name} directly from your Mistake Notebook.`],
      },
      objective: q.learningObjective,
      difficulty: q.difficulty,
      concept: { slug: target.slug, name: target.name, mastery: target.mastery, status: target.status, attempts: target.attempts },
      answeredInSession,
    };
  }

  let pool = syllabus.questions.filter((q) => q.validated);
  if (chapterSlug) pool = pool.filter((q) => syllabus.conceptById[q.conceptId]?.chapterSlug === chapterSlug);
  if (difficultyFilter) pool = pool.filter((q) => q.difficulty === Number(difficultyFilter));
  if (mode === "exam_style") pool = pool.filter((q) => q.difficulty >= 2);

  let focusSlug = concept;
  if (mode === "weak" && !focusSlug) {
    const weak = snapshot.concepts.filter((c) => c.attempts > 0 && c.mastery < 0.65).sort((a, b) => a.mastery - b.mastery)[0];
    if (weak) focusSlug = weak.slug;
  } else if (mode === "mistake" && !focusSlug) {
    const [openMistake] = await db
      .select({ conceptId: t.mistakeEntries.conceptId })
      .from(t.mistakeEntries)
      .where(and(eq(t.mistakeEntries.userId, userId), eq(t.mistakeEntries.subjectId, snapshot.subject.id), ne(t.mistakeEntries.status, "resolved")))
      .orderBy(desc(t.mistakeEntries.createdAt))
      .limit(1);
    if (openMistake) focusSlug = syllabus.conceptById[openMistake.conceptId]?.slug;
  }

  const weakTypes = Object.entries(snapshot.model?.questionTypeStats ?? {})
    .filter(([, s]) => s.attempts >= 3 && s.accuracy < 0.5)
    .map(([type]) => type);

  const picked = selectNext({
    concepts: snapshot.concepts,
    questions: pool,
    library: syllabus.misconceptions,
    recentAttempts: attempts,
    calibration: calibrate(attempts),
    weakTypes,
    options: { focusSlug, fixCode: fix, challenge: Boolean(challenge || mode === "challenge"), excludeQuestionIds: excluded },
  });
  if (!picked) throw new ApiError(404, "No suitable questions are available for these filters yet.");

  const target = snapshot.conceptBySlug[picked.concept.slug];
  return {
    sessionId: session,
    question: toClientQuestion(picked.question),
    reason: picked.reason,
    objective: picked.objective,
    difficulty: picked.difficulty.level,
    concept: { slug: target.slug, name: target.name, mastery: target.mastery, status: target.status, attempts: target.attempts },
    answeredInSession,
  };
}

export async function getHint(userId, questionId, level) {
  const syllabus = await getSyllabus();
  const question = syllabus.questionById[questionId];
  if (!question) throw new ApiError(404, "That question could not be found.");
  await assertNotInOpenExam(userId, [questionId]);
  const concept = syllabus.conceptById[question.conceptId];
  const hints = getHints(question, concept);
  if (level <= hints.length) return { level, text: hints[level - 1], solution: false, remaining: Math.max(0, hints.length - level) };
  return { level: 4, text: solutionText(question, gradeAnswer(question, question.correctAnswer)), solution: true, remaining: 0 };
}
