import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { STUDENT_NAV } from "@/components/layout/studentNav";
import { getLocalUser } from "@/lib/localUser";
import { getNotifications } from "@/services/notifications";
import { getStudentProfile } from "@/services/students";

export default async function StudentLayout({ children }) {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (!profile?.onboardedAt) redirect("/onboarding");
  // Every page here works on the open subject; with none installed, the Library is where to add one.
  if (!profile.subjectId) redirect("/library");
  const notifications = await getNotifications(user.id);
  return (
    <AppShell user={user} nav={STUDENT_NAV} notifications={notifications} area="learn" home="/dashboard" subjects={profile.enrolments} activeSubjectId={profile.subjectId}>
      {children}
    </AppShell>
  );
}
