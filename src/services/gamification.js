import { cache } from "react";
import { and, count, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { getLearnerSnapshot } from "@/services/learner";
import { streakFromDays } from "@/services/analytics";

const MILESTONES = [
  { code: "first-model", title: "Baseline Assessed", description: "Completed a subject diagnostic", earned: (s) => s.diagnosticDone },
  { code: "ten-solved", title: "10 Questions Practised", description: "Solved 10 questions", earned: (s) => s.attempts >= 10 },
  { code: "hundred-solved", title: "100 Questions Practised", description: "Solved 100 questions", earned: (s) => s.attempts >= 100 },
  { code: "master-1", title: "First Strong Concept", description: "Reached 80%+ mastery on a concept", earned: (s) => s.mastered >= 1 },
  { code: "master-5", title: "Five Strong Concepts", description: "Reached 80%+ mastery on 5 concepts", earned: (s) => s.mastered >= 5 },
  { code: "master-10", title: "Ten Strong Concepts", description: "Reached 80%+ mastery on 10 concepts", earned: (s) => s.mastered >= 10 },
  { code: "myth-buster", title: "Misconception Resolved", description: "Corrected and verified a misconception", earned: (s) => s.resolvedMisconceptions >= 1 },
  { code: "retention", title: "Spaced Recall Verified", description: "Completed 3 spaced review cycles on a concept", earned: (s) => s.maxRepetitions >= 3 },
  { code: "exam-taker", title: "Mock Examination Completed", description: "Submitted a timed mock examination", earned: (s) => s.exams >= 1 },
];

/** Subject-scoped evidence milestones and weekly target tracking — no punitive streaks or leaderboards. */
export const getGamification = cache(async (userId) => {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const snapshot = await getLearnerSnapshot(userId);
  const conceptIds = snapshot.concepts.map((c) => c.id);
  const subjectId = snapshot.subject?.id ?? null;

  const [dayRows, [{ total }], [{ week }], [{ exams }], earnedRows] = await Promise.all([
    conceptIds.length
      ? db
          .selectDistinct({ day: sql`to_char(${t.questionAttempts.createdAt}, 'YYYY-MM-DD')` })
          .from(t.questionAttempts)
          .where(and(eq(t.questionAttempts.userId, userId), inArray(t.questionAttempts.conceptId, conceptIds), gte(t.questionAttempts.createdAt, new Date(now.getTime() - 120 * 86400000))))
      : Promise.resolve([]),
    conceptIds.length
      ? db.select({ total: count() }).from(t.questionAttempts).where(and(eq(t.questionAttempts.userId, userId), inArray(t.questionAttempts.conceptId, conceptIds)))
      : Promise.resolve([{ total: 0 }]),
    conceptIds.length
      ? db.select({ week: count() }).from(t.questionAttempts).where(and(eq(t.questionAttempts.userId, userId), inArray(t.questionAttempts.conceptId, conceptIds), gte(t.questionAttempts.createdAt, weekAgo)))
      : Promise.resolve([{ week: 0 }]),
    subjectId
      ? db.select({ exams: count() }).from(t.examAttempts).where(and(eq(t.examAttempts.userId, userId), eq(t.examAttempts.subjectId, subjectId), eq(t.examAttempts.status, "submitted")))
      : Promise.resolve([{ exams: 0 }]),
    db.select().from(t.userBadges).where(eq(t.userBadges.userId, userId)),
  ]);

  const stats = {
    diagnosticDone: Boolean(snapshot.profile?.diagnosticCompletedAt),
    attempts: total,
    streak: streakFromDays(dayRows.map((r) => r.day), now),
    mastered: snapshot.concepts.filter((c) => c.status === "mastered").length,
    resolvedMisconceptions: snapshot.misconceptions.filter((m) => m.status === "resolved").length,
    maxRepetitions: Math.max(0, ...snapshot.concepts.map((c) => c.schedule?.repetitions ?? 0)),
    exams,
  };

  const awardedAt = Object.fromEntries(earnedRows.map((b) => [b.code, b.awardedAt]));
  const fresh = MILESTONES.filter((b) => b.earned(stats) && !awardedAt[b.code]);
  if (fresh.length) {
    await db.insert(t.userBadges).values(fresh.map((b) => ({ userId, code: b.code }))).onConflictDoNothing();
    for (const b of fresh) awardedAt[b.code] = now;
  }

  const goal = snapshot.profile?.weeklyGoal ?? 30;
  return {
    stats,
    weekly: { done: week, goal, ratio: Math.min(1, week / goal) },
    badges: MILESTONES.map((b) => ({
      code: b.code,
      title: b.title,
      description: b.description,
      earned: Boolean(awardedAt[b.code]),
      awardedAt: awardedAt[b.code] ?? null,
    })),
    nextMilestone: [1, 5, 10, 20].find((n) => n > stats.mastered) ?? null,
  };
});
