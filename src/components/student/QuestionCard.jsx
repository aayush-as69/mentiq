"use client";

import { useMemo } from "react";
import { Badge } from "@/components/ui/primitives";
import { DIFFICULTY_LABELS, TYPE_LABELS, cn } from "@/lib/format";

export const CONFIDENCE_LEVELS = [
  { value: 0.25, label: "Guessing" },
  { value: 0.6, label: "Fairly sure" },
  { value: 0.9, label: "Certain" },
];

const DIFF_TONE = { 1: "sage", 2: "sky", 3: "ochre", 4: "crimson" };

function parseSelectedList(raw) {
  return String(raw ?? "")
    .split(/[,;|]/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
}

function parseJsonArray(raw, fallback = []) {
  try {
    const p = JSON.parse(String(raw ?? ""));
    return Array.isArray(p) ? p : fallback;
  } catch {
    return fallback;
  }
}

function parseJsonMap(raw) {
  try {
    const p = JSON.parse(String(raw ?? ""));
    return p && typeof p === "object" && !Array.isArray(p) ? p : {};
  } catch {
    return {};
  }
}

/** Shared answer surface for diagnostic, adaptive practice, and mock examinations. */
export function QuestionCard({
  question,
  answer,
  onAnswer,
  reasoning,
  onReasoning,
  confidence,
  onConfidence,
  disabled = false,
  showMeta = true,
  showReasoning = true,
  showConfidence = true,
}) {
  const idPrefix = `q${question.id}`;
  const selectedMulti = useMemo(() => new Set(parseSelectedList(answer)), [answer]);
  const orderedList = useMemo(
    () => (question.answerKind === "ordering" ? parseJsonArray(answer, question.orderingItems ?? []) : []),
    [answer, question.answerKind, question.orderingItems],
  );
  const matchingMap = useMemo(
    () => (question.answerKind === "matching" ? parseJsonMap(answer) : {}),
    [answer, question.answerKind],
  );

  const toggleMulti = (id) => {
    const next = new Set(selectedMulti);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onAnswer([...next].sort().join(","));
  };

  const moveOrderItem = (idx, dir) => {
    const next = [...orderedList];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onAnswer(JSON.stringify(next));
  };

  const setMatch = (leftKey, rightVal) => {
    const next = { ...matchingMap, [leftKey]: rightVal };
    onAnswer(JSON.stringify(next));
  };

  return (
    <div>
      {showMeta && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="forest">{question.conceptName}</Badge>
          <Badge tone={DIFF_TONE[question.difficulty] ?? "neutral"}>{DIFFICULTY_LABELS[question.difficulty]}</Badge>
          <Badge>{TYPE_LABELS[question.type] ?? question.type}</Badge>
          {question.hasRubric && <Badge tone="ochre">Rubric self-check</Badge>}
          <span className="text-xs text-[var(--text-muted)]">
            ~{Math.max(1, Math.round((question.estimatedSeconds ?? 60) / 60))} min
          </span>
        </div>
      )}

      <p className="whitespace-pre-line font-sans text-lg font-medium leading-relaxed text-[var(--text-primary)]">
        {question.prompt}
      </p>

      <div className="mt-5">
        {question.answerKind === "choice" && (
          <div role="radiogroup" aria-label="Answer options" className="grid gap-2.5">
            {(question.options ?? []).map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={answer === option.id}
                disabled={disabled}
                onClick={() => onAnswer(option.id)}
                className={cn(
                  "flex items-start gap-3 rounded-lg border px-4 py-3 text-left transition disabled:cursor-not-allowed",
                  answer === option.id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] ring-1 ring-[var(--accent-forest)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    answer === option.id
                      ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
                  )}
                >
                  {option.id}
                </span>
                <span className="text-sm text-[var(--text-primary)]">{option.text}</span>
              </button>
            ))}
          </div>
        )}

        {question.answerKind === "multiple_select" && (
          <div role="group" aria-label="Select all correct options" className="grid gap-2.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">Select every option that applies:</p>
            {(question.options ?? []).map((option) => {
              const checked = selectedMulti.has(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={disabled}
                  onClick={() => toggleMulti(option.id)}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border px-4 py-3 text-left transition disabled:cursor-not-allowed",
                    checked
                      ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] ring-1 ring-[var(--accent-forest)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold",
                      checked
                        ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-paper)] text-transparent",
                    )}
                    aria-hidden
                  >
                    ✓
                  </span>
                  <span className="text-sm text-[var(--text-primary)]">
                    <strong className="mr-1.5">{option.id}.</strong>
                    {option.text}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {question.answerKind === "true_false" && (
          <div role="radiogroup" aria-label="True or False" className="flex gap-3">
            {[
              { id: "true", label: "True" },
              { id: "false", label: "False" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={answer === opt.id}
                disabled={disabled}
                onClick={() => onAnswer(opt.id)}
                className={cn(
                  "flex-1 rounded-lg border px-4 py-3 text-center text-sm font-semibold transition",
                  answer === opt.id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {question.answerKind === "ordering" && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">Arrange the sequence from first to last:</p>
            <ol className="space-y-2">
              {orderedList.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    <span className="mr-2 font-mono text-xs text-[var(--text-muted)]">{idx + 1}.</span>
                    {item}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => moveOrderItem(idx, -1)}
                      aria-label={`Move ${item} up`}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === orderedList.length - 1}
                      onClick={() => moveOrderItem(idx, 1)}
                      aria-label={`Move ${item} down`}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs disabled:opacity-40"
                    >
                      ↓
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

        {question.answerKind === "matching" && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">Pair each left item with its matching right option:</p>
            {(question.matchingLeft ?? []).map((leftKey) => (
              <div key={leftKey} className="grid items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 sm:grid-cols-2">
                <span className="text-sm font-medium text-[var(--text-primary)]">{leftKey}</span>
                <select
                  disabled={disabled}
                  value={matchingMap[leftKey] || ""}
                  onChange={(e) => setMatch(leftKey, e.target.value)}
                  aria-label={`Match for ${leftKey}`}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Choose match…</option>
                  {(question.matchingRight ?? []).map((rOpt) => (
                    <option key={rOpt} value={rOpt}>
                      {rOpt}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {question.answerKind === "number" && (
          <label className="block text-sm font-medium text-[var(--text-secondary)]">
            Your answer{question.unit ? ` (in ${question.unit})` : ""}
            <input
              value={answer}
              disabled={disabled}
              onChange={(e) => onAnswer(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              placeholder="Type a number (include negative sign if applicable)"
              className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2.5 text-base tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-forest)] focus:outline-none disabled:opacity-60"
            />
          </label>
        )}

        {question.answerKind === "text" && (
          <label className="block text-sm font-medium text-[var(--text-secondary)]">
            {question.type === "algorithm_analysis"
              ? "Complexity or recurrence answer (e.g. O(n log n))"
              : question.type === "code_tracing"
                ? "Output or state trace"
                : question.type === "fill_blank"
                  ? "Missing term or expression"
                  : "Your written response"}
            <textarea
              value={answer}
              disabled={disabled}
              onChange={(e) => onAnswer(e.target.value)}
              rows={question.type === "fill_blank" || question.type === "algorithm_analysis" ? 2 : 3}
              maxLength={500}
              className={cn(
                "mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-forest)] focus:outline-none disabled:opacity-60",
                (question.type === "code_tracing" || question.type === "algorithm_analysis") && "font-mono",
              )}
            />
          </label>
        )}
      </div>

      {showReasoning && (
        <label htmlFor={`${idPrefix}-reasoning`} className="mt-5 block text-sm font-medium text-[var(--text-secondary)]">
          Explain your reasoning{" "}
          <span className="font-normal text-[var(--text-muted)]">
            ({question.requiresReasoning ? "recommended — checked for misconceptions" : "optional"})
          </span>
          <textarea
            id={`${idPrefix}-reasoning`}
            value={reasoning}
            disabled={disabled}
            onChange={(e) => onReasoning(e.target.value)}
            rows={2}
            maxLength={1500}
            placeholder="Note the rule, formula, or invariant you applied…"
            className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--accent-forest)] focus:outline-none disabled:opacity-60"
          />
        </label>
      )}

      {showConfidence && (
        <fieldset className="mt-4" disabled={disabled}>
          <legend className="text-sm font-medium text-[var(--text-secondary)]">Confidence in this answer</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CONFIDENCE_LEVELS.map((level) => (
              <button
                key={level.value}
                type="button"
                aria-pressed={confidence === level.value}
                onClick={() => onConfidence(level.value)}
                className={cn(
                  "rounded-lg border px-3.5 py-1.5 text-xs font-medium transition",
                  confidence === level.value
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
                )}
              >
                {level.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
