"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

/** Switches the active subject workspace. */
export function SubjectSwitcher({ subjects, activeId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!subjects?.length) return null;
  if (subjects.length === 1) {
    return (
      <span className="hidden max-w-48 truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] sm:inline">
        {subjects[0].name}
      </span>
    );
  }
  const change = async (event) => {
    setBusy(true);
    try {
      await api("/api/subjects/active", { method: "POST", body: { subjectId: Number(event.target.value) } });
      router.refresh();
    } catch (error) {
      window.alert(error.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <span className="sr-only">Active subject</span>
      <select
        value={activeId ?? ""}
        onChange={change}
        disabled={busy}
        className="max-w-44 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
      >
        {subjects.map((s) => (
          <option key={s.subjectId} value={s.subjectId}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
