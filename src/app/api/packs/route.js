import { z } from "zod";
import { route } from "@/lib/http";
import { addBundledPack, addCataloguePack } from "@/services/packs";

const schema = z.object({ packId: z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/), from: z.enum(["bundled", "catalogue"]).default("bundled") });

/** Installs a pack that came with Mentiq, or one from the online catalogue. */
export const POST = route(async ({ user, body }) => {
  const { packId, from } = schema.parse(body);
  const result = from === "catalogue" ? await addCataloguePack(user.id, packId) : await addBundledPack(user.id, packId);
  return { ok: true, ...result };
});
