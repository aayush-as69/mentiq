"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Logo } from "@/components/layout/Logo";
import { NavLinks } from "@/components/layout/NavLinks";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SubjectSwitcher } from "@/components/layout/SubjectSwitcher";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { QuickCaptureModal } from "@/components/layout/QuickCaptureModal";
import { STUDENT_NAV } from "@/components/layout/studentNav";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";

export function AppSidebarShell({
  user,
  nav = STUDENT_NAV,
  notifications = [],
  home = "/dashboard",
  subjects = [],
  activeSubjectId = null,
  storageLabel = "Local",
  offlineMode = false,
  initialTheme = "light",
  children,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [theme, setTheme] = useState(initialTheme);

  const collapsed = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      window.addEventListener("mentiq-sidebar-change", onStoreChange);
      return () => {
        window.removeEventListener("storage", onStoreChange);
        window.removeEventListener("mentiq-sidebar-change", onStoreChange);
      };
    },
    () => {
      try {
        return window.localStorage.getItem("mentiq.sidebar.collapsed") === "true";
      } catch {
        return false;
      }
    },
    () => false,
  );

  const toggleCollapsed = useCallback(() => {
    try {
      const next = window.localStorage.getItem("mentiq.sidebar.collapsed") !== "true";
      window.localStorage.setItem("mentiq.sidebar.collapsed", String(next));
      window.dispatchEvent(new Event("mentiq-sidebar-change"));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mobileOpen]);

  const toggleTheme = useCallback(async () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      await api("/api/settings", { method: "PATCH", body: { theme: next } });
      router.refresh();
    } catch {
      // keep client state responsive even if request aborted
    }
  }, [theme, router]);

  const groups = [
    { id: "workspace", label: "Workspace" },
    { id: "learning", label: "Learning" },
    { id: "exam", label: "Exam & Plan" },
    { id: "tools", label: "Tools" },
  ];

  const sidebarContent = (onNav) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-3.5">
        <Logo href={home} compact={collapsed} />
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden rounded-md p-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:inline-flex"
        >
          {collapsed ? "»" : "«"}
        </button>
        {onNav && (
          <button
            type="button"
            onClick={onNav}
            aria-label="Close navigation menu"
            className="rounded-md px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:hidden"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {groups.map((g) => {
          const items = nav.filter((item) => item.group === g.id);
          if (!items.length) return null;
          return (
            <div key={g.id}>
              {!collapsed && (
                <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  {g.label}
                </p>
              )}
              <NavLinks items={items} compact={collapsed} onNavigate={onNav} />
            </div>
          );
        })}
      </div>

      <div className="space-y-2 border-t border-[var(--border-subtle)] p-2.5">
        <Link
          href="/settings"
          onClick={onNav}
          title={collapsed ? "Settings" : undefined}
          aria-label={collapsed ? "Settings" : undefined}
          aria-current={pathname.startsWith("/settings") ? "page" : undefined}
          className={cn(
            "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm font-medium transition",
            pathname.startsWith("/settings")
              ? "bg-[var(--accent-sage-soft)] text-[var(--accent-forest)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]",
          )}
        >
          <span>{collapsed ? "⚙" : "Settings"}</span>
          {!collapsed && (
            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
              {offlineMode ? "Offline" : "Local"}
            </span>
          )}
        </Link>
        {!collapsed && (
          <div className="flex items-center justify-between px-2.5 text-[11px] text-[var(--text-muted)]">
            <span className="truncate">{user?.name} · {storageLabel}</span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-medium hover:bg-[var(--bg-subtle)]"
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-paper)] text-[var(--text-primary)]">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 lg:block print:hidden",
          collapsed ? "w-16" : "w-60",
        )}
      >
        {sidebarContent()}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/40 lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="h-full w-64 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {sidebarContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-paper)]/90 backdrop-blur print:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm lg:hidden"
            >
              Menu
            </button>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-xs text-[var(--text-muted)] transition hover:border-[var(--border-strong)] sm:max-w-sm"
            >
              <span className="truncate">Search syllabus, notes, documents, mistakes…</span>
              <kbd className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                Ctrl K
              </kbd>
            </button>

            <div className="ml-auto flex items-center gap-2">
              <SubjectSwitcher subjects={subjects} activeId={activeSubjectId} />
              <button
                type="button"
                onClick={() => setCaptureOpen(true)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                + Note
              </button>
              <Link
                href="/focus"
                className="hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] sm:inline-flex"
              >
                Focus
              </Link>
              {notifications && <NotificationBell items={notifications} />}
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        subjects={subjects}
        onToggleTheme={toggleTheme}
      />
      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        activeSubjectId={activeSubjectId}
      />
    </div>
  );
}
