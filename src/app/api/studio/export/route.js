import { NextResponse } from "next/server";
import { getLocalUser } from "@/lib/localUser";
import { exportStudioPack } from "@/services/studio";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const user = await getLocalUser();
  const params = new URL(request.url).searchParams;
  const id = Number(params.get("id"));
  const format = params.get("format") === "json" ? "json" : "mentiqpack";
  const signed = params.get("signed") === "1";
  const out = await exportStudioPack(user.id, id, format, { signed });
  return new NextResponse(out.bytes, {
    headers: {
      "Content-Type": out.mime,
      "Content-Disposition": `attachment; filename="${out.fileName}"`,
    },
  });
}
