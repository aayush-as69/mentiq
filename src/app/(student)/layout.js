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
  const notifications = profile.subjectId ? await getNotifications(user.id) : [];
  return (
    <AppShell
      user={user}
      nav={STUDENT_NAV}
      notifications={notifications}
      home="/dashboard"
      subjects={profile.enrolments}
      activeSubjectId={profile.subjectId}
    >
      {children}
    </AppShell>
  );
}
