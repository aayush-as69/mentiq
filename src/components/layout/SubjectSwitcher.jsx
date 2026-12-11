"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

/** Switches the open subject. Practice, the plan, the exam and progress all follow it. */
export function SubjectSwitcher({ subjects, activeId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!subjects?.length) return null;
  if (subjects.length === 1) return <span className="hidden max-w-48 truncate rounded-lg bg-slate-100 px-2.5 py-1.5 text-sm font-medium text-slate-700 lg:inline">{subjects[0].name}</span>;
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
      <span className="sr-only">Open subject</span>
      <select value={activeId ?? ""} onChange={change} disabled={busy} className="max-w-52 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200">
        {subjects.map((s) => <option key={s.subjectId} value={s.subjectId}>{s.name}</option>)}
      </select>
    </label>
  );
}
