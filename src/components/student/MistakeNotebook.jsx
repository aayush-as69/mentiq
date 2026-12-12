"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Button, ButtonLink, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { DIFFICULTY_LABELS, MISTAKE_CATEGORIES, cn, relativeDay } from "@/lib/format";

export function MistakeNotebook({ initialEntries, counts: initialCounts }) {
  const [entries, setEntries] = useState(initialEntries);
  const [counts, setCounts] = useState(initialCounts);
  const [statusFilter, setStatusFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draftNote, setDraftNote] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [flashMsg, setFlashMsg] = useState({});
  const [error, setError] = useState("");

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (catFilter !== "all" && e.errorCategory !== catFilter) return false;
      if (bookmarkedOnly && !e.isBookmarked) return false;
      return true;
    });
  }, [entries, statusFilter, catFilter, bookmarkedOnly]);

  const toggleBookmark = async (entry) => {
    const nextVal = !entry.isBookmarked;
    setBusyId(entry.id);
    setError("");
    try {
      await api(`/api/mistakes/${entry.id}`, { method: "PATCH", body: { isBookmarked: nextVal } });
      setEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, isBookmarked: nextVal } : x)));
      setCounts((c) => ({ ...c, bookmarked: c.bookmarked + (nextVal ? 1 : -1) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const changeCategory = async (entry, errorCategory) => {
    setBusyId(entry.id);
    setError("");
    try {
      await api(`/api/mistakes/${entry.id}`, { method: "PATCH", body: { errorCategory } });
      setEntries((prev) =>
        prev.map((x) =>
          x.id === entry.id ? { ...x, errorCategory, categoryLabel: MISTAKE_CATEGORIES[errorCategory] ?? "Needs review" } : x,
        ),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const saveNote = async (entry) => {
    setBusyId(entry.id);
    setError("");
    try {
      await api(`/api/mistakes/${entry.id}`, { method: "PATCH", body: { personalNote: draftNote } });
      setEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, personalNote: draftNote } : x)));
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const addToRevision = async (entry) => {
    setBusyId(entry.id);
    setError("");
    try {
      const res = await api("/api/mistakes", { method: "POST", body: { mistakeId: entry.id } });
      setFlashMsg((m) => ({ ...m, [entry.id]: res.alreadyExisted ? "Already in Revision" : "Added to Revision queue" }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && <Notice tone="crimson">{error}</Notice>}
      {/* Summary & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter mistakes by resolution status">
          {[
            ["all", `All (${counts.total})`],
            ["open", `Open (${counts.open})`],
            ["resolved", `Resolved (${counts.resolved})`],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={statusFilter === k}
              onClick={() => setStatusFilter(k)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium",
                statusFilter === k
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
              )}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={bookmarkedOnly}
            onClick={() => setBookmarkedOnly((v) => !v)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium",
              bookmarkedOnly
                ? "border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
            )}
          >
            ★ Bookmarked ({counts.bookmarked})
          </button>
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          aria-label="Filter by mistake category"
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All categories</option>
          {Object.entries(MISTAKE_CATEGORIES).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <Notice title="How mistakes become resolved" tone="info">
        Entries remain open until you successfully reattempt that question cleanly (without reasoning errors). Reading the solution does not mark a mistake resolved.
      </Notice>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">No mistakes match the selected filters.</p>
          {counts.total === 0 && (
            <div className="mt-4">
              <ButtonLink href="/practice">Practise questions</ButtonLink>
            </div>
          )}
        </Card>
      ) : (
        <ul className="space-y-4">
          {filtered.map((entry) => (
            <li key={entry.id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={entry.status === "resolved" ? "sage" : "crimson"}>
                      {entry.status === "resolved" ? "✓ Resolved" : "↻ Needs reassessment"}
                    </Badge>
                    <Badge>{entry.conceptName}</Badge>
                    <Badge>{DIFFICULTY_LABELS[entry.difficulty]}</Badge>
                    <Badge tone="ochre">{entry.categoryLabel}</Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>{relativeDay(entry.createdAt)}</span>
                    {entry.reattemptCount > 0 && <span>· {entry.reattemptCount} reattempt(s)</span>}
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => toggleBookmark(entry)}
                      aria-label={entry.isBookmarked ? "Remove bookmark" : "Bookmark mistake"}
                      className={cn(
                        "rounded border px-2 py-0.5 text-xs",
                        entry.isBookmarked
                          ? "border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)] text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] text-[var(--text-muted)]",
                      )}
                    >
                      {entry.isBookmarked ? "★ Bookmarked" : "☆ Bookmark"}
                    </button>
                  </div>
                </div>

                <p className="whitespace-pre-line text-base font-medium text-[var(--text-primary)]">{entry.prompt}</p>

                <div className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-crimson)]">Your answer</p>
                    <p className="mt-0.5 text-[var(--text-primary)]">{entry.studentAnswer || "—"}</p>
                    {entry.reasoning && <p className="mt-1 text-xs italic text-[var(--text-muted)]">Reasoning: “{entry.reasoning}”</p>}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">Expected / reference</p>
                    <p className="mt-0.5 text-[var(--text-primary)]">{entry.expectedAnswer || "—"}</p>
                  </div>
                </div>

                {entry.misconceptionName && (
                  <p className="rounded border border-[var(--accent-crimson)] bg-[var(--accent-crimson-soft)] px-3 py-2 text-xs text-[var(--text-primary)]">
                    <strong>Detected misconception:</strong> {entry.misconceptionName} — {entry.misconceptionCorrectModel}
                  </p>
                )}

                {entry.explanation && (
                  <details className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm">
                    <summary className="cursor-pointer font-medium text-[var(--text-secondary)]">Worked explanation</summary>
                    <p className="mt-2 whitespace-pre-line text-[var(--text-secondary)]">{entry.explanation}</p>
                  </details>
                )}

                {/* Annotation & Category Controls */}
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>Root cause:</span>
                      <select
                        value={entry.errorCategory}
                        disabled={busyId === entry.id}
                        onChange={(e) => changeCategory(entry, e.target.value)}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        {Object.entries(MISTAKE_CATEGORIES).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === entry.id) setEditingId(null);
                        else {
                          setEditingId(entry.id);
                          setDraftNote(entry.personalNote || "");
                        }
                      }}
                      className="text-xs font-medium text-[var(--accent-forest)] hover:underline"
                    >
                      {editingId === entry.id ? "Cancel" : entry.personalNote ? "Edit annotation" : "+ Add personal annotation"}
                    </button>
                  </div>

                  {entry.personalNote && editingId !== entry.id && (
                    <p className="rounded bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                      <strong>Your note:</strong> {entry.personalNote}
                    </p>
                  )}

                  {editingId === entry.id && (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        placeholder="Why did this slip happen? Write what to check next time…"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5 text-sm text-[var(--text-primary)]"
                      />
                      <Button size="sm" onClick={() => saveNote(entry)} disabled={busyId === entry.id}>
                        Save annotation
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink href={`/practice?questionId=${entry.questionId}`} className="py-1.5 text-xs">
                      Reattempt question
                    </ButtonLink>
                    {entry.conceptSlug && (
                      <>
                        <ButtonLink href={`/practice?concept=${entry.conceptSlug}`} variant="secondary" className="py-1.5 text-xs">
                          Similar practice
                        </ButtonLink>
                        <ButtonLink href={`/topics/${entry.conceptSlug}`} variant="ghost" className="py-1.5 text-xs">
                          Study notes
                        </ButtonLink>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {flashMsg[entry.id] && <span className="text-xs text-[var(--accent-forest)]">{flashMsg[entry.id]}</span>}
                    <Button variant="secondary" onClick={() => addToRevision(entry)} disabled={busyId === entry.id} className="py-1.5 text-xs">
                      + Add to Revision Deck
                    </Button>
                    <Link href="/reviews" className="text-xs text-[var(--text-muted)] hover:underline">
                      Open deck
                    </Link>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
