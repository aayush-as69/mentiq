import { z } from "zod";
import { ApiError, route } from "@/lib/http";
import { createFileItem, createItem, listItems } from "@/services/notes";

const where = {
  subjectId: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().positive().optional()),
  conceptSlug: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/).optional()),
  tags: z.union([z.array(z.string().max(40)).max(12), z.string().max(400)]).optional(),
  collection: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(80).optional()),
  isBookmarked: z.boolean().optional(),
};
const note = z.object({ kind: z.literal("note"), title: z.string().trim().min(1, "give the note a title").max(200), body: z.string().max(150000).default(""), ...where });
const link = z.object({
  kind: z.literal("link"),
  title: z.string().trim().min(1, "give the link a title").max(200),
  body: z.string().max(2000).optional(),
  url: z.string().trim().max(500).url().refine((u) => /^https?:\/\//i.test(u), "links must start with http:// or https://"),
  ...where,
});
const fileMeta = z.object({ title: z.string().trim().max(200).optional(), body: z.string().max(2000).optional(), ...where });

export const GET = route(async ({ user, request }) => {
  const sp = new URL(request.url).searchParams;
  const items = await listItems(user.id, {
    q: sp.get("q") || undefined,
    kind: sp.get("kind") || undefined,
    subjectId: Number(sp.get("subjectId")) || undefined,
    trashed: sp.get("trashed") === "1",
  });
  return { items };
});

export const POST = route(async ({ user, request }) => {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    let form;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "The upload didn't arrive complete. Please try again.");
    }
    const meta = fileMeta.parse({
      title: form.get("title") ?? undefined,
      body: form.get("body") ?? undefined,
      subjectId: form.get("subjectId"),
      conceptSlug: form.get("conceptSlug"),
      tags: form.get("tags") ?? undefined,
      collection: form.get("collection") ?? undefined,
    });
    return createFileItem(user.id, form.get("file"), meta);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "Invalid request.");
  }
  return createItem(user.id, z.discriminatedUnion("kind", [note, link]).parse(body));
}, { raw: true });
