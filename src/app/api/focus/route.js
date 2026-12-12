import { z } from "zod";
import { route } from "@/lib/http";
import { getFocusWorkspace, startFocusSession, updateFocusSession } from "@/services/focus";
import { getStudentProfile } from "@/services/students";

export const dynamic = "force-dynamic";

export const GET = route(async ({ user }) => {
  const profile = await getStudentProfile(user.id);
  return getFocusWorkspace(user.id, profile?.subjectId ?? null);
});

const startSchema = z.object({
  conceptSlug: z.string().max(80).nullable().optional(),
  goal: z.string().min(1).max(200),
  plannedMinutes: z.number().int().min(5).max(180).default(25),
});

export const POST = route(async ({ user, body }) => {
  const profile = await getStudentProfile(user.id);
  const input = startSchema.parse(body);
  return startFocusSession(user.id, { ...input, subjectId: profile?.subjectId ?? null });
});

const patchSchema = z.object({
  id: z.number().int(),
  status: z.enum(["active", "paused", "completed"]).optional(),
  actualSeconds: z.number().min(0).max(86400).optional(),
  notes: z.string().max(4000).optional(),
});

export const PATCH = route(async ({ user, body }) => {
  const input = patchSchema.parse(body);
  return updateFocusSession(user.id, input.id, input);
});
