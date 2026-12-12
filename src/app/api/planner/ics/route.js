import { NextResponse } from "next/server";
import { getLocalUser } from "@/lib/localUser";
import { generateIcsCalendar } from "@/services/planner";
import { getStudentProfile } from "@/services/students";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const user = await getLocalUser();
  const params = new URL(request.url).searchParams;
  const profile = await getStudentProfile(user.id);
  const subjectId = params.get("subjectId") ? Number(params.get("subjectId")) : profile?.subjectId ?? null;
  const ics = await generateIcsCalendar(user.id, subjectId);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mentiq-academic-plan.ics"',
    },
  });
}
