"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { MasteryBar, StatusPill } from "@/components/ui/Mastery";
import { api } from "@/lib/client";
import { ERROR_TYPES, TREND, cn, pct, relativeDay } from "@/lib/format";

export function ResultPanel({ result, question, answer, reasoning, onNext }) {
  const [aiNote, setAiNote] = useState(null);
  const [rubricAck, setRubricAck] = useState("");
  const verdict = result.isCorrect ? (result.flawedReasoning ? "ochre" : "sage") : "crimson";
  const error = ERROR_TYPES[result.errorType] ?? ERROR_TYPES.none;
  const delta = Math.round(result.mastery.delta * 100);

  useEffect(() => {
    if (!result.aiAvailable || result.isCorrect) return undefined;
    let active = true;
    api("/api/practice/feedback", {
      method: "POST",
      body: {
        questionId: question.id,
        answer,
        reasoning,
        errorType: result.errorType,
        misconceptionCode: result.misconception?.code ?? null,
        mastery: result.mastery.before,
      },
    })
      .then((r) => {
        if (active) setAiNote(r.text);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [result, question.id, answer, reasoning]);

  const cardTone = {
    sage: "border-[var(--accent-sage)] bg-[var(--accent-sage-soft)]",
    ochre: "border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)]",
    crimson: "border-[var(--accent-crimson)] bg-[var(--accent-crimson-soft)]",
  }[verdict];

  return (
    <div className="space-y-4" aria-live="polite">
      <Card className={cn("border", cardTone)}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={verdict}>
            {result.isCorrect ? (result.flawedReasoning ? "Correct answer · reasoning flag" : "✓ Correct") : "✕ Incorrect"}
          </Badge>
          {result.errorType !== "none" && <Badge tone={error.tone}>{error.label}</Badge>}
          {result.hintsUsed > 0 && (
            <Badge>
              {result.hintsUsed} hint{result.hintsUsed > 1 ? "s" : ""} used
            </Badge>
          )}
        </div>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-[var(--text-primary)]">{result.explanation.headline}</h2>
        {!result.isCorrect && (
          <p className="mt-2 text-sm text-[var(--text-primary)]">
            <span className="font-semibold">Reference answer:</span> {result.correctAnswer}
          </p>
        )}
        {result.errorType !== "none" && (
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {error.hint}
            {result.signals?.[0] ? ` · ${result.signals[0]}` : ""}
          </p>
        )}
      </Card>

      {result.selfAssessable && result.rubric && (
        <Card className="border-[var(--accent-ochre)] bg-[var(--bg-surface)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-ochre)]">
            Structured Rubric Self-Check (no unreliable keyword-only auto-pass)
          </p>
          {Array.isArray(result.rubric.criteria) && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--text-primary)]">
              {result.rubric.criteria.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {["Needs review", "Partially covered", "Fully met criteria"].map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={rubricAck === label}
                onClick={() => setRubricAck(label)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs font-medium",
                  rubricAck === label
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </Card>
      )}

      {result.misconception && (
        <Card className="border-[var(--accent-crimson)] bg-[var(--bg-surface)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-crimson)]">Misconception detected</p>
          <p className="mt-1 font-serif text-xl font-semibold text-[var(--text-primary)]">{result.misconception.name}</p>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-[var(--text-muted)]">Signal confidence</dt>
              <dd className="font-semibold text-[var(--text-primary)]">{pct(result.misconception.confidence)}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Concept</dt>
              <dd className="font-semibold text-[var(--text-primary)]">{result.misconception.concept}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Severity</dt>
              <dd className="font-semibold text-[var(--text-primary)]">{["", "Low", "Medium", "High"][result.misconception.severity]}</dd>
            </div>
          </dl>
          {result.explanation.intervention && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Intervention path</p>
              <ol className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                {result.explanation.intervention.steps.map((step, i) => (
                  <li key={step} className="flex items-center gap-2">
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-primary)]">
                      {step}
                    </span>
                    {i < result.explanation.intervention.steps.length - 1 && (
                      <span aria-hidden className="text-[var(--text-muted)]">→</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Card>
      )}

      <Card>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">Learner model updated</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-[var(--text-primary)]">{result.concept.name}</p>
          <StatusPill status={result.mastery.status} />
        </div>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
          {pct(result.mastery.before)} <span aria-hidden className="text-[var(--text-muted)]">→</span> {pct(result.mastery.after)}
          <span className={cn("ml-2 text-sm", delta >= 0 ? "text-[var(--accent-forest)]" : "text-[var(--accent-crimson)]")}>
            {delta >= 0 ? "+" : ""}
            {delta} pts
          </span>
        </p>
        <MasteryBar value={result.mastery.after} attempts={result.mastery.attempts} className="mt-2" label="Updated mastery" />
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[var(--text-muted)]">Confidence</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{pct(result.mastery.confidence)}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Trend</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{TREND[result.mastery.trend]?.label ?? "Steady"}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Next review</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{relativeDay(result.review.dueAt)}</dd>
          </div>
        </dl>
        <p className="mt-3 rounded-lg bg-[var(--bg-subtle)] p-3 text-sm text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">Why review then:</span> {result.review.reason}
        </p>
        {!result.isCorrect && (
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Automatically saved to your{" "}
            <Link href="/mistakes" className="font-semibold text-[var(--accent-forest)] underline">
              Mistake Notebook
            </Link>{" "}
            for reassessment later.
          </p>
        )}
      </Card>

      <Card>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Worked solution</p>
        <div className="mt-3 space-y-4">
          {result.explanation.sections.map((s) => (
            <div key={s.key}>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{s.title}</h3>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">{s.body}</p>
            </div>
          ))}
          {aiNote && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">
                Optional AI-generated explanation · grounded in pack
              </h3>
              <p className="mt-1 whitespace-pre-line text-sm text-[var(--text-primary)]">{aiNote}</p>
            </div>
          )}
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={onNext} className="px-6">
          Next question →
        </Button>
      </div>
    </div>
  );
}
