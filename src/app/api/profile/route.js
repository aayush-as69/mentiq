import { z } from "zod";
import { route } from "@/lib/http";
import { loadProfile, updateAcademicProfile } from "@/services/students";

const optionalText = (max) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable().optional());
const optionalNumber = (min, max) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(min).max(max).nullable().optional());

const schema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  studyLevel: z.enum(["school", "college", "university", "competitive", "independent", "other"]).optional(),
  board: optionalText(120),
  university: optionalText(120),
  grade: optionalNumber(1, 12),
  course: optionalText(80),
  programme: optionalText(80),
  branch: optionalText(80),
  year: optionalNumber(1, 8),
  semester: optionalText(40),
  exam: optionalText(80),
  upcomingExams: z.array(z.object({ title: z.string().trim().min(1).max(120), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), subject: z.string().trim().max(80).optional() })).max(20).optional(),
  confidence: z.coerce.number().int().min(1).max(5).optional(),
  goals: z.array(z.string().trim().max(80)).max(6).optional(),
  pace: z.enum(["relaxed", "steady", "intensive"]).optional(),
  dailyMinutes: z.coerce.number().int().min(10).max(480).optional(),
  targetScore: optionalNumber(1, 100),
  weeklyGoal: z.coerce.number().int().min(5).max(500).optional(),
});

export const GET = route(async ({ user }) => {
  const profile = await loadProfile(user.id);
  return { user, profile };
});

export const PATCH = route(async ({ user, body }) => {
  const profile = await updateAcademicProfile(user.id, schema.parse(body));
  return { profile };
});
