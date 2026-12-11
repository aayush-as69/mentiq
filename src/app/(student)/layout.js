import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getLocalUser } from "@/lib/localUser";
import { getNotifications } from "@/services/notifications";
import { getStudentProfile } from "@/services/students";

const NAV = [
  { href: "/dashboard", label: "Dashboard" }, { href: "/practice", label: "Practice" }, { href: "/learner-model", label: "Learner model" },
  { href: "/concepts", label: "Concepts" }, { href: "/plan", label: "Plan" }, { href: "/reviews", label: "Reviews" },
  { href: "/tutor", label: "Tutor" }, { href: "/exam", label: "Exam" }, { href: "/progress", label: "Progress" },
];

export default async function StudentLayout({ children }) {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (!profile?.onboardedAt) redirect("/onboarding");
  const notifications = await getNotifications(user.id);
  return <AppShell user={user} nav={NAV} notifications={notifications} area="learn" home="/dashboard">{children}</AppShell>;
}
