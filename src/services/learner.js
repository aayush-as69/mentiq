import { cache } from "react";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { emptyRecord, misconceptionRisk, retentionEstimate, statusFor } from "@/engine/mastery";
import { summarizeModel } from "@/engine/learnerModel";
import { getSyllabus } from "@/services/syllabus";
import { loadProfile } from "@/services/students";

/** Recent question attempts in the open (or specified) subject, newest first, enriched with concept/chapter slugs. */
export async function loadRecentAttempts(userId, limit = 80, subjectIdOverride = null) {
  const profile = await loadProfile(userId);
  const subjectId = subjectIdOverride ?? profile?.subjectId ?? 0;
  if (!subjectId) return [];
  const syllabus = await getSyllabus(subjectId);
  const conceptIds = syllabus.concepts.map((c) => c.id);
  if (!conceptIds.length) return [];
  const rows = await db
    .select()
    .from(t.questionAttempts)
    .where(and(eq(t.questionAttempts.userId, userId), inArray(t.questionAttempts.conceptId, conceptIds)))
    .orderBy(desc(t.questionAttempts.createdAt), desc(t.questionAttempts.id))
    .limit(limit);
  return rows.map((a) => {
    const concept = syllabus.conceptById[a.conceptId];
    return {
      ...a,
      conceptSlug: concept?.slug,
      conceptName: concept?.name,
      chapterSlug: concept?.chapterSlug,
      questionCode: syllabus.questionById[a.questionId]?.code,
    };
  });
}
export const getRecentAttempts = cache(loadRecentAttempts);

/** Builds the living learner model view for the open (or specified) subject. */
export async function loadSnapshot(userId, subjectIdOverride = null) {
  const now = new Date();
  const profile = await loadProfile(userId);
  const targetSubjectId = subjectIdOverride ?? profile?.subjectId ?? 0;
  const syllabus = await getSyllabus(targetSubjectId);
  const subjectId = syllabus.subject?.id ?? null;

  const [modelRows, records, schedules, studentMisc] = await Promise.all([
    subjectId
      ? db
          .select()
          .from(t.learnerModels)
          .where(and(eq(t.learnerModels.userId, userId), eq(t.learnerModels.subjectId, subjectId)))
          .limit(1)
      : Promise.resolve([]),
    db.select().from(t.masteryRecords).where(eq(t.masteryRecords.userId, userId)),
    db.select().from(t.reviewSchedules).where(eq(t.reviewSchedules.userId, userId)),
    db.select().from(t.studentMisconceptions).where(eq(t.studentMisconceptions.userId, userId)),
  ]);
  const [model] = modelRows;

  const recordBy = Object.fromEntries(records.map((r) => [r.conceptId, r]));
  const scheduleBy = Object.fromEntries(schedules.map((s) => [s.conceptId, s]));

  const misconceptions = studentMisc
    .map((sm) => {
      const m = syllabus.misconceptionById[sm.misconceptionId];
      return m && m.subjectId === subjectId
        ? {
            code: m.code,
            name: m.name,
            description: m.description,
            correctModel: m.correctModel,
            intervention: m.intervention,
            severity: m.severity,
            conceptSlug: m.conceptSlug,
            conceptName: m.conceptName,
            status: sm.status,
            occurrences: sm.occurrences,
            correctAfter: sm.correctAfter,
            lastConfidence: sm.lastConfidence,
            lastDetectedAt: sm.lastDetectedAt,
          }
        : null;
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        (a.status === "resolved") - (b.status === "resolved") ||
        b.severity - a.severity ||
        new Date(b.lastDetectedAt) - new Date(a.lastDetectedAt),
    );

  const concepts = syllabus.concepts.map((c) => {
    const record = recordBy[c.id] ?? emptyRecord();
    const schedule = scheduleBy[c.id] ?? null;
    const activeMisconceptions = misconceptions.filter((m) => m.conceptSlug === c.slug && m.status !== "resolved");
    const attempts = record.attempts || 0;
    // Distinguish untested/insufficient evidence cleanly.
    const evidenceStrength = attempts === 0 ? "none" : attempts < 3 ? "insufficient" : attempts < 6 ? "moderate" : "strong";
    return {
      ...c,
      ...record,
      id: c.id,
      lastPracticedAt: recordBy[c.id]?.lastPracticedAt ?? null,
      status: statusFor(record.mastery, record.attempts),
      evidenceStrength,
      schedule,
      retention: retentionEstimate({ mastery: record.mastery, schedule, now }),
      activeMisconceptions,
      misconceptionRisk: misconceptionRisk(activeMisconceptions),
    };
  });

  const assessedCount = concepts.filter((c) => c.attempts > 0).length;
  const coverage = concepts.length ? assessedCount / concepts.length : 0;

  return {
    userId,
    profile,
    subject: syllabus.subject,
    model: model ?? null,
    concepts,
    conceptBySlug: Object.fromEntries(concepts.map((c) => [c.slug, c])),
    misconceptions,
    coverage,
    assessedCount,
    now,
  };
}
/** Memoised per request so layouts and pages share one load. */
export const getLearnerSnapshot = cache(loadSnapshot);

/** Recomputes and persists the subject-isolated aggregate learner model. */
export async function refreshLearnerModel(userId, subjectIdOverride = null) {
  const snapshot = await loadSnapshot(userId, subjectIdOverride);
  if (!snapshot.subject?.id) return null;
  const attempts = await loadRecentAttempts(userId, 150, snapshot.subject.id);
  const summary = summarizeModel({ concepts: snapshot.concepts, attempts });
  const values = { ...summary, updatedAt: new Date() };
  await db
    .insert(t.learnerModels)
    .values({ userId, subjectId: snapshot.subject.id, ...values })
    .onConflictDoUpdate({ target: [t.learnerModels.userId, t.learnerModels.subjectId], set: values });
  return summary;
}
