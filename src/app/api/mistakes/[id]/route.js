import { z } from "zod";
import { route } from "@/lib/http";
import { updateMistake } from "@/services/mistakes";

const patchSchema = z.object({
  personalNote: z.string().max(4000).nullable().optional(),
  errorCategory: z.string().max(40).optional(),
  isBookmarked: z.boolean().optional(),
  markReassessing: z.boolean().optional(),
});

export const PATCH = route(async ({ user, body, params }) => {
  const { id } = await params;
  const input = patchSchema.parse(body);
  return updateMistake(user.id, Number(id), input);
});
