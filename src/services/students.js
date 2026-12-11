import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { installBundledPack } from "@/packs/install";

/**
 * The learner's profile with the subject they have open. A learner can study several subjects
 * (one per installed pack they added); the diagnostic is per subject, so `diagnosticCompletedAt`
 * here is the open subject's. Returns null before onboarding.
 */
export async function loadProfile(userId) {
  const [[profile], enrolled] = await Promise.all([
    db.select().from(t.studentProfiles).where(eq(t.studentProfiles.userId, userId)).limit(1),
    db.select({ subjectId: t.enrolments.subjectId, diagnosticCompletedAt: t.enrolments.diagnosticCompletedAt, name: t.subjects.name, slug: t.subjects.slug, grade: t.subjects.grade })
      .from(t.enrolments).innerJoin(t.subjects, eq(t.subjects.id, t.enrolments.subjectId))
      .where(eq(t.enrolments.userId, userId)).orderBy(asc(t.enrolments.addedAt), asc(t.enrolments.id)),
  ]);
  if (!profile) return null;
  const active = enrolled.find((e) => e.subjectId === profile.subjectId) ?? enrolled[0] ?? null;
  return { ...profile, subjectId: active?.subjectId ?? null, diagnosticCompletedAt: active?.diagnosticCompletedAt ?? null, enrolments: enrolled };
}
export const getStudentProfile = cache(loadProfile);

/** Adds a subject to the learner's list (no-op if it's already there). */
export async function enrol(userId, subjectId, tx = db) {
  await tx.insert(t.enrolments).values({ userId, subjectId }).onConflictDoNothing();
}

/** Opens another of the learner's subjects. Practice, the exam, the plan and progress all follow it. */
export async function setActiveSubject(userId, subjectId) {
  const [row] = await db.select({ id: t.enrolments.id }).from(t.enrolments).where(and(eq(t.enrolments.userId, userId), eq(t.enrolments.subjectId, subjectId))).limit(1);
  if (!row) throw new ApiError(404, "Add that subject from the Library first.");
  await db.update(t.studentProfiles).set({ subjectId }).where(eq(t.studentProfiles.userId, userId));
  const { refreshLearnerModel } = await import("@/services/learner");
  await refreshLearnerModel(userId);
}

export async function saveOnboarding(userId, input) {
  // Install the packs they picked first (each is its own transaction), then enrol them.
  const subjectIds = [];
  for (const packId of input.packs) {
    const result = await installBundledPack(packId);
    subjectIds.push(result.subjectId);
  }
  if (!subjectIds.length) throw new ApiError(400, "Pick at least one study pack to start with.");

  let classroomId = null;
  if (input.joinCode) {
    const [classroom] = await db.select().from(t.classrooms).where(eq(t.classrooms.joinCode, input.joinCode.trim().toUpperCase())).limit(1);
    if (!classroom) throw new ApiError(400, "That class code wasn't found. Leave it blank, or use 10A-PHY to join the sample class.");
    classroomId = classroom.id;
  }
  const school = input.studyLevel === "school";
  const values = {
    classroomId, subjectId: subjectIds[0], studyLevel: input.studyLevel,
    board: school ? input.board ?? null : null, grade: school ? input.grade ?? null : null,
    course: school ? null : input.course ?? null, branch: school ? null : input.branch ?? null, year: school ? null : input.year ?? null,
    exam: input.exam ?? null, confidence: input.confidence, goals: input.goals,
    pace: input.pace, dailyMinutes: input.dailyMinutes, targetScore: input.targetScore ?? null, weeklyGoal: input.weeklyGoal, onboardedAt: new Date(),
  };
  await db.transaction(async (tx) => {
    await tx.update(t.users).set({ name: input.name }).where(eq(t.users.id, userId));
    await tx.insert(t.learnerModels).values({ userId }).onConflictDoNothing();
    for (const id of subjectIds) await enrol(userId, id, tx);
    await tx.insert(t.studentProfiles).values({ userId, ...values }).onConflictDoUpdate({ target: t.studentProfiles.userId, set: values });
  });
  const profile = await loadProfile(userId);
  return { diagnosticDone: Boolean(profile?.diagnosticCompletedAt) };
}
