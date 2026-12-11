import { AppShell } from "@/components/layout/AppShell";
import { getLocalUser } from "@/lib/localUser";

const NAV = [{ href: "/teacher", label: "Class overview", exact: true }, { href: "/teacher/analytics", label: "Class analytics" }];

export default async function TeacherLayout({ children }) {
  const user = await getLocalUser();
  return <AppShell user={user} nav={NAV} area="class" home="/teacher">{children}</AppShell>;
}
