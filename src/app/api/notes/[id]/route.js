import { z } from "zod";
import { idParam, route } from "@/lib/http";
import { deleteItem, updateItem } from "@/services/notes";

const schema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().max(100000).optional(),
  url: z.string().trim().max(500).url().refine((u) => /^https?:\/\//i.test(u), "links must start with http:// or https://").optional(),
  tags: z.union([z.array(z.string().max(40)).max(12), z.string().max(400)]).optional(),
  subjectId: z.preprocess((v) => (v === "" ? null : v), z.number().int().positive().nullable().optional()),
  conceptSlug: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/).nullable().optional()),
});

export const PATCH = route(async ({ user, params, body }) => updateItem(user.id, idParam(params.id), schema.parse(body)));
export const DELETE = route(async ({ user, params }) => deleteItem(user.id, idParam(params.id)));
