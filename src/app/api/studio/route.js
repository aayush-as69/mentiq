import { z } from "zod";
import { route } from "@/lib/http";
import {
  applyOverlayToStudioPack,
  bumpStudioPackVersion,
  createStudioPack,
  deleteStudioPack,
  generateAuthorSigningIdentity,
  getPublicAuthorSigningInfo,
  getStudioPack,
  installStudioPack,
  listStudioPacks,
  saveStudioPack,
} from "@/services/studio";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, user }) => {
  const sp = new URL(request.url).searchParams;
  if (sp.get("signingKey") === "1") return getPublicAuthorSigningInfo();
  const idParam = sp.get("id");
  if (idParam) return getStudioPack(user.id, Number(idParam));
  return listStudioPacks(user.id);
});

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    mode: z.enum(["blank", "fork"]).default("blank"),
    packId: z.string().max(60).optional(),
    title: z.string().max(120).optional(),
    subjectName: z.string().max(100).optional(),
    level: z.string().max(32).optional(),
    author: z.string().max(120).optional(),
    sourcePackId: z.string().max(60).optional(),
  }),
  z.object({
    action: z.literal("save"),
    id: z.number().int(),
    content: z.record(z.string(), z.unknown()),
    note: z.string().max(160).optional(),
  }),
  z.object({
    action: z.literal("bump"),
    id: z.number().int(),
    part: z.enum(["patch", "minor", "major"]).default("patch"),
  }),
  z.object({
    action: z.literal("overlay"),
    id: z.number().int(),
    overlay: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("install"),
    id: z.number().int(),
  }),
  z.object({
    action: z.literal("generate_key"),
  }),
]);

export const POST = route(async ({ user, body }) => {
  const input = postSchema.parse(body);
  if (input.action === "create") return createStudioPack(user.id, input);
  if (input.action === "save") return saveStudioPack(user.id, input.id, input.content, input.note);
  if (input.action === "bump") return bumpStudioPackVersion(user.id, input.id, input.part);
  if (input.action === "overlay") return applyOverlayToStudioPack(user.id, input.id, input.overlay);
  if (input.action === "generate_key") return generateAuthorSigningIdentity();
  return installStudioPack(user.id, input.id);
});

export const DELETE = route(async ({ request, user }) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  return deleteStudioPack(user.id, id);
});
