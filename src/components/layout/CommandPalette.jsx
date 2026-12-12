"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { STUDENT_NAV } from "@/components/layout/studentNav";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";

const QUICK_COMMANDS = [
  ...STUDENT_NAV.map((n) => ({ id: `nav-${n.href}`, kind: "Navigate", title: `Go to ${n.label}`, subtitle: n.href, href: n.href })),
  { id: "cmd-focus", kind: "Action", title: "Start Focus Mode timer", subtitle: "/focus", href: "/focus" },
  { id: "cmd-toolkit", kind: "Action", title: "Open DSA & Algorithm Visualisers", subtitle: "/toolkit", href: "/toolkit" },
  { id: "cmd-settings", kind: "Navigate", title: "Open Settings & Privacy", subtitle: "/settings", href: "/settings" },
  { id: "cmd-search", kind: "Navigate", title: "Open Full Search Page", subtitle: "/search", href: "/search" },
  { id: "cmd-new-note", kind: "Action", title: "Create a new note in Knowledge", subtitle: "/notes#add", href: "/notes#add" },
  { id: "cmd-diagnostic", kind: "Action", title: "Start or view diagnostic", subtitle: "/diagnostic", href: "/diagnostic" },
];

export function CommandPalette({ open, onClose, subjects = [], onToggleTheme }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef(null);
  const optionRefs = useRef([]);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api(`/api/search?q=${encodeURIComponent(q)}`);
        if (active) setResults(data.results ?? []);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 140);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const subjectCmds = subjects.map((s) => ({
      id: `switch-${s.subjectId}`,
      kind: "Subject",
      title: `Switch subject: ${s.name}`,
      subtitle: "Make active workspace",
      action: async () => {
        await api("/api/subjects/active", { method: "POST", body: { subjectId: s.subjectId } });
        router.refresh();
      },
    }));
    const themeCmd = {
      id: "cmd-theme",
      kind: "Action",
      title: "Toggle Light / Dark appearance",
      subtitle: "Switch editorial paper or dark theme",
      action: () => onToggleTheme?.(),
    };
    const filteredCmds = [...QUICK_COMMANDS, ...subjectCmds, themeCmd].filter(
      (c) => !q || c.title.toLowerCase().includes(q) || c.kind.toLowerCase().includes(q),
    );
    const activeResults = q.length >= 2 ? results : [];
    const searchItems = activeResults.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      subtitle: r.subtitle || r.snippet,
      href: r.href,
    }));
    return q.length >= 2 ? [...searchItems, ...filteredCmds.slice(0, 6)] : filteredCmds;
  }, [query, results, subjects, router, onToggleTheme]);

  const clampedSelected = items.length > 0 ? Math.max(0, Math.min(items.length - 1, selected)) : 0;

  useEffect(() => {
    if (!open) return;
    optionRefs.current[clampedSelected]?.scrollIntoView({ block: "nearest" });
  }, [clampedSelected, open]);

  const handleClose = () => {
    setQuery("");
    setResults([]);
    setSelected(0);
    onClose();
  };

  const execute = async (item) => {
    if (!item) return;
    handleClose();
    if (item.action) {
      await item.action();
    } else if (item.href) {
      router.push(item.href);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette and universal search"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center border-b border-[var(--border-subtle)] px-4">
          <span className="text-sm text-[var(--text-muted)]" aria-hidden>⌘K</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") handleClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelected((s) => Math.min(items.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelected((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter" && items[clampedSelected]) {
                e.preventDefault();
                execute(items[clampedSelected]);
              }
            }}
            placeholder="Search notes, concepts, questions, formulas or jump to any module…"
            className="w-full bg-transparent px-3 py-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {loading && <span className="text-xs text-[var(--text-muted)]">Searching…</span>}
        </div>
        <ul className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)] p-1.5" role="listbox">
          {items.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-[var(--text-muted)]">No matching resources or commands.</li>
          ) : (
            items.map((item, idx) => (
              <li key={item.id}>
                <button
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={idx === clampedSelected}
                  onMouseEnter={() => setSelected(idx)}
                  onClick={() => execute(item)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition",
                    idx === clampedSelected ? "bg-[var(--accent-sage-soft)] text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-[var(--text-primary)]">{item.title}</span>
                    {item.subtitle && <span className="block truncate text-xs text-[var(--text-muted)]">{item.subtitle}</span>}
                  </span>
                  <span className="shrink-0 rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium uppercase text-[var(--text-muted)]">
                    {item.kind}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span>↑↓ navigate · ↵ open · Esc close</span>
          {query.trim().length >= 2 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                router.push(`/search?q=${encodeURIComponent(query.trim())}`);
              }}
              className="font-medium text-[var(--accent-forest)] hover:underline"
            >
              View all results →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
