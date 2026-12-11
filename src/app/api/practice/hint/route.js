import { z } from "zod";
import { route } from "@/lib/http";
import { getHint } from "@/services/learning";

const schema = z.object({ questionId: z.number().int(), level: z.number().int().min(1).max(4) });

export const POST = route(async ({ user, body }) => {
  const { questionId, level } = schema.parse(body);
  return getHint(user.id, questionId, level);
});
