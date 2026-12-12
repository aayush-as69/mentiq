"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";

export function TopicWorkspace({
  conceptSlug,
  subjectId,
  conceptName,
  sampleQuestionCount,
  flashcards = [],
  misconceptions = [],
  leftContent,
  rightSidebar,
}) {
  const [splitMode, setSplitMode] = useState("standard"); // standard | scratchpad | flashcards
  const [noteTitle, setNoteTitle] = useState(`${conceptName} — study notes`);
  const [noteBody, setNoteBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [revealedCard, setRevealedCard] = useState({});

  // Restore local workspace preference & reading position
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const savedMode = localStorage.getItem(`mentiq:topic-mode:${conceptSlug}`);
        if (savedMode) setSplitMode(savedMode);
        const y = Number(localStorage.getItem(`mentiq:scroll:${conceptSlug}`) || 0);
        if (y > 0) window.scrollTo({ top: y, behavior: "instant" });
      } catch {}
    });
    const onScroll = () => {
      try {
        localStorage.setItem(`mentiq:scroll:${conceptSlug}`, String(Math.round(window.scrollY)));
      } catch {}
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [conceptSlug]);

  const changeMode = (mode) => {
    setSplitMode(mode);
    try {
      localStorage.setItem(`mentiq:topic-mode:${conceptSlug}`, mode);
    } catch {}
  };

  const saveQuickNote = async (e) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setSaving(true);
    setSavedMsg("");
    try {
      await api("/api/notes", {
        method: "POST",
        body: {
          kind: "note",
          title: noteTitle.trim(),
          body: noteBody,
          conceptSlug,
          subjectId,
          tags: ["topic-note"],
        },
      });
      setNoteBody("");
      setSavedMsg("Saved to Knowledge & linked to this topic.");
    } catch (err) {
      setSavedMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs print:hidden">
        <span className="font-medium text-[var(--text-secondary)]">Study layout:</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Topic workspace mode">
          {[
            ["standard", "Notes & Resources"],
            ["scratchpad", "Split: Notes + Scratchpad"],
            ["flashcards", `Split: Notes + Recall (${flashcards.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => changeMode(id)}
              aria-pressed={splitMode === id}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition",
                splitMode === id
                  ? "bg-[var(--accent-forest)] text-[var(--accent-forest-fg)]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={cn("grid gap-6", splitMode === "standard" ? "lg:grid-cols-[minmax(0,1fr)_340px]" : "lg:grid-cols-2")}>
        <div className="min-w-0 space-y-6">{leftContent}</div>

        <aside className="space-y-6 print:hidden">
          {splitMode === "standard" && rightSidebar}

          {splitMode === "scratchpad" && (
            <Card className="lg:sticky lg:top-20">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Split-screen personal note</h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Write summaries or derivations alongside the study notes; saved directly to your Knowledge workspace under {conceptName}.
              </p>
              <form onSubmit={saveQuickNote} className="mt-3 space-y-3">
                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
                  placeholder="Note title"
                />
                <textarea
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  rows={10}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs"
                  placeholder={"## Key derivations\n- Use $...$ for inline equations\n- Link related notes with [[Title]]"}
                />
                <div className="flex items-center justify-between gap-2">
                  <Button type="submit" disabled={saving || !noteBody.trim()}>
                    {saving ? "Saving…" : "Save to Knowledge"}
                  </Button>
                  {sampleQuestionCount > 0 && (
                    <Link href={`/practice?concept=${conceptSlug}`} className="text-xs font-medium text-[var(--accent-forest)] hover:underline">
                      Practise topic →
                    </Link>
                  )}
                </div>
                {savedMsg && <Notice tone="emerald">{savedMsg}</Notice>}
              </form>
            </Card>
          )}

          {splitMode === "flashcards" && (
            <Card className="lg:sticky lg:top-20">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">Active recall check</h2>
                <Link href="/reviews" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">
                  Revision Studio →
                </Link>
              </div>
              {flashcards.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">No flashcards for this topic yet. Create one in Revision Studio.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {flashcards.map((fc) => (
                    <li key={fc.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-sm">
                      <Badge>{fc.cardType}</Badge>
                      <p className="mt-1.5 font-medium text-[var(--text-primary)]">{fc.front}</p>
                      {revealedCard[fc.id] ? (
                        <p className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-[var(--text-secondary)]">{fc.back}</p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRevealedCard((s) => ({ ...s, [fc.id]: true }))}
                          className="mt-2 text-xs font-semibold text-[var(--accent-forest)] hover:underline"
                        >
                          Show answer
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {misconceptions.length > 0 && (
                <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-crimson)]">Common misconceptions</p>
                  <ul className="mt-2 space-y-2 text-xs text-[var(--text-secondary)]">
                    {misconceptions.map((m) => (
                      <li key={m.code}>
                        <strong className="text-[var(--text-primary)]">{m.name}:</strong> {m.correctModel}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
