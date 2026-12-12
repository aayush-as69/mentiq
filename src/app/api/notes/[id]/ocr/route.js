import { z } from "zod";
import { ApiError, route } from "@/lib/http";
import { getOcrStatus } from "@/lib/ocr";
import { applyItemOcr } from "@/services/notes";

const postSchema = z.object({
  text: z.string().max(250_000).optional(),
  mode: z.enum(["client", "server"]).default("client"),
});

export const GET = route(async () => getOcrStatus());

export const POST = route(async ({ user, params, body }) => {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, "Invalid item id.");
  const input = postSchema.parse(body ?? {});
  return applyItemOcr(user.id, id, input);
});
