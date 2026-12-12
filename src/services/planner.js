import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { DAY_MS } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { getLearnerSnapshot } from "@/services/learner";
import { getTodayPlan } from "@/services/plan";

const VALID_KINDS = new Set(["exam", "assignment", "class", "task"]);
const VALID_STATUS = new Set(["pending", "done", "missed"]);

export async function getPlannerOverview(userId, subjectId = null, now = new Date()) {
  const [snapshot, plan, rawEvents] = await Promise.all([
    getLearnerSnapshot(userId, subjectId),
    getTodayPlan(userId, subjectId),
    db
      .select()
      .from(t.academicEvents)
      .where(eq(t.academicEvents.userId, userId))
      .orderBy(asc(t.academicEvents.dueAt), asc(t.academicEvents.id)),
  ]);

  const activeSubjectId = snapshot.subject?.id ?? subjectId ?? null;
  const events = rawEvents
    .filter((e) => !activeSubjectId || !e.subjectId || e.subjectId === activeSubjectId)
    .map((e) => ({
      ...e,
      isOverdue: e.status === "pending" && new Date(e.dueAt) < now,
    }));

  const pendingNext7Days = events.filter((e) => {
    if (e.status !== "pending") return false;
    const diff = new Date(e.dueAt).getTime() - now.getTime();
    return diff <= 7 * DAY_MS;
  });

  const dueConcepts = snapshot.concepts.filter((c) => c.schedule && new Date(c.schedule.dueAt) <= now);
  const weakOrUnassessed = snapshot.concepts.filter((c) => c.attempts === 0 || c.mastery < 0.65);

  const eventMinutes7d = pendingNext7Days.reduce((s, e) => s + (Number(e.estimatedMinutes) || 30), 0);
  const revisionMinutes7d = dueConcepts.length * 10;
  const dailyBudget = Math.max(15, Number(snapshot.profile?.dailyMinutes ?? 45));
  const weeklyCapacity = dailyBudget * 7;

  // Exam countdown & realistic pace analysis
  const upcomingExams = events.filter((e) => e.kind === "exam" && e.status === "pending" && new Date(e.dueAt) >= now);
  const nearestExam = upcomingExams[0] ?? null;
  const daysUntilExam = nearestExam ? Math.max(1, Math.ceil((new Date(nearestExam.dueAt).getTime() - now.getTime()) / DAY_MS)) : null;
  const remainingSyllabusMinutes = weakOrUnassessed.reduce((s, c) => s + Math.max(15, Number(c.estimatedMinutes) || 30), 0);

  let overloadWarning = null;
  if (eventMinutes7d + revisionMinutes7d > weeklyCapacity) {
    const excess = eventMinutes7d + revisionMinutes7d - weeklyCapacity;
    overloadWarning = {
      level: "high",
      message: `Scheduled tasks + revision (${eventMinutes7d + revisionMinutes7d} min) exceed your 7-day study capacity (${weeklyCapacity} min at ${dailyBudget} min/day) by ${excess} min. Prioritise high-weightage exams or extend daily study budget.`,
    };
  } else if (nearestExam && remainingSyllabusMinutes > daysUntilExam * dailyBudget) {
    const requiredPerDay = Math.ceil(remainingSyllabusMinutes / daysUntilExam);
    overloadWarning = {
      level: "moderate",
      message: `Completing all weak/unassessed topics (${Math.round(remainingSyllabusMinutes / 60)}h) before "${nearestExam.title}" (${daysUntilExam}d left) requires ~${requiredPerDay} min/day vs your ${dailyBudget} min/day preference. Focus on weak & high-prerequisite concepts first.`,
    };
  }

  return {
    subject: snapshot.subject,
    profile: snapshot.profile,
    plan,
    events,
    upcomingExams,
    missedOrOverdue: events.filter((e) => e.status === "missed" || e.isOverdue),
    workload: {
      dailyBudget,
      weeklyCapacity,
      scheduledMinutes7d: eventMinutes7d + revisionMinutes7d,
      remainingSyllabusMinutes,
      daysUntilExam,
      realistic: !overloadWarning,
      overloadWarning,
    },
  };
}

export async function createAcademicEvent(userId, input) {
  const kind = VALID_KINDS.has(input.kind) ? input.kind : "task";
  const title = String(input.title ?? "").trim().slice(0, 200);
  if (!title) throw new ApiError(400, "Title is required.");
  const dueAt = input.dueAt ? new Date(input.dueAt) : new Date(Date.now() + DAY_MS);
  if (Number.isNaN(dueAt.getTime())) throw new ApiError(400, "Invalid date.");

  const [created] = await db
    .insert(t.academicEvents)
    .values({
      userId,
      subjectId: input.subjectId ?? null,
      kind,
      title,
      description: input.description ? String(input.description).slice(0, 2000) : null,
      dueAt,
      estimatedMinutes: Math.max(5, Math.min(480, Number(input.estimatedMinutes) || 30)),
      priority: Math.max(1, Math.min(3, Number(input.priority) || 2)),
      recurrence: ["none", "daily", "weekly"].includes(input.recurrence) ? input.recurrence : "none",
      status: "pending",
    })
    .returning();
  return created;
}

export async function updateAcademicEvent(userId, eventId, input) {
  const [existing] = await db
    .select()
    .from(t.academicEvents)
    .where(and(eq(t.academicEvents.id, eventId), eq(t.academicEvents.userId, userId)))
    .limit(1);
  if (!existing) throw new ApiError(404, "Planner event not found.");

  const updates = {};
  if (input.status && VALID_STATUS.has(input.status)) {
    updates.status = input.status;
    updates.completedAt = input.status === "done" ? new Date() : null;
  }
  if (input.rescheduleDays) {
    const base = Math.max(Date.now(), new Date(existing.dueAt).getTime());
    updates.dueAt = new Date(base + Math.max(1, Math.min(60, Number(input.rescheduleDays))) * DAY_MS);
    updates.status = "pending";
    updates.completedAt = null;
  } else if (input.dueAt) {
    const d = new Date(input.dueAt);
    if (!Number.isNaN(d.getTime())) updates.dueAt = d;
  }
  if (input.title !== undefined) updates.title = String(input.title).trim().slice(0, 200) || existing.title;
  if (input.estimatedMinutes !== undefined) {
    updates.estimatedMinutes = Math.max(5, Math.min(480, Number(input.estimatedMinutes) || 30));
  }

  await db.update(t.academicEvents).set(updates).where(eq(t.academicEvents.id, eventId));
  return { id: eventId, ...updates };
}

export async function deleteAcademicEvent(userId, eventId) {
  const [deleted] = await db
    .delete(t.academicEvents)
    .where(and(eq(t.academicEvents.id, eventId), eq(t.academicEvents.userId, userId)))
    .returning({ id: t.academicEvents.id });
  if (!deleted) throw new ApiError(404, "Planner event not found.");
  return deleted;
}

function formatIcsUtc(date) {
  return new Date(date).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcs(s) {
  return String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Generates valid RFC 5545 iCalendar output for academic milestones and study sessions. */
export async function generateIcsCalendar(userId, subjectId = null) {
  const conds = [eq(t.academicEvents.userId, userId)];
  if (subjectId) conds.push(eq(t.academicEvents.subjectId, subjectId));
  const events = await db
    .select()
    .from(t.academicEvents)
    .where(and(...conds))
    .orderBy(asc(t.academicEvents.dueAt));

  // If no custom subject filter matched null-subject items, load global items too cleanly
  const globalRows = subjectId
    ? await db.select().from(t.academicEvents).where(and(eq(t.academicEvents.userId, userId), isNull(t.academicEvents.subjectId)))
    : [];

  const all = [...events, ...globalRows];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//mentiq//Academic Planner//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const ev of all) {
    const start = new Date(ev.dueAt);
    const end = new Date(start.getTime() + (Number(ev.estimatedMinutes) || 30) * 60_000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:mentiq-event-${ev.id}@mentiq.local`,
      `DTSTAMP:${formatIcsUtc(ev.createdAt || new Date())}`,
      `DTSTART:${formatIcsUtc(start)}`,
      `DTEND:${formatIcsUtc(end)}`,
      `SUMMARY:${escapeIcs(`[${ev.kind.toUpperCase()}] ${ev.title}`)}`,
      `DESCRIPTION:${escapeIcs(ev.description || `Estimated effort: ${ev.estimatedMinutes} minutes`)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
