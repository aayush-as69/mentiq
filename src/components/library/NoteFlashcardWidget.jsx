"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export function NoteFlashcardWidget({ noteId, noteTitle, subjectId, conceptSlug, defaultBack = "" }) {
  const [open, setOpen] = useState(false);
  const [front, setFront] = useState(noteTitle);
  const [back, setBack] = useState(defaultBack.slice(0, 600));
  const [cardType, setCardType] = useState("basic");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  if (!subjectId) {
    return (
      <p className="text-xs text-[var(--text-muted)]">
        Attach this item to a subject above to turn parts of it into Revision Studio flashcards.
      </p>
    );
  }

  const save = async (e) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      await api("/api/revision", {
        method: "POST",
        body: {
          action: "create",
          subjectId,
          conceptSlug: conceptSlug || null,
          cardType,
          front,
          back,
          sourceKind: "note",
          sourceId: String(noteId),
        },
      });
      setMsg("Saved to Revision Studio.");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-xs font-semibold text-[var(--accent-forest)] hover:underline"
        >
          {open ? "Hide flashcard creator" : "+ Create flashcard from note"}
        </button>
        {msg && (
          <Link href="/reviews" className="text-xs font-medium text-[var(--accent-forest)] underline">
            {msg}
          </Link>
        )}
      </div>

      {open && (
        <form onSubmit={save} className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
          <select
            value={cardType}
            onChange={(e) => setCardType(e.target.value)}
            aria-label="Flashcard type"
            className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
          >
            <option value="basic">Basic prompt</option>
            <option value="definition">Definition</option>
            <option value="formula">Formula</option>
            <option value="conceptual">Conceptual check</option>
          </select>
          <textarea
            rows={2}
            value={front}
            onChange={(e) => setFront(e.target.value)}
            placeholder="Front question…"
            className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-xs text-[var(--text-primary)]"
          />
          <textarea
            rows={3}
            value={back}
            onChange={(e) => setBack(e.target.value)}
            placeholder="Recall answer…"
            className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-xs text-[var(--text-primary)]"
          />
          <Button type="submit" disabled={busy} className="py-1.5 text-xs">
            Save card
          </Button>
        </form>
      )}
    </div>
  );
}
