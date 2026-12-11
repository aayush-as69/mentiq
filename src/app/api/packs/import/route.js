import { ApiError, route } from "@/lib/http";
import { MAX_PACK_BYTES } from "@/packs/schema";
import { addPackFromFile } from "@/services/packs";

/** Installs a pack from a .json file the learner chose (from a friend, a teacher or a download). */
export const POST = route(async ({ user, request }) => {
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "Choose a pack file to install.");
  }
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") throw new ApiError(400, "Choose a pack file to install.");
  if (file.size > MAX_PACK_BYTES) throw new ApiError(413, `Pack files can be at most ${MAX_PACK_BYTES / 1024 / 1024} MB.`);
  return addPackFromFile(user.id, Buffer.from(await file.arrayBuffer()));
}, { raw: true });
