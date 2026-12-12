import { readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { dataDir } from "@/db";
import { isTrustedRequest } from "@/lib/origin";
import { getLocalUser } from "@/lib/localUser";
import { ensureDataStructure } from "@/lib/storage";
import { previewBackupArchive, restoreWorkspaceBackup } from "@/services/backup";

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isTrustedRequest(request.headers, { writes: true })) {
    return NextResponse.json({ error: "Untrusted cross-origin request." }, { status: 403 });
  }
  const user = await getLocalUser();
  const params = new URL(request.url).searchParams;
  const preview = params.get("preview") === "1";

  let zipBuffer;
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "Choose a .zip backup archive." }, { status: 400 });
    }
    zipBuffer = Buffer.from(await file.arrayBuffer());
  } else {
    const body = await request.json().catch(() => ({}));
    const clean = path.basename(String(body.fileName || ""));
    if (!clean.endsWith(".zip") || clean.includes("..")) {
      return NextResponse.json({ error: "Invalid backup filename." }, { status: 400 });
    }
    const paths = ensureDataStructure(dataDir);
    zipBuffer = readFileSync(/*turbopackIgnore: true*/ path.join(paths.backups, clean));
  }

  try {
    if (preview) {
      return NextResponse.json(await previewBackupArchive(zipBuffer));
    }
    return NextResponse.json(await restoreWorkspaceBackup(user.id, zipBuffer));
  } catch (err) {
    return NextResponse.json({ error: err.message || "Backup operation failed." }, { status: err.status || 422 });
  }
}
