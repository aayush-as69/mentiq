import { ApiError, route } from "@/lib/http";
import { MAX_PACK_BYTES } from "@/packs/schema";
import { addPackFromFile, upgradePackFromFile } from "@/services/packs";

/** Installs or updates a pack from a .json or .mentiqpack file. */
export const POST = route(async ({ user, request }) => {
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "Choose a pack file to install.");
  }
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") throw new ApiError(400, "Choose a pack file to install.");
  if (file.size > MAX_PACK_BYTES) throw new ApiError(413, `Pack files can be at most ${Math.round(MAX_PACK_BYTES / 1024 / 1024)} MB.`);
  const bytes = Buffer.from(await file.arrayBuffer());
  const url = new URL(request.url);
  const mode = form.get("mode") || url.searchParams.get("mode");
  const packId = form.get("packId") || url.searchParams.get("packId");
  if (mode === "update" && packId) {
    return upgradePackFromFile(user.id, String(packId), bytes);
  }
  return addPackFromFile(user.id, bytes);
}, { raw: true });
