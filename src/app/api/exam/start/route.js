import { z } from "zod";
import { route } from "@/lib/http";
import { startExam } from "@/services/exam";

const startSchema = z
  .object({
    examId: z.number().int().optional(),
    custom: z
      .object({
        title: z.string().min(1).max(160).optional(),
        kind: z.enum(["mock", "unit", "sectional", "custom"]).default("custom"),
        questionCount: z.number().int().min(3).max(100).default(15),
        durationMinutes: z.number().int().min(5).max(240).default(25),
        negativeMarking: z.number().min(0).max(2).default(0),
        partialMarking: z.boolean().default(false),
        chapterSlugs: z.array(z.string().max(80)).nullable().optional(),
        difficulties: z.array(z.number().int().min(1).max(4)).nullable().optional(),
        distribution: z.record(z.string(), z.number().min(0).max(1)).optional(),
      })
      .optional(),
  })
  .optional();

export const POST = route(async ({ request, user }) => {
  let raw = null;
  try {
    const text = await request.text();
    if (text && text.trim()) raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const parsed = raw ? startSchema.parse(raw) : undefined;
  return startExam(user.id, parsed ?? {});
});
