import { NextResponse } from "next/server";
import { getLocalUser } from "@/lib/localUser";
import { readOcrTrainedData } from "@/lib/ocr";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  await getLocalUser();
  const { code } = await params;
  const bytes = readOcrTrainedData(code);
  if (!bytes) {
    return NextResponse.json({ error: "Language pack not found locally." }, { status: 404 });
  }
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
