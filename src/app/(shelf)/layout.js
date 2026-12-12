import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { STUDENT_NAV } from "@/components/layout/studentNav";
import { getLocalUser } from "@/lib/localUser";
import { getNotifications } from "@/services/notifications";
import { getStudentProfile } from "@/services/students";

// The Library, Knowledge notes and topic pages work across every subject, so they don't need one open.
export default async function ShelfLayout({ children }) {
  const user = await getLocalUser();
  const [profile, notifications] = await Promise.all([getStudentProfile(user.id), getNotifications(user.id)]);
  if (!profile?.onboardedAt) redirect("/onboarding");
  return (
    <AppShell
      user={user}
      nav={STUDENT_NAV}
      area="learn"
      home={profile.subjectId ? "/dashboard" : "/library"}
      subjects={profile.enrolments}
      activeSubjectId={profile.subjectId}
      notifications={notifications}
    >
      {children}
    </AppShell>
  );
}
