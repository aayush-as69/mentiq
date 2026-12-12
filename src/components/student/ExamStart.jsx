"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { DIFFICULTY_LABELS, cn } from "@/lib/format";

export function ExamStart({ resume, examId, chapters = [], maxAvailableQuestions = 30 }) {
  const router = useRouter();
  const [mode, setMode] = useState("template"); // template | builder
  const [kind, setKind] = useState("unit"); // unit | sectional | custom
  const [title, setTitle] = useState("Unit Test");
  const [questionCount, setQuestionCount] = useState(Math.min(10, Math.max(3, maxAvailableQuestions)));
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [negativeMarking, setNegativeMarking] = useState(0);
  const [partialMarking, setPartialMarking] = useState(true);
  const [selectedUnits, setSelectedUnits] = useState(() => (chapters[0] ? [chapters[0].slug] : []));
  const [selectedDiffs, setSelectedDiffs] = useState([1, 2, 3]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggleUnit = (slug) => {
    setSelectedUnits((prev) => (prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]));
  };
  const toggleDiff = (d) => {
    setSelectedDiffs((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const startTemplate = async () => {
    setBusy(true);
    setError("");
    try {
      const body = examId ? { examId } : undefined;
      const { attemptId } = await api("/api/exam/start", { method: "POST", body });
      router.push(`/exam/${attemptId}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const startCustom = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { attemptId } = await api("/api/exam/start", {
        method: "POST",
        body: {
          custom: {
            title: title.trim() || "Custom Exam",
            kind,
            questionCount: Number(questionCount),
            durationMinutes: Number(durationMinutes),
            negativeMarking: Number(negativeMarking),
            partialMarking,
            chapterSlugs: selectedUnits.length ? selectedUnits : null,
            difficulties: selectedDiffs.length ? selectedDiffs : null,
          },
        },
      });
      router.push(`/exam/${attemptId}`);
    } catch (e2) {
      setError(e2.message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={startTemplate} disabled={busy} className="px-6 py-2.5 text-sm">
          {busy && mode === "template" ? "Preparing exam…" : resume ? "Resume active exam" : "Start standard mock exam"}
        </Button>
        {chapters.length > 0 && !resume && (
          <Button variant="secondary" type="button" onClick={() => setMode((m) => (m === "template" ? "builder" : "template"))}>
            {mode === "builder" ? "Hide custom builder" : "Build Unit / Custom exam"}
          </Button>
        )}
      </div>

      {mode === "builder" && !resume && (
        <form onSubmit={startCustom} className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
          <div className="flex flex-wrap gap-2">
            {[
              ["unit", "Unit Test"],
              ["sectional", "Sectional Test"],
              ["custom", "Custom Blueprint"],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setTitle(label);
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs font-medium",
                  kind === k
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
              Paper title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Questions
              <input
                type="number"
                min={3}
                max={60}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Duration (min)
              <input
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Units / chapters included (none = all units)</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {chapters.map((ch) => (
                  <button
                    key={ch.slug}
                    type="button"
                    aria-pressed={selectedUnits.includes(ch.slug)}
                    onClick={() => toggleUnit(ch.slug)}
                    className={cn(
                      "rounded border px-2 py-1 text-xs",
                      selectedUnits.includes(ch.slug)
                        ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-medium text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]",
                    )}
                  >
                    {ch.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Difficulty tiers</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4].map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={selectedDiffs.includes(d)}
                      onClick={() => toggleDiff(d)}
                      className={cn(
                        "rounded border px-2 py-1 text-xs",
                        selectedDiffs.includes(d)
                          ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-medium text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]",
                      )}
                    >
                      {DIFFICULTY_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--text-secondary)]">
                <label className="flex items-center gap-1.5">
                  Negative penalty:
                  <select
                    value={negativeMarking}
                    onChange={(e) => setNegativeMarking(e.target.value)}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs"
                  >
                    <option value={0}>None (0)</option>
                    <option value={0.25}>-0.25</option>
                    <option value={0.5}>-0.50</option>
                    <option value={1}>-1.0</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={partialMarking} onChange={(e) => setPartialMarking(e.target.checked)} />
                  Partial credit (multi-select / ordering)
                </label>
              </div>
            </div>
          </div>

          <Button type="submit" disabled={busy}>
            {busy ? "Validating blueprint…" : "Generate & start custom exam"}
          </Button>
        </form>
      )}

      {error && <Notice tone="crimson">{error}</Notice>}
    </div>
  );
}
