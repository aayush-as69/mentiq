"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn, relativeDay } from "@/lib/format";

const PRESETS = [15, 25, 45, 60];

const fmtClock = (secs) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export function FocusTimer({ initialWorkspace }) {
  const [ws, setWs] = useState(initialWorkspace);
  const [plannedMinutes, setPlannedMinutes] = useState(initialWorkspace.active?.plannedMinutes ?? 25);
  const [goal, setGoal] = useState(initialWorkspace.active?.goal ?? "");
  const [conceptSlug, setConceptSlug] = useState("");
  const [notes, setNotes] = useState(initialWorkspace.active?.notes ?? "");
  const [elapsedSeconds, setElapsedSeconds] = useState(initialWorkspace.active?.actualSeconds ?? 0);
  const [running, setRunning] = useState(initialWorkspace.active?.status === "active");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const activeId = ws.active?.id ?? null;
  const notesRef = useRef(notes);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    if (!running || !activeId) return undefined;
    const t = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [running, activeId]);

  const reload = async () => {
    const next = await api("/api/focus");
    setWs(next);
  };

  const startNew = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api("/api/focus", {
        method: "POST",
        body: { goal: goal.trim() || "Focused study block", conceptSlug: conceptSlug || null, plannedMinutes },
      });
      setElapsedSeconds(0);
      setNotes("");
      setRunning(true);
      setWs((w) => ({ ...w, active: created }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const togglePause = async () => {
    if (!activeId) return;
    const nextStatus = running ? "paused" : "active";
    setRunning(!running);
    setError("");
    try {
      await api("/api/focus", {
        method: "PATCH",
        body: { id: activeId, status: nextStatus, actualSeconds: elapsedSeconds, notes: notesRef.current },
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const completeSession = async () => {
    if (!activeId) return;
    setBusy(true);
    setRunning(false);
    setError("");
    try {
      await api("/api/focus", {
        method: "PATCH",
        body: { id: activeId, status: "completed", actualSeconds: elapsedSeconds, notes: notesRef.current },
      });
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {}
  };

  const targetSeconds = (ws.active?.plannedMinutes ?? plannedMinutes) * 60;
  const remaining = Math.max(0, targetSeconds - elapsedSeconds);

  useEffect(() => {
    if (!running || !activeId) return undefined;
    const prev = document.title;
    document.title = `${fmtClock(remaining)} · Focus — mentiq`;
    return () => {
      document.title = prev;
    };
  }, [running, activeId, remaining]);

  return (
    <div className="space-y-6">
      {error && <Notice tone="crimson">{error}</Notice>}
      <Notice tone="info" title="Focus time vs. understanding">
        Focus sessions track quiet uninterrupted work and attach session notes locally. Spending minutes here never artificially raises mastery without tested evidence.
      </Notice>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={running ? "sage" : "neutral"}>{activeId ? (running ? "Active focus block" : "Paused") : "Ready"}</Badge>
            <Button type="button" variant="ghost" onClick={toggleFullscreen} className="text-xs">
              Toggle fullscreen
            </Button>
          </div>

          {activeId ? (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Session goal</p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-[var(--text-primary)]">{ws.active?.goal}</p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-6 text-center">
                <p className="font-mono text-5xl font-semibold tabular-nums text-[var(--text-primary)]" role="timer">
                  {fmtClock(remaining)}
                </p>
                <p className="mt-2 text-xs text-[var(--text-muted)]">Elapsed: {fmtClock(elapsedSeconds)}</p>
              </div>

              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Scratch session notes (saved on pause/finish)
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Jot down tricky steps, open questions, or next things to test…"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-sm text-[var(--text-primary)]"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={togglePause} disabled={busy}>
                  {running ? "Pause timer" : "Resume timer"}
                </Button>
                <Button type="button" onClick={completeSession} disabled={busy}>
                  Complete &amp; save session
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={startNew} className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Duration preset (minutes)</p>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPlannedMinutes(m)}
                      className={cn(
                        "rounded-lg border px-3 py-1.5 text-sm font-medium",
                        plannedMinutes === m
                          ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-primary)]",
                      )}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Session goal
                <input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g. Derive mirror formula & work 5 problems"
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>

              {ws.concepts?.length > 0 && (
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Optional topic tag
                  <select
                    value={conceptSlug}
                    onChange={(e) => setConceptSlug(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="">General study</option>
                    {ws.concepts.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <Button type="submit" disabled={busy}>
                Start focus block
              </Button>
            </form>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
            Subject session log ({ws.totalMinutes} min total)
          </h2>
          {ws.history.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No completed focus blocks recorded yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] text-xs">
              {ws.history.slice(0, 10).map((s) => (
                <li key={s.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2 font-medium text-[var(--text-primary)]">
                    <span className="truncate">{s.goal}</span>
                    <span className="shrink-0 tabular-nums">{Math.max(1, Math.round((s.actualSeconds || 0) / 60))}m</span>
                  </div>
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    {relativeDay(s.startedAt)} · {s.status}
                    {s.conceptName ? ` · ${s.conceptName}` : ""}
                  </p>
                  {s.notes && <p className="mt-1 line-clamp-2 text-[var(--text-secondary)]">{s.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
