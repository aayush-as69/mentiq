import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { installBundledPack } from "@/packs/install";
import { invalidateSyllabus } from "@/services/syllabus";

/**
 * The learner's profile with the subject they have open. A learner can study several subjects
 * (one per installed pack they added); the diagnostic is per subject, so `diagnosticCompletedAt`
 * here is the open subject's. Returns null before onboarding.
 */
export async function loadProfile(userId) {
  const [[profile], enrolled] = await Promise.all([
    db.select().from(t.studentProfiles).where(eq(t.studentProfiles.userId, userId)).limit(1),
    db
      .select({
        subjectId: t.enrolments.subjectId,
        diagnosticCompletedAt: t.enrolments.diagnosticCompletedAt,
        name: t.subjects.name,
        slug: t.subjects.slug,
        grade: t.subjects.grade,
        curriculum: t.subjects.curriculum,
      })
      .from(t.enrolments)
      .innerJoin(t.subjects, eq(t.subjects.id, t.enrolments.subjectId))
      .where(eq(t.enrolments.userId, userId))
      .orderBy(asc(t.enrolments.addedAt), asc(t.enrolments.id)),
  ]);
  if (!profile) return null;
  const active = enrolled.find((e) => e.subjectId === profile.subjectId) ?? enrolled[0] ?? null;
  return {
    ...profile,
    subjectId: active?.subjectId ?? null,
    diagnosticCompletedAt: active?.diagnosticCompletedAt ?? null,
    enrolments: enrolled,
  };
}
export const getStudentProfile = cache(loadProfile);

/** Adds a subject to the learner's list (no-op if it's already there). */
export async function enrol(userId, subjectId, tx = db) {
  await tx.insert(t.enrolments).values({ userId, subjectId }).onConflictDoNothing();
  await tx
    .insert(t.learnerModels)
    .values({ userId, subjectId })
    .onConflictDoNothing({ target: [t.learnerModels.userId, t.learnerModels.subjectId] });
}

/** Opens another of the learner's subjects. Practice, the exam, the plan and progress all follow it. */
export async function setActiveSubject(userId, subjectId) {
  const [row] = await db
    .select({ id: t.enrolments.id })
    .from(t.enrolments)
    .where(and(eq(t.enrolments.userId, userId), eq(t.enrolments.subjectId, subjectId)))
    .limit(1);
  if (!row) throw new ApiError(404, "Add that subject from the Library first.");
  await db.update(t.studentProfiles).set({ subjectId }).where(eq(t.studentProfiles.userId, userId));
  const { refreshLearnerModel } = await import("@/services/learner");
  await refreshLearnerModel(userId, subjectId);
}

export async function saveOnboarding(userId, input) {
  const packs = input.packs ?? [];
  if (!packs.length && !input.allowEmpty && !input.skip) {
    throw new ApiError(400, "Pick at least one study pack to start with, or choose Start with an empty workspace.");
  }
  const subjectIds = [];
  for (const packId of packs) {
    const result = await installBundledPack(packId);
    subjectIds.push(result.subjectId);
  }
  invalidateSyllabus();

  let classroomId = null;
  if (input.joinCode) {
    const [classroom] = await db
      .select()
      .from(t.classrooms)
      .where(eq(t.classrooms.joinCode, input.joinCode.trim().toUpperCase()))
      .limit(1);
    if (!classroom) {
      throw new ApiError(400, "That class code wasn't found. Leave it blank, or use 10A-PHY to join the sample class.");
    }
    classroomId = classroom.id;
  }

  const level = input.studyLevel || "school";
  const school = level === "school";
  const college = level === "college" || level === "university";
  const values = {
    classroomId,
    subjectId: subjectIds[0] ?? null,
    studyLevel: level,
    board: school ? input.board ?? null : null,
    university: college ? input.university ?? null : null,
    grade: school ? input.grade ?? null : null,
    course: college ? input.course ?? input.programme ?? null : null,
    programme: college ? input.programme ?? input.course ?? null : null,
    branch: college ? input.branch ?? null : null,
    year: college ? input.year ?? null : null,
    semester: college ? input.semester ?? null : null,
    exam: input.exam ?? null,
    upcomingExams: input.upcomingExams ?? [],
    confidence: input.confidence ?? 3,
    goals: input.goals ?? [],
    pace: input.pace ?? "steady",
    dailyMinutes: input.dailyMinutes ?? 45,
    targetScore: input.targetScore ?? null,
    weeklyGoal: input.weeklyGoal ?? 30,
    skippedOnboarding: Boolean(input.skip),
    onboardedAt: new Date(),
  };

  await db.transaction(async (tx) => {
    await tx.update(t.users).set({ name: input.name || "Learner" }).where(eq(t.users.id, userId));
    for (const id of subjectIds) await enrol(userId, id, tx);
    await tx
      .insert(t.studentProfiles)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: t.studentProfiles.userId, set: values });
  });

  const profile = await loadProfile(userId);
  return {
    diagnosticDone: Boolean(profile?.diagnosticCompletedAt),
    hasSubject: Boolean(profile?.subjectId),
  };
}

export async function updateAcademicProfile(userId, patch) {
  const existing = await loadProfile(userId);
  if (!existing) throw new ApiError(404, "Complete initial setup first.");
  const updates = {};
  const fields = [
    "studyLevel",
    "board",
    "university",
    "grade",
    "course",
    "programme",
    "branch",
    "year",
    "semester",
    "exam",
    "upcomingExams",
    "confidence",
    "goals",
    "pace",
    "dailyMinutes",
    "targetScore",
    "weeklyGoal",
  ];
  for (const key of fields) {
    if (patch[key] !== undefined) updates[key] = patch[key];
  }
  await db.transaction(async (tx) => {
    if (patch.name) await tx.update(t.users).set({ name: patch.name }).where(eq(t.users.id, userId));
    if (Object.keys(updates).length) {
      await tx.update(t.studentProfiles).set(updates).where(eq(t.studentProfiles.userId, userId));
    }
  });
  return loadProfile(userId);
}
