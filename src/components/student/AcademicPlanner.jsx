"use client";

import { useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn, relativeDay } from "@/lib/format";

const KIND_BADGE = {
  exam: { label: "Exam", tone: "crimson" },
  assignment: { label: "Assignment", tone: "ochre" },
  class: { label: "Class", tone: "sky" },
  task: { label: "Task", tone: "forest" },
};

export function AcademicPlanner({ initialOverview, subjectId }) {
  const [overview, setOverview] = useState(initialOverview);
  const [form, setForm] = useState({
    kind: "exam",
    title: "",
    dueAt: "",
    estimatedMinutes: 45,
    priority: 2,
    recurrence: "none",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reload = async () => {
    const next = await api(`/api/planner${subjectId ? `?subjectId=${subjectId}` : ""}`);
    setOverview(next);
  };

  const addEvent = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    setError("");
    try {
      const dueIso = form.dueAt ? new Date(`${form.dueAt}T18:00:00`).toISOString() : new Date(Date.now() + 86_400_000).toISOString();
      await api("/api/planner", {
        method: "POST",
        body: {
          subjectId,
          kind: form.kind,
          title: form.title,
          dueAt: dueIso,
          estimatedMinutes: Number(form.estimatedMinutes),
          priority: Number(form.priority),
          recurrence: form.recurrence,
        },
      });
      setForm((f) => ({ ...f, title: "" }));
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const updateEvent = async (id, patch) => {
    setBusy(true);
    setError("");
    try {
      await api("/api/planner", { method: "PATCH", body: { id, ...patch } });
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeEvent = async (id) => {
    setBusy(true);
    setError("");
    try {
      await api(`/api/planner?id=${id}`, { method: "DELETE" });
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const { workload, events = [] } = overview;

  return (
    <div className="space-y-6">
      {error && <Notice tone="crimson">{error}</Notice>}
      {workload?.overloadWarning ? (
        <Notice tone="ochre" title="Workload Warning — Capacity Check">
          {workload.overloadWarning.message}
        </Notice>
      ) : (
        <Notice tone="sage" title="Schedule aligns with daily capacity">
          Scheduled next-7-day workload is {workload?.scheduledMinutes7d ?? 0} min against your {workload?.weeklyCapacity ?? 315} min/week preference ({workload?.dailyBudget ?? 45} min/day).
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
              Academic calendar &amp; deadlines ({events.length})
            </h2>
            <a
              href={`/api/planner/ics${subjectId ? `?subjectId=${subjectId}` : ""}`}
              download="mentiq-academic-plan.ics"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
            >
              Export .ics calendar
            </a>
          </div>

          {events.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              No exams, deadlines, classes, or manual study tasks logged yet. Add one using the form.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {events.map((ev) => {
                const badge = KIND_BADGE[ev.kind] ?? KIND_BADGE.task;
                return (
                  <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                        {ev.recurrence && ev.recurrence !== "none" && <Badge>{ev.recurrence}</Badge>}
                        {ev.isOverdue && <Badge tone="crimson">Overdue</Badge>}
                        <p className={cn("font-medium text-[var(--text-primary)]", ev.status === "done" && "line-through opacity-60")}>
                          {ev.title}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {relativeDay(ev.dueAt)} ({new Date(ev.dueAt).toLocaleDateString()}) · {ev.estimatedMinutes} min
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ev.status !== "done" ? (
                        <>
                          <Button variant="secondary" disabled={busy} onClick={() => updateEvent(ev.id, { status: "done" })} className="py-1 text-xs">
                            ✓ Done
                          </Button>
                          <Button variant="ghost" disabled={busy} onClick={() => updateEvent(ev.id, { rescheduleDays: 2 })} className="py-1 text-xs">
                            +2d
                          </Button>
                        </>
                      ) : (
                        <Button variant="ghost" disabled={busy} onClick={() => updateEvent(ev.id, { status: "pending" })} className="py-1 text-xs">
                          Reopen
                        </Button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => removeEvent(ev.id)}
                        className="px-2 text-xs text-[var(--accent-crimson)] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <form onSubmit={addEvent} className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Add exam / deadline / class</h2>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Type
                <select
                  value={form.kind}
                  onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="exam">Examination date</option>
                  <option value="assignment">Assignment deadline</option>
                  <option value="class">Class / Lab</option>
                  <option value="task">Manual study task</option>
                </select>
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Recurrence
                <select
                  value={form.recurrence}
                  onChange={(e) => setForm((f) => ({ ...f, recurrence: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="none">One-time</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Title
              <input
                required
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Mid-Sem Data Structures Exam"
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Target date
                <input
                  type="date"
                  value={form.dueAt}
                  onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Est. minutes
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={form.estimatedMinutes}
                  onChange={(e) => setForm((f) => ({ ...f, estimatedMinutes: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
            {error && <p className="text-xs text-[var(--accent-crimson)]">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              Add to schedule
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
