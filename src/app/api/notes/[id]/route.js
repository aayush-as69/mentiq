import { z } from "zod";
import { idParam, route } from "@/lib/http";
import { deleteItem, restoreItem, updateItem } from "@/services/notes";

const schema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().max(150000).optional(),
  url: z.string().trim().max(500).url().refine((u) => /^https?:\/\//i.test(u), "links must start with http:// or https://").optional(),
  tags: z.union([z.array(z.string().max(40)).max(12), z.string().max(400)]).optional(),
  collection: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(80).nullable().optional()),
  isBookmarked: z.boolean().optional(),
  readingPosition: z.record(z.string(), z.unknown()).optional(),
  subjectId: z.preprocess((v) => (v === "" ? null : v), z.number().int().positive().nullable().optional()),
  conceptSlug: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/).nullable().optional()),
});

export const PATCH = route(async ({ user, params, body }) => updateItem(user.id, idParam(params.id), schema.parse(body)));

export const POST = route(async ({ user, params, body }) => {
  const { action } = z.object({ action: z.enum(["restore"]) }).parse(body);
  if (action === "restore") return restoreItem(user.id, idParam(params.id));
  return { ok: false };
});

export const DELETE = route(async ({ user, params, request }) => {
  const permanent = new URL(request.url).searchParams.get("permanent") === "1";
  return deleteItem(user.id, idParam(params.id), { permanent });
});
