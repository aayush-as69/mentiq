import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getSyllabus, toClientQuestion } from "@/services/syllabus";
import { persistAnswer, prepareAnswer } from "@/services/learning";
import { refreshLearnerModel } from "@/services/learner";
import { loadProfile } from "@/services/students";

/** The check-up for the subject that is open: one question per topic, in syllabus order. */
export async function getDiagnosticQuestions(subjectId) {
  const syllabus = await getSyllabus(subjectId ?? 0);
  const order = Object.fromEntries(syllabus.concepts.map((c, i) => [c.slug, i]));
  return syllabus.questions
    .filter((q) => q.isDiagnostic && q.validated)
    .sort((a, b) => order[a.conceptSlug] - order[b.conceptSlug])
    .map(toClientQuestion);
}

/** Scores each answer through the same pipeline as practice, producing concept-level mastery (not a single %). */
export async function submitDiagnostic(userId, answers) {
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

  if (profile.diagnosticCompletedAt) throw new ApiError(409, "You've already taken the diagnostic. Your learner model keeps updating as you practise.");

  const prepared = [];
  for (const a of valid) {
    prepared.push(await prepareAnswer({
      userId, questionId: a.questionId, answer: a.answer, reasoning: a.reasoning ?? "", selfConfidence: a.confidence ?? 0.6,
      timeSeconds: a.timeSeconds ?? 0, hintsUsed: 0, context: "diagnostic",
    }));
  }
  // The completion mark is claimed inside the same transaction, so a double submit records the answers once.
  const session = await db.transaction(async (tx) => {
    const [claimed] = await tx.update(t.enrolments).set({ diagnosticCompletedAt: new Date() })
      .where(and(eq(t.enrolments.userId, userId), eq(t.enrolments.subjectId, subjectId), isNull(t.enrolments.diagnosticCompletedAt)))
      .returning({ userId: t.enrolments.userId });
    if (!claimed) throw new ApiError(409, "You've already taken the diagnostic, or you haven't finished setting up yet.");
    const [row] = await tx.insert(t.learningSessions).values({ userId, kind: "diagnostic" }).returning({ id: t.learningSessions.id });
    for (const p of prepared) await persistAnswer(tx, p, { sessionId: row.id });
    return row;
  });
  await refreshLearnerModel(userId);
  return { answered: valid.length, sessionId: session.id };
}
