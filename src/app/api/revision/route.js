import { z } from "zod";
import { route } from "@/lib/http";
import { getRevisionWorkspace, postponeFlashcard, reviewFlashcard, createFlashcard, updateFlashcard, deleteFlashcard } from "@/services/revision";
import { getStudentProfile } from "@/services/students";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, user }) => {
  const params = new URL(request.url).searchParams;
  const profile = await getStudentProfile(user.id);
  const subjectId = params.get("subjectId") ? Number(params.get("subjectId")) : profile?.subjectId ?? null;
  return getRevisionWorkspace(user.id, subjectId, { filter: params.get("filter") || "due" });
});

const postSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("review"), cardId: z.number().int(), rating: z.number().int().min(1).max(4) }),
  z.object({ action: z.literal("postpone"), cardId: z.number().int(), days: z.number().int().min(1).max(30).default(1) }),
  z.object({
    action: z.literal("create"),
    subjectId: z.number().int().optional(),
    conceptSlug: z.string().max(80).nullable().optional(),
    cardType: z.enum(["basic", "definition", "formula", "diagram", "conceptual", "viva"]).default("basic"),
    front: z.string().min(1).max(2000),
    back: z.string().min(1).max(4000),
    hint: z.string().max(500).nullable().optional(),
    tags: z.array(z.string().max(30)).max(8).optional(),
    sourceKind: z.enum(["manual", "note", "mistake", "pack", "ai_draft"]).default("manual"),
    sourceId: z.string().max(80).nullable().optional(),
  }),
]);

export const POST = route(async ({ user, body }) => {
  const input = postSchema.parse(body);
  if (input.action === "review") return reviewFlashcard(user.id, input.cardId, input.rating);
  if (input.action === "postpone") return postponeFlashcard(user.id, input.cardId, input.days);
  const profile = await getStudentProfile(user.id);
  return createFlashcard(user.id, { ...input, subjectId: input.subjectId ?? profile?.subjectId });
});

const patchSchema = z.object({
  cardId: z.number().int(),
  front: z.string().min(1).max(2000).optional(),
  back: z.string().min(1).max(4000).optional(),
  hint: z.string().max(500).nullable().optional(),
  cardType: z.enum(["basic", "definition", "formula", "diagram", "conceptual", "viva"]).optional(),
  tags: z.array(z.string().max(30)).max(8).optional(),
});

export const PATCH = route(async ({ user, body }) => {
  const input = patchSchema.parse(body);
  return updateFlashcard(user.id, input.cardId, input);
});

export const DELETE = route(async ({ request, user }) => {
  const id = Number(new URL(request.url).searchParams.get("cardId"));
  return deleteFlashcard(user.id, id);
});
