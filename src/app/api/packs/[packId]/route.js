import { ApiError, packParam, route } from "@/lib/http";
import { deletePack, exportPack } from "@/services/packs";

/** Downloads the installed pack as a file, to keep or share. */
export const GET = route(async ({ params }) => {
  const packId = packParam(params.packId);
  const content = await exportPack(packId);
  if (!content) throw new ApiError(404, "That pack isn't installed.");
  return new Response(JSON.stringify(content, null, 1), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${packId}.json"`, "X-Content-Type-Options": "nosniff" },
  });
});

/** Removes a pack and the progress made in it. */
export const DELETE = route(async ({ user, params }) => deletePack(user.id, packParam(params.packId)));
