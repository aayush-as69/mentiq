import { z } from "zod";
import { idParam, route } from "@/lib/http";
import { saveExamProgress } from "@/services/exam";

const schema = z.object({
  answers: z.record(z.string(), z.string().max(500)),
  marked: z.array(z.number().int()).max(120),
  timeSpentByQuestion: z.record(z.string(), z.number().min(0).max(10800)).optional(),
});

export const PATCH = route(async ({ user, params, body }) => saveExamProgress(user.id, idParam(params.id), schema.parse(body)));
