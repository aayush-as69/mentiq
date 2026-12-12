import { readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { dataDir } from "@/db";
import { route } from "@/lib/http";
import { getLocalUser } from "@/lib/localUser";
import { ensureDataStructure } from "@/lib/storage";
import { createWorkspaceBackup, exportPortableStudentData, listBackups, runIntegrityCheck } from "@/services/backup";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const user = await getLocalUser();
  const params = new URL(request.url).searchParams;

  if (params.get("portable") === "1") {
    const out = await exportPortableStudentData(user.id);
    return new NextResponse(out.bytes, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${out.fileName}"`,
      },
    });
  }

  const downloadFile = params.get("file");
  if (downloadFile) {
    const clean = path.basename(downloadFile);
    if (!clean.endsWith(".zip") || clean.includes("..")) {
      return NextResponse.json({ error: "Invalid backup filename." }, { status: 400 });
    }
    const paths = ensureDataStructure(dataDir);
    const full = path.join(paths.backups, clean);
    try {
      const bytes = readFileSync(/*turbopackIgnore: true*/ full);
      return new NextResponse(bytes, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${clean}"`,
        },
      });
    } catch {
      return NextResponse.json({ error: "Backup file not found." }, { status: 404 });
    }
  }

  if (params.get("check") === "1") {
    return NextResponse.json(await runIntegrityCheck(user.id));
  }

  const backups = await listBackups();
  return NextResponse.json({ backups });
}

export const POST = route(async ({ user, body }) => {
  const reason = typeof body?.reason === "string" ? body.reason.slice(0, 32) : "manual";
  const result = await createWorkspaceBackup(user.id, { reason });
  return {
    fileName: result.fileName,
    sizeBytes: result.sizeBytes,
    createdAt: result.createdAt,
    manifest: result.manifest,
  };
});
