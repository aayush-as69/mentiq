"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { QuestionCard } from "@/components/student/QuestionCard";
import { ResultPanel } from "@/components/student/ResultPanel";
import { Badge, Button, Card, ErrorState, Notice, Skeleton } from "@/components/ui/primitives";
import { MasteryBar } from "@/components/ui/Mastery";
import { api } from "@/lib/client";
import { DIFFICULTY_LABELS, cn, pct } from "@/lib/format";

const EMPTY_DRAFT = { answer: "", reasoning: "", confidence: 0.6 };

const PRACTICE_MODES = [
  { id: "adaptive", label: "Adaptive", hint: "Balanced by mastery & retention" },
  { id: "weak", label: "Weak areas", hint: "Prioritises fragile concepts" },
  { id: "mistake", label: "Mistake recovery", hint: "Revisits unresolved errors" },
  { id: "exam_style", label: "Exam-style", hint: "Medium to advanced weights" },
  { id: "challenge", label: "Challenge", hint: "Stretch difficulty" },
  { id: "quick", label: "Quick 5", hint: "Short 5-question sprint" },
];

export function PracticeSession({ concept, fix, challenge, questionId, initialMode = "adaptive", chapters = [] }) {
  const [mode, setMode] = useState(challenge ? "challenge" : initialMode);
  const [unitFilter, setUnitFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [phase, setPhase] = useState("loading");
  const [current, setCurrent] = useState(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [hints, setHints] = useState([]);
  const [hintBusy, setHintBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [trail, setTrail] = useState([]);
  const sessionId = useRef(null);
  const startedAt = useRef(0);
  const firstQuestionRequest = useRef(Boolean(questionId));

  const fetchNext = useCallback(
    async ({ nextMode = mode, nextUnit = unitFilter, nextDiff = difficultyFilter, resetSession = false } = {}) => {
      setPhase("loading");
      setError("");
      try {
        const qs = new URLSearchParams();
        if (concept) qs.set("concept", concept);
        if (fix) qs.set("fix", fix);
        if (nextMode === "challenge") qs.set("challenge", "1");
        qs.set("mode", nextMode);
        if (nextUnit) qs.set("unit", nextUnit);
        if (nextDiff) qs.set("difficulty", nextDiff);
        if (firstQuestionRequest.current && questionId) {
          qs.set("questionId", String(questionId));
          firstQuestionRequest.current = false;
        }
        if (sessionId.current && !resetSession) qs.set("sessionId", String(sessionId.current));

        const data = await api(`/api/practice/next?${qs}`);
        sessionId.current = data.sessionId;
        setCurrent(data);
        setDraft(EMPTY_DRAFT);
        setHints([]);
        setResult(null);
        startedAt.current = Date.now();
        setPhase("question");
      } catch (e) {
        setError(e.message);
        setPhase("error");
      }
    },
    [concept, fix, mode, unitFilter, difficultyFilter, questionId],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      fetchNext();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchNext]);

  const requestHint = async () => {
    setHintBusy(true);
    try {
      const hint = await api("/api/practice/hint", {
        method: "POST",
        body: { questionId: current.question.id, level: hints.length + 1 },
      });
      setHints((h) => [...h, hint]);
    } catch (e) {
      setError(e.message);
    } finally {
      setHintBusy(false);
    }
  };

  const submit = async () => {
    setPhase("submitting");
    setError("");
    try {
      const data = await api("/api/practice/answer", {
        method: "POST",
        body: {
          sessionId: sessionId.current,
          questionId: current.question.id,
          answer: draft.answer,
          reasoning: draft.reasoning,
          confidence: draft.confidence,
          timeSeconds: (Date.now() - startedAt.current) / 1000,
          hintsUsed: hints.length,
        },
      });
      setResult(data);
      setTrail((t) => [
        ...t,
        { name: data.concept.name, before: data.mastery.before, after: data.mastery.after, correct: data.isCorrect },
      ]);
      setPhase("result");
    } catch (e) {
      setError(e.message);
      setPhase("question");
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    sessionId.current = null;
    fetchNext({ nextMode: newMode, resetSession: true });
  };

  if (phase === "error") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {PRACTICE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => switchMode(m.id)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium",
                mode === m.id
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <ErrorState title="No matching question ready" body={error} onRetry={() => fetchNext()} />
      </div>
    );
  }

  if (phase === "loading" || !current) {
    return (
      <div role="status" aria-label="Selecting next question" className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-96 lg:col-span-2" />
        <Skeleton className="h-64" />
        <span className="sr-only">Selecting the best next question from your learner model…</span>
      </div>
    );
  }

  const { question, reason } = current;
  const answered = trail.length;
  const correct = trail.filter((t) => t.correct).length;
  const submitting = phase === "submitting";
  const lastHint = hints.at(-1);
  const quickComplete = mode === "quick" && phase === "result" && answered >= 5;

  return (
    <div className="space-y-5">
      {/* Mode & Custom Scope Controls */}
      {!concept && !fix && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Practice mode">
            {PRACTICE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mode === m.id}
                onClick={() => switchMode(m.id)}
                title={m.hint}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                  mode === m.id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chapters.length > 0 && (
              <select
                value={unitFilter}
                aria-label="Filter by unit"
                onChange={(e) => {
                  const val = e.target.value;
                  setUnitFilter(val);
                  fetchNext({ nextUnit: val });
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
              >
                <option value="">All units</option>
                {chapters.map((ch) => (
                  <option key={ch.slug} value={ch.slug}>
                    {ch.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={difficultyFilter}
              aria-label="Filter by difficulty"
              onChange={(e) => {
                const val = e.target.value;
                setDifficultyFilter(val);
                fetchNext({ nextDiff: val });
              }}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
            >
              <option value="">Adaptive difficulty</option>
              {[1, 2, 3, 4].map((d) => (
                <option key={d} value={String(d)}>
                  {DIFFICULTY_LABELS[d]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {quickComplete && (
        <Notice tone="sage" title="Quick 5 complete">
          You completed {answered} questions ({correct} / {answered} correct). Continue with another set or review your Mistakes.
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {phase !== "result" ? (
            <Card className="p-6 sm:p-7">
              <QuestionCard
                key={question.id}
                question={question}
                answer={draft.answer}
                onAnswer={(answer) => setDraft((d) => ({ ...d, answer }))}
                reasoning={draft.reasoning}
                onReasoning={(reasoning) => setDraft((d) => ({ ...d, reasoning }))}
                confidence={draft.confidence}
                onConfidence={(confidence) => setDraft((d) => ({ ...d, confidence }))}
                disabled={submitting}
              />

              {hints.length > 0 && (
                <div className="mt-5 space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  {hints.map((h) => (
                    <Notice
                      key={h.level}
                      tone={h.solution ? "ochre" : "info"}
                      title={h.solution ? "Full worked solution (no mastery credit earned)" : `Hint ${h.level}`}
                    >
                      {h.text}
                    </Notice>
                  ))}
                </div>
              )}

              {error && <p className="mt-4 text-sm text-[var(--accent-crimson)]" role="alert">{error}</p>}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <Button variant="ghost" onClick={requestHint} disabled={submitting || hintBusy || lastHint?.solution}>
                  {hintBusy
                    ? "Loading hint…"
                    : hints.length === 0
                      ? "Need a hint?"
                      : lastHint.remaining > 0
                        ? `Another hint (${lastHint.remaining} left)`
                        : "Show worked solution"}
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={() => fetchNext()} disabled={submitting}>
                    Skip question
                  </Button>
                  <Button onClick={submit} disabled={submitting || !String(draft.answer ?? "").trim()}>
                    {submitting ? "Checking…" : "Check answer"}
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <ResultPanel
              result={result}
              question={question}
              answer={draft.answer}
              reasoning={draft.reasoning}
              onNext={() => {
                if (quickComplete) setTrail([]);
                fetchNext();
              }}
            />
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">Why this question</p>
              <Badge>{reason.kind?.replace(/_/g, " ")}</Badge>
            </div>
            <p className="mt-2 font-medium text-[var(--text-primary)]">{reason.headline}</p>
            <ul className="mt-2 space-y-1 text-sm text-[var(--text-secondary)]">
              {reason.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="text-[var(--accent-sage)]" aria-hidden>•</span>
                  <span>{p}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
              <div className="mb-1 flex justify-between text-xs text-[var(--text-muted)]">
                <span>{current.concept.name}</span>
                <span>{DIFFICULTY_LABELS[current.difficulty]}</span>
              </div>
              <MasteryBar value={current.concept.mastery} attempts={current.concept.attempts} label="Concept mastery" />
              <div className="mt-2.5 flex flex-wrap gap-3 text-xs">
                <Link href={`/topics/${current.concept.slug}`} className="font-semibold text-[var(--accent-forest)] hover:underline">
                  Topic notes →
                </Link>
                <Link href="/mistakes" className="text-[var(--text-muted)] hover:underline">
                  Mistake notebook
                </Link>
              </div>
            </div>
          </Card>

          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">This session</p>
            <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {answered} {mode === "quick" ? "/ 5" : ""} <span className="text-base font-normal text-[var(--text-muted)]">questions</span>
            </p>
            {answered > 0 && <p className="text-sm text-[var(--text-secondary)]">{correct} correct ({pct(correct / answered)})</p>}
            {trail.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
                {trail.slice(-5).map((item, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[var(--text-secondary)]">
                      <span className={item.correct ? "text-[var(--accent-sage)]" : "text-[var(--accent-crimson)]"}>
                        {item.correct ? "✓" : "✕"}
                      </span>{" "}
                      {item.name}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-[var(--text-primary)]">
                      {pct(item.before)} → {pct(item.after)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
