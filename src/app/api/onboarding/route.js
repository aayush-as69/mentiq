import { z } from "zod";
import { route } from "@/lib/http";
import { saveOnboarding } from "@/services/students";

const optionalNumber = (min, max) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : Number(v)), z.number().int().min(min).max(max).optional());
const optionalText = (max) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(max).optional());

const upcomingExam = z.object({
  title: z.string().trim().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subject: z.string().trim().max(80).optional(),
});

const schema = z.object({
  name: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? "Learner" : v), z.string().trim().min(1).max(80).default("Learner")),
  studyLevel: z.enum(["school", "college", "university", "competitive", "independent", "other"]).default("school"),
  board: optionalText(120),
  university: optionalText(120),
  grade: optionalNumber(1, 12),
  course: optionalText(80),
  programme: optionalText(80),
  branch: optionalText(80),
  year: optionalNumber(1, 8),
  semester: optionalText(40),
  packs: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/)).max(15).default([]),
  allowEmpty: z.boolean().optional(),
  skip: z.boolean().optional(),
  exam: optionalText(80),
  upcomingExams: z.array(upcomingExam).max(20).optional(),
  confidence: z.coerce.number().int().min(1).max(5).default(3),
  goals: z.array(z.string().trim().max(80)).max(6).default([]),
  pace: z.enum(["relaxed", "steady", "intensive"]).default("steady"),
  dailyMinutes: z.coerce.number().int().min(10).max(480).default(45),
  targetScore: optionalNumber(1, 100),
  weeklyGoal: z.coerce.number().int().min(5).max(500).default(30),
  joinCode: z.string().trim().max(24).optional(),
});

export const POST = route(async ({ user, body }) => {
  const parsed = schema.parse(body);
  const { diagnosticDone, hasSubject } = await saveOnboarding(user.id, parsed);
  return {
    redirect: !hasSubject ? "/dashboard" : diagnosticDone || parsed.skip ? "/dashboard" : "/diagnostic",
  };
});
