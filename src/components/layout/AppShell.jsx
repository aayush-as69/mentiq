import { AppSidebarShell } from "@/components/layout/AppSidebarShell";
import { STUDENT_NAV } from "@/components/layout/studentNav";
import { readSettings } from "@/lib/settings";
import { getStorageUsage } from "@/lib/storage";
import { formatBytes } from "@/lib/shelf";

export function AppShell({ user, nav = STUDENT_NAV, notifications = [], home = "/dashboard", subjects = [], activeSubjectId = null, children }) {
  let settings = { offlineMode: false, theme: "light" };
  let storageLabel = "Local";
  try {
    settings = readSettings();
    const usage = getStorageUsage();
    storageLabel = formatBytes(usage.totalBytes) || "Local";
  } catch {
    // fallback during static prerender
  }

  return (
    <AppSidebarShell
      user={user}
      nav={nav}
      notifications={notifications}
      home={home}
      subjects={subjects}
      activeSubjectId={activeSubjectId}
      storageLabel={storageLabel}
      offlineMode={Boolean(settings.offlineMode)}
      initialTheme={settings.theme === "dark" ? "dark" : "light"}
    >
      {children}
    </AppSidebarShell>
  );
}
