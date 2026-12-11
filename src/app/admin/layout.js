import { AppShell } from "@/components/layout/AppShell";
import { getLocalUser } from "@/lib/localUser";

const NAV = [{ href: "/admin", label: "Overview", exact: true }, { href: "/admin/syllabus", label: "Syllabus" }, { href: "/admin/questions", label: "Question bank" }];

export default async function AdminLayout({ children }) {
  const user = await getLocalUser();
  return <AppShell user={user} nav={NAV} area="content" home="/admin">{children}</AppShell>;
}
