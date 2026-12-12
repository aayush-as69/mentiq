import { NextResponse } from "next/server";
import { getLocalUser } from "@/lib/localUser";
import { exportAnkiTsv } from "@/services/revision";
import { getStudentProfile } from "@/services/students";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const user = await getLocalUser();
  const params = new URL(request.url).searchParams;
  const profile = await getStudentProfile(user.id);
  const subjectId = params.get("subjectId") ? Number(params.get("subjectId")) : profile?.subjectId ?? null;
  const tsv = await exportAnkiTsv(user.id, subjectId);
  return new NextResponse(tsv, {
    headers: {
      "Content-Type": "text/tab-separated-values; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mentiq-flashcards-anki.txt"',
    },
  });
}
