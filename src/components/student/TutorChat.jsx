"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";

function SourceBadge({ source, uncertain }) {
  if (uncertain) return <Badge tone="ochre">Limited local match</Badge>;
  if (source === "local_ai") return <Badge tone="sky">Level 2 · Local AI · Grounded</Badge>;
  if (source === "cloud_ai") return <Badge tone="ochre">Level 3 · Cloud AI · Grounded</Badge>;
  return <Badge tone="sage">Level 1 · Offline Core · Grounded</Badge>;
}

function Bubble({ message }) {
  const mine = message.role === "user";
  const citations = Array.isArray(message.citations) ? message.citations : [];
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[90%] rounded-xl px-4 py-3 text-sm",
          mine
            ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
            : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
        )}
      >
        {message.content.split("\n\n").map((para, i) => (
          <p key={i} className={cn("whitespace-pre-line leading-relaxed", i > 0 && "mt-2.5")}>
            {para}
          </p>
        ))}

        {!mine && (
          <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <SourceBadge source={message.meta?.source} uncertain={message.meta?.uncertain} />
              {message.meta?.suggestion && (
                <Link
                  href={message.meta.suggestion.href}
                  className="rounded border border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-forest)] hover:underline"
                >
                  {message.meta.suggestion.label} →
                </Link>
              )}
            </div>
            {citations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--text-muted)]">Sources:</span>
                {citations.map((c, idx) => (
                  <Link
                    key={`${c.href}-${idx}`}
                    href={c.href}
                    title={c.snippet}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-0.5 font-medium text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
                  >
                    {c.title}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function TutorChat({
  initialMessages,
  prefill,
  aiStatus,
  concepts = [],
  starters = ["What should I study today?", "Summarize key definitions and formulas", "Show my weak concepts"],
}) {
  const [tab, setTab] = useState("chat"); // chat | draft
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState(prefill ?? "");
  const [includePersonalNotes, setIncludePersonalNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draftKind, setDraftKind] = useState("summary");
  const [draftConcept, setDraftConcept] = useState(concepts[0]?.slug || "");
  const [draftResult, setDraftResult] = useState(null);
  const abortRef = useRef(null);
  const endRef = useRef(null);

  const send = async (text) => {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError("");
    setInput("");
    setMessages((m) => [...m, { id: `tmp-${Date.now()}`, role: "user", content: message, citations: [], meta: {} }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const { assistant } = await api("/api/tutor", {
        method: "POST",
        signal: ctrl.signal,
        body: { mode: "ask", message, includePersonalNotes },
      });
      setMessages((m) => [...m, assistant]);
    } catch (e) {
      if (e?.name !== "AbortError") setError(e.message);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const generateDraft = async (saveDraft = false) => {
    setBusy(true);
    setError("");
    try {
      const res = await api("/api/tutor", {
        method: "POST",
        body: {
          mode: "draft",
          draftKind,
          conceptSlug: draftConcept || undefined,
          includePersonalNotes,
          saveDraft,
        },
      });
      setDraftResult(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  return (
    <div className="space-y-4">
      {/* Level Status & Consent Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={aiStatus.available ? "ochre" : "sage"}>
            {aiStatus.level === "local"
              ? `Level 2: Local AI (${aiStatus.provider})`
              : aiStatus.level === "cloud"
                ? `Level 3: Cloud AI (${aiStatus.provider})`
                : "Level 1: Offline Retrieval Core"}
          </Badge>
          {aiStatus.offlineBlocked && <span className="text-[var(--accent-ochre)]">{aiStatus.reason}</span>}
          <Link href="/settings" className="font-medium text-[var(--accent-forest)] hover:underline">
            Configure provider →
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-1.5 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={includePersonalNotes}
              onChange={(e) => setIncludePersonalNotes(e.target.checked)}
            />
            Authorize personal notes &amp; files in context
          </label>
          <div className="flex gap-1" role="tablist">
            {[
              ["chat", "Tutor Chat"],
              ["draft", "Study Draft Generator"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 font-medium",
                  tab === id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === "chat" ? (
        <div className="flex h-[68vh] min-h-[420px] flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)]">
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && (
              <div className="mx-auto max-w-lg py-10 text-center">
                <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">Grounded syllabus assistant</h2>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Retrieves installed study pack explanations, worked solutions, and optionally your personal notes — linking directly back to verified sources.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {starters.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <Bubble key={m.id} message={m} />
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]" role="status">
                <span>Searching local sources &amp; checking learner model…</span>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="text-[var(--accent-crimson)] underline"
                >
                  Cancel
                </button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && (
            <div className="px-4 pb-2">
              <Notice tone="crimson">{error}</Notice>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
          >
            <label htmlFor="tutor-input" className="sr-only">
              Ask a question
            </label>
            <input
              id="tutor-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              placeholder="Ask about a topic, misconception, formula, or “what should I study today?”"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-forest)] focus:outline-none"
            />
            <Button type="submit" disabled={busy || input.trim().length < 2}>
              Send
            </Button>
          </form>
        </div>
      ) : (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Draft type
              <select
                value={draftKind}
                onChange={(e) => setDraftKind(e.target.value)}
                className="mt-1 block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="summary">Topic summary</option>
                <option value="flashcard">Revision flashcard</option>
                <option value="revision_sheet">Exam revision sheet</option>
                <option value="question">Practice prompt</option>
              </select>
            </label>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Target concept
              <select
                value={draftConcept}
                onChange={(e) => setDraftConcept(e.target.value)}
                className="mt-1 block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {concepts.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="button" onClick={() => generateDraft(false)} disabled={busy}>
              Generate preview draft
            </Button>
            {draftResult && !draftResult.saved && (
              <Button type="button" variant="secondary" onClick={() => generateDraft(true)} disabled={busy}>
                Save as editable personal draft
              </Button>
            )}
          </div>

          <Notice tone="ochre" title="Review required before trusting drafts">
            Generated summaries, flashcards, and questions are saved as unreviewed drafts inside your personal Knowledge notes or Revision deck — never merged into official packs.
          </Notice>

          {draftResult && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-sm text-[var(--text-primary)]">{draftResult.title}</span>
                <div className="flex gap-1.5">
                  <Badge tone="ochre">Unreviewed Draft</Badge>
                  <SourceBadge source={draftResult.source} />
                </div>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--text-secondary)]">
                {draftResult.content}
              </pre>
              {draftResult.saved && (
                <p className="text-xs font-semibold text-[var(--accent-forest)]">
                  Saved!{" "}
                  <Link href={draftResult.saved.href} className="underline">
                    Open &amp; edit draft →
                  </Link>
                </p>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
