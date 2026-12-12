import { z } from "zod";
import { ApiError, packParam, route } from "@/lib/http";
import { deletePack, exportPack, revertPack } from "@/services/packs";

/** Downloads the installed pack as .json or .mentiqpack ZIP archive. */
export const GET = route(async ({ params, request }) => {
  const packId = packParam(params.packId);
  const format = new URL(request.url).searchParams.get("format") === "mentiqpack" ? "mentiqpack" : "json";
  const content = await exportPack(packId, format);
  if (!content) throw new ApiError(404, "That pack isn't installed.");
  if (format === "mentiqpack") {
    return new Response(content, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${packId}.mentiqpack"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  return new Response(JSON.stringify(content, null, 1), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${packId}.json"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

/** Rolls back an updated pack to its stored previous version. */
export const POST = route(async ({ params, body }) => {
  const packId = packParam(params.packId);
  const { action } = z.object({ action: z.enum(["rollback"]) }).parse(body);
  if (action === "rollback") return revertPack(packId);
  throw new ApiError(400, "Unsupported pack action.");
});

/** Removes a pack, optionally preserving learner progress for future reinstall. */
export const DELETE = route(async ({ user, params, request }) => {
  const retainProgress = new URL(request.url).searchParams.get("retainProgress") === "1";
  return deletePack(user.id, packParam(params.packId), { retainProgress });
});
