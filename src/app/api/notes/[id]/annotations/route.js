import { z } from "zod";
import { idParam, route } from "@/lib/http";
import { createAnnotation, deleteAnnotation, listAnnotations } from "@/services/notes";

const schema = z.object({
  page: z.coerce.number().int().min(1).max(5000).default(1),
  kind: z.enum(["bookmark", "highlight", "note"]).default("note"),
  quote: z.string().max(2000).optional(),
  note: z.string().max(4000).optional(),
  color: z.enum(["ochre", "sage", "sky", "crimson"]).default("ochre"),
  linkedItemId: z.number().int().positive().nullable().optional(),
});

export const GET = route(async ({ user, params }) => ({
  annotations: await listAnnotations(user.id, idParam(params.id)),
}));

export const POST = route(async ({ user, params, body }) =>
  createAnnotation(user.id, idParam(params.id), schema.parse(body)),
);

export const DELETE = route(async ({ user, params, request }) => {
  const annotationId = idParam(new URL(request.url).searchParams.get("annotationId"));
  return deleteAnnotation(user.id, idParam(params.id), annotationId);
});
