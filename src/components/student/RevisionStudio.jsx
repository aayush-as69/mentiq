"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn, pct, relativeDay } from "@/lib/format";

const CARD_TYPES = ["basic", "definition", "formula", "diagram", "conceptual", "viva"];

export function RevisionStudio({ initialWorkspace, concepts = [], subjectId }) {
  const [ws, setWs] = useState(initialWorkspace);
  const [activeTab, setActiveTab] = useState("queue"); // queue | deck | create
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ front: "", back: "", hint: "", cardType: "basic", conceptSlug: concepts[0]?.slug || "" });
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const currentCard = ws.dueQueue[0] ?? null;

  const refresh = useCallback(async (filter = "due") => {
    const next = await api(`/api/revision?subjectId=${subjectId}&filter=${filter}`);
    setWs(next);
  }, [subjectId]);

  const submitRating = useCallback(async (rating) => {
    if (!currentCard || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/revision", { method: "POST", body: { action: "review", cardId: currentCard.id, rating } });
      setRevealed(false);
      await refresh("due");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [currentCard, busy, refresh]);

  const postpone = async (cardId) => {
    setBusy(true);
    setError("");
    try {
      await api("/api/revision", { method: "POST", body: { action: "postpone", cardId, days: 1 } });
      setRevealed(false);
      await refresh("due");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createCard = async (e) => {
    e.preventDefault();
    if (!form.front.trim() || !form.back.trim()) return;
    setBusy(true);
    setStatusMsg("");
    setError("");
    try {
      await api("/api/revision", {
        method: "POST",
        body: {
          action: "create",
          subjectId,
          conceptSlug: form.conceptSlug || null,
          cardType: form.cardType,
          front: form.front,
          back: form.back,
          hint: form.hint || null,
          sourceKind: "manual",
        },
      });
      setForm((f) => ({ ...f, front: "", back: "", hint: "" }));
      setStatusMsg("Flashcard saved to active deck.");
      await refresh(activeTab === "deck" ? "all" : "due");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeCard = async (cardId) => {
    setBusy(true);
    setError("");
    try {
      await api(`/api/revision?cardId=${cardId}`, { method: "DELETE" });
      await refresh("all");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "queue" || !currentCard) return undefined;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
      if (e.code === "Space" && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && !busy && ["1", "2", "3", "4"].includes(e.key)) {
        const preview = currentCard.previews?.[Number(e.key) - 1];
        if (preview) {
          e.preventDefault();
          submitRating(preview.value);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTab, currentCard, revealed, busy, submitRating]);

  return (
    <div className="space-y-5">
      {/* Top Tabs & Deck Export */}
      {error && <Notice tone="crimson">{error}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Revision views">
          {[
            ["queue", `Study Queue (${ws.dueQueue.length})`],
            ["deck", `All Cards (${ws.totalCount})`],
            ["create", "+ Create Card"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={async () => {
                setActiveTab(id);
                if (id === "deck") await refresh("all");
                if (id === "queue") await refresh("due");
              }}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium",
                activeTab === id
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
          <span>
            Today: <strong className="text-[var(--text-primary)]">{ws.todayReviewedCount}</strong> / {ws.limits.dailyReviewLimit} reviews ·{" "}
            {ws.newCards.length} new queued
          </span>
          <a
            href={`/api/revision/export?subjectId=${subjectId}`}
            download="mentiq-flashcards-anki.txt"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
          >
            Export Anki TSV
          </a>
        </div>
      </div>

      {/* Queue View */}
      {activeTab === "queue" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {!currentCard ? (
              <Card className="p-8 text-center">
                <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">All scheduled flashcards complete</h2>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  No cards are due within your daily limit ({ws.limits.dailyNewLimit} new, {ws.limits.dailyReviewLimit} reviews).
                  Create custom cards from your notes or drill concept problems in Practice.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button variant="secondary" onClick={() => setActiveTab("create")}>
                    Create flashcard
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="space-y-5 p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="forest">{currentCard.cardType}</Badge>
                    {currentCard.conceptName && <Badge>{currentCard.conceptName}</Badge>}
                    <Badge tone={currentCard.fsrsState === "new" ? "ochre" : "neutral"}>{currentCard.fsrsState}</Badge>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => postpone(currentCard.id)}
                    className="text-xs text-[var(--text-muted)] hover:underline"
                  >
                    Postpone 1 day
                  </button>
                </div>

                <div className="min-h-[120px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-5">
                  <p className="whitespace-pre-line font-serif text-xl font-semibold text-[var(--text-primary)]">{currentCard.front}</p>
                  {currentCard.hint && !revealed && (
                    <p className="mt-3 text-xs text-[var(--text-muted)]">Hint: {currentCard.hint}</p>
                  )}
                </div>

                {!revealed ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[var(--text-muted)]">Shortcut: Space to reveal</span>
                    <Button onClick={() => setRevealed(true)} className="px-6">
                      Show answer
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                    <div className="rounded-xl border border-[var(--accent-sage)] bg-[var(--accent-sage-soft)] p-5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">Recall check</p>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">{currentCard.back}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {currentCard.previews.map((p, idx) => (
                        <button
                          key={p.value}
                          type="button"
                          disabled={busy}
                          onClick={() => submitRating(p.value)}
                          className="flex flex-col items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-center transition hover:border-[var(--accent-forest)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                        >
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            <span className="mr-1 text-[var(--text-muted)]">{idx + 1}.</span>
                            {p.label}
                          </span>
                          <span className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">{p.intervalText}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            )}
          </div>

          <aside className="space-y-4">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">7-Day FSRS Workload</p>
              <ul className="mt-3 space-y-2 text-xs">
                {ws.forecast.map((f) => (
                  <li key={f.day} className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">{f.offset === 0 ? "Today" : f.offset === 1 ? "Tomorrow" : f.day}</span>
                    <span className="tabular-nums font-semibold text-[var(--text-primary)]">{f.count} due</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Notice title="Recall vs. Problem Solving" tone="info">
              FSRS schedules definitions, formulas, and conceptual recall flashcards cleanly here. Complex problem-solving mastery stays separate in Adaptive Practice.
            </Notice>
          </aside>
        </div>
      )}

      {/* Deck Browser */}
      {activeTab === "deck" && (
        <Card className="p-0 overflow-hidden">
          {ws.allCards.length === 0 ? (
            <p className="p-6 text-sm text-[var(--text-muted)]">No flashcards in this subject yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2.5">Prompt</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">State</th>
                    <th className="px-4 py-2.5">Recall Est.</th>
                    <th className="px-4 py-2.5">Due</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {ws.allCards.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--bg-subtle)]">
                      <td className="max-w-sm px-4 py-3 font-medium text-[var(--text-primary)]">{c.front.slice(0, 120)}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{c.cardType}</td>
                      <td className="px-4 py-3 text-xs">{c.fsrsState}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {c.estimatedRetention != null ? pct(c.estimatedRetention) : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{relativeDay(c.dueAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeCard(c.id)}
                          disabled={busy}
                          className="text-xs text-[var(--accent-crimson)] hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Create Card Form */}
      {activeTab === "create" && (
        <Card className="max-w-2xl">
          <form onSubmit={createCard} className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">Add manual flashcard</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Card type
                <select
                  value={form.cardType}
                  onChange={(e) => setForm((f) => ({ ...f, cardType: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  {CARD_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Linked concept
                <select
                  value={form.conceptSlug}
                  onChange={(e) => setForm((f) => ({ ...f, conceptSlug: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">General subject card</option>
                  {concepts.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Front prompt / question
              <textarea
                rows={3}
                required
                value={form.front}
                onChange={(e) => setForm((f) => ({ ...f, front: e.target.value }))}
                placeholder="State the AVL rotation rule for LR imbalance…"
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Back answer / explanation
              <textarea
                rows={4}
                required
                value={form.back}
                onChange={(e) => setForm((f) => ({ ...f, back: e.target.value }))}
                placeholder="Perform a Left rotation on the left child, followed by a Right rotation on the unbalanced node."
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Optional cue / hint
              <input
                value={form.hint}
                onChange={(e) => setForm((f) => ({ ...f, hint: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
            {statusMsg && <p className="text-xs font-medium text-[var(--accent-forest)]">{statusMsg}</p>}
            <Button type="submit" disabled={busy}>
              Save flashcard
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
