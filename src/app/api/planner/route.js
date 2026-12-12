import { z } from "zod";
import { route } from "@/lib/http";
import { createAcademicEvent, deleteAcademicEvent, getPlannerOverview, updateAcademicEvent } from "@/services/planner";
import { getStudentProfile } from "@/services/students";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, user }) => {
  const params = new URL(request.url).searchParams;
  const profile = await getStudentProfile(user.id);
  const subjectId = params.get("subjectId") ? Number(params.get("subjectId")) : profile?.subjectId ?? null;
  return getPlannerOverview(user.id, subjectId);
});

const createSchema = z.object({
  subjectId: z.number().int().nullable().optional(),
  kind: z.enum(["exam", "assignment", "class", "task"]).default("task"),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  dueAt: z.string().min(1),
  estimatedMinutes: z.number().int().min(5).max(480).default(30),
  priority: z.number().int().min(1).max(3).default(2),
  recurrence: z.enum(["none", "daily", "weekly"]).default("none"),
});

export const POST = route(async ({ user, body }) => {
  const profile = await getStudentProfile(user.id);
  const input = createSchema.parse(body);
  return createAcademicEvent(user.id, { ...input, subjectId: input.subjectId ?? profile?.subjectId ?? null });
});

const patchSchema = z.object({
  id: z.number().int(),
  status: z.enum(["pending", "done", "missed"]).optional(),
  rescheduleDays: z.number().int().min(1).max(60).optional(),
  dueAt: z.string().optional(),
  title: z.string().min(1).max(200).optional(),
  estimatedMinutes: z.number().int().min(5).max(480).optional(),
});

export const PATCH = route(async ({ user, body }) => {
  const input = patchSchema.parse(body);
  return updateAcademicEvent(user.id, input.id, input);
});

export const DELETE = route(async ({ request, user }) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  return deleteAcademicEvent(user.id, id);
});
