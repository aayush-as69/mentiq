"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export function ImageOcrPanel({ itemId, ocrRequired = false, hasText = false }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const runOcr = async () => {
    setBusy(true);
    setError("");
    setStatus("Running offline local OCR on image…");
    try {
      const res = await api(`/api/notes/${itemId}/ocr`, {
        method: "POST",
        body: { mode: "server" },
      });
      setStatus(`Extracted ${res.characters} characters offline and indexed for search.`);
      router.refresh();
    } catch (err) {
      setError(err.message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {ocrRequired && !hasText && (
        <Notice tone="amber" title="Image not yet indexed">
          Run local offline OCR (English Tesseract WASM in this workspace — zero cloud uploads) to extract text into full-text search.
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" disabled={busy} onClick={runOcr} className="text-xs">
          {busy ? "Extracting text locally…" : hasText ? "Re-run local OCR" : "Run local OCR"}
        </Button>
        {status && <span className="text-xs font-medium text-[var(--accent-forest)]">{status}</span>}
      </div>
      {error && <p role="alert" className="text-xs text-[var(--accent-crimson)]">{error}</p>}
    </div>
  );
}
