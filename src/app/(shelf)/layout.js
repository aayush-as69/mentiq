import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { STUDENT_NAV } from "@/components/layout/studentNav";
import { getLocalUser } from "@/lib/localUser";
import { getStudentProfile } from "@/services/students";

// The Library, My notes and topic pages work across every subject, so they don't need one open.
export default async function ShelfLayout({ children }) {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (!profile?.onboardedAt) redirect("/onboarding");
  return (
    <AppShell user={user} nav={STUDENT_NAV} area="learn" home={profile.subjectId ? "/dashboard" : "/library"} subjects={profile.enrolments} activeSubjectId={profile.subjectId}>
      {children}
    </AppShell>
  );
}
