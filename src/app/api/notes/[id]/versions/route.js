import { z } from "zod";
import { idParam, route } from "@/lib/http";
import { listNoteVersions, restoreNoteVersion } from "@/services/notes";

export const GET = route(async ({ user, params }) => ({
  versions: await listNoteVersions(user.id, idParam(params.id)),
}));

export const POST = route(async ({ user, params, body }) => {
  const { versionId } = z.object({ versionId: z.number().int().positive() }).parse(body);
  return restoreNoteVersion(user.id, idParam(params.id), versionId);
});
