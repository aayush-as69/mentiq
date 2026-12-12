"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export function ImageOcrPanel({ itemId, ocrRequired = false, hasText = false }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [lang, setLang] = useState("eng");
  const [languages, setLanguages] = useState([{ code: "eng", label: "English" }]);

  useEffect(() => {
    api(`/api/notes/${itemId}/ocr`)
      .then((res) => {
        if (res?.languages?.length) setLanguages(res.languages);
      })
      .catch(() => {});
  }, [itemId]);

  const runOcr = async () => {
    setBusy(true);
    setError("");
    setStatus(`Running offline local OCR (${lang}) on image…`);
    try {
      const res = await api(`/api/notes/${itemId}/ocr`, {
        method: "POST",
        body: { mode: "server", lang },
      });
      setStatus(`Extracted ${res.characters} characters offline (${lang}) and indexed for search.`);
      router.refresh();
    } catch (err) {
      setError(err.message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const uploadLanguage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/notes/ocr/lang", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to install language data");
      if (data.languages?.length) setLanguages(data.languages);
      if (data.installed?.code) setLang(data.installed.code);
      setStatus(`Installed local OCR language "${data.installed?.label}" (${data.installed?.code}).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-3">
      {ocrRequired && !hasText && (
        <Notice tone="amber" title="Image not yet indexed">
          Run local offline OCR (Tesseract WASM in this workspace — zero cloud uploads) to extract text into full-text search.
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          aria-label="OCR language"
          className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
        >
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label} ({l.code})
            </option>
          ))}
        </select>
        <Button type="button" variant="secondary" disabled={busy} onClick={runOcr} className="text-xs">
          {busy ? "Extracting text locally…" : hasText ? "Re-run local OCR" : "Run local OCR"}
        </Button>
        <label className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)]">
          + Add .traineddata.gz
          <input type="file" accept=".gz" onChange={uploadLanguage} disabled={busy} className="sr-only" />
        </label>
        {status && <span className="text-xs font-medium text-[var(--accent-forest)]">{status}</span>}
      </div>
      {error && <p role="alert" className="text-xs text-[var(--accent-crimson)]">{error}</p>}
    </div>
  );
}
