import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getSyllabus } from "@/services/syllabus";

export async function getFocusWorkspace(userId, subjectId = null) {
  const conds = [eq(t.focusSessions.userId, userId)];
  if (subjectId) conds.push(eq(t.focusSessions.subjectId, subjectId));

  const [sessions, syllabus] = await Promise.all([
    db.select().from(t.focusSessions).where(and(...conds)).orderBy(desc(t.focusSessions.startedAt)).limit(30),
    getSyllabus(subjectId),
  ]);

  const active = sessions.find((s) => s.status === "active" || s.status === "paused") ?? null;
  const totalSeconds = sessions.reduce((s, r) => s + (Number(r.actualSeconds) || 0), 0);

  return {
    active,
    history: sessions.map((s) => ({
      ...s,
      conceptName: s.conceptId ? syllabus.conceptById[s.conceptId]?.name ?? null : null,
      subjectName: s.subjectId ? syllabus.subjects.find((x) => x.id === s.subjectId)?.name ?? null : null,
    })),
    totalMinutes: Math.round(totalSeconds / 60),
    concepts: syllabus.concepts.map((c) => ({ slug: c.slug, name: c.name })),
  };
}

export async function startFocusSession(userId, { subjectId, conceptSlug, goal, plannedMinutes = 25 }) {
  const syllabus = await getSyllabus(subjectId || null);
  const concept = conceptSlug ? syllabus.conceptBySlug[conceptSlug] : null;
  const cleanGoal = String(goal ?? "").trim().slice(0, 200) || (concept ? `Study ${concept.name}` : "Focused study session");

  // Complete any stale open session cleanly before starting a new one
  await db
    .update(t.focusSessions)
    .set({ status: "completed", endedAt: new Date() })
    .where(and(eq(t.focusSessions.userId, userId), eq(t.focusSessions.status, "active")));

  const [created] = await db
    .insert(t.focusSessions)
    .values({
      userId,
      subjectId: subjectId ?? concept?.subjectId ?? null,
      conceptId: concept?.id ?? null,
      goal: cleanGoal,
      plannedMinutes: Math.max(5, Math.min(180, Number(plannedMinutes) || 25)),
      actualSeconds: 0,
      status: "active",
    })
    .returning();
  return created;
}

export async function updateFocusSession(userId, sessionId, { status, actualSeconds, notes }) {
  const [existing] = await db
    .select()
    .from(t.focusSessions)
    .where(and(eq(t.focusSessions.id, sessionId), eq(t.focusSessions.userId, userId)))
    .limit(1);
  if (!existing) throw new ApiError(404, "Focus session not found.");

  const updates = {};
  if (status && ["active", "paused", "completed"].includes(status)) {
    updates.status = status;
    if (status === "completed") updates.endedAt = new Date();
  }
  if (actualSeconds !== undefined) {
    updates.actualSeconds = Math.max(0, Math.min(86400, Math.round(Number(actualSeconds) || 0)));
  }
  if (notes !== undefined) {
    updates.notes = String(notes ?? "").slice(0, 4000);
  }

  const [updated] = await db
    .update(t.focusSessions)
    .set(updates)
    .where(eq(t.focusSessions.id, sessionId))
    .returning();
  return updated;
}
