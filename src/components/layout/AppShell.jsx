import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { NavLinks } from "@/components/layout/NavLinks";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SubjectSwitcher } from "@/components/layout/SubjectSwitcher";
import { cn } from "@/lib/format";

// One person uses this copy of Mentiq, so instead of roles there are three areas to move between.
const AREAS = [
  { id: "learn", href: "/dashboard", label: "Learn" },
  { id: "class", href: "/teacher", label: "Class view" },
  { id: "content", href: "/admin", label: "Content" },
];

export function AppShell({ user, nav, notifications, area, home, subjects, activeSubjectId, children }) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5 sm:px-6">
          <Logo href={home} />
          <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1"><NavLinks items={nav} /></div>
          <div className="ml-auto flex items-center gap-2">
            {subjects && <SubjectSwitcher subjects={subjects} activeId={activeSubjectId} />}
            {notifications && <NotificationBell items={notifications} />}
            <nav aria-label="Areas" className="flex rounded-xl bg-slate-100 p-0.5 text-sm">
              {AREAS.map((a) => (
                <Link key={a.id} href={a.href} aria-current={a.id === area ? "page" : undefined} className={cn("rounded-lg px-2.5 py-1.5 font-medium transition", a.id === area ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900")}>
                  {a.label}
                </Link>
              ))}
            </nav>
            <span className="hidden text-sm font-medium text-slate-700 md:inline">{user.name}</span>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
