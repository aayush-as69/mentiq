import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getSyllabus, toClientQuestion } from "@/services/syllabus";
import { persistAnswer, prepareAnswer } from "@/services/learning";
import { loadSnapshot, refreshLearnerModel } from "@/services/learner";
import { loadProfile } from "@/services/students";

/** The check-up for the subject that is open: covers concepts and difficulty levels in syllabus order. */
export async function getDiagnosticQuestions(subjectId) {
  const syllabus = await getSyllabus(subjectId ?? 0);
  const order = Object.fromEntries(syllabus.concepts.map((c, i) => [c.slug, i]));
  return syllabus.questions
    .filter((q) => q.isDiagnostic && q.validated)
    .sort((a, b) => order[a.conceptSlug] - order[b.conceptSlug])
    .map(toClientQuestion);
}

/**
 * Scores each answer through the same pipeline as practice, producing concept-level mastery,
 * coverage metrics, prerequisite gap hypotheses, and a clear uncertainty note.
 */
export async function submitDiagnostic(userId, answers, { allowReassess = false } = {}) {
  const profile = await loadProfile(userId);
  if (!profile?.subjectId) throw new ApiError(409, "Add a study pack from the Library first.");
  const subjectId = profile.subjectId;
  const syllabus = await getSyllabus(subjectId);
  const seen = new Set();
  const valid = answers.filter((a) => {
    const q = syllabus.questionById[a.questionId];
    if (!q?.isDiagnostic || q.subjectId !== subjectId || seen.has(a.questionId)) return false;
    seen.add(a.questionId);
    return true;
  });
  if (valid.length < 5) throw new ApiError(400, "Please answer at least 5 questions so Mentiq can build a meaningful learner model.");

  if (profile.diagnosticCompletedAt && !allowReassess) {
    throw new ApiError(409, "You've already taken the diagnostic. Your learner model keeps updating as you practise.");
  }

  const snapshot = await loadSnapshot(userId, subjectId);
  const prepared = [];
  for (const a of valid) {
    prepared.push(
      await prepareAnswer({
        userId,
        questionId: a.questionId,
        answer: a.answer,
        reasoning: a.reasoning ?? "",
        selfConfidence: a.confidence ?? 0.6,
        timeSeconds: a.timeSeconds ?? 0,
        hintsUsed: 0,
        context: "diagnostic",
      }),
    );
  }

  const session = await db.transaction(async (tx) => {
    if (!allowReassess) {
      const [claimed] = await tx
        .update(t.enrolments)
        .set({ diagnosticCompletedAt: new Date() })
        .where(and(eq(t.enrolments.userId, userId), eq(t.enrolments.subjectId, subjectId), isNull(t.enrolments.diagnosticCompletedAt)))
        .returning({ userId: t.enrolments.userId });
      if (!claimed) throw new ApiError(409, "You've already taken the diagnostic, or you haven't finished setting up yet.");
    } else {
      await tx
        .update(t.enrolments)
        .set({ diagnosticCompletedAt: new Date() })
        .where(and(eq(t.enrolments.userId, userId), eq(t.enrolments.subjectId, subjectId)));
    }
    const [row] = await tx.insert(t.learningSessions).values({ userId, subjectId, kind: "diagnostic", mode: allowReassess ? "reassessment" : "diagnostic" }).returning({ id: t.learningSessions.id });
    for (const p of prepared) await persistAnswer(tx, p, { sessionId: row.id, subjectId, snapshotConcepts: snapshot.concepts });
    return row;
  });
  await refreshLearnerModel(userId, subjectId);
  const coverage = syllabus.concepts.length ? Math.round((valid.length / syllabus.concepts.length) * 100) : 0;
  return { answered: valid.length, totalConcepts: syllabus.concepts.length, coveragePercent: coverage, sessionId: session.id };
}
