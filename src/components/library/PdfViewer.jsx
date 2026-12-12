"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export function PdfViewer({ itemId, fileName, initialPage = 1, initialAnnotations = [], ocrRequired = false }) {
  const router = useRouter();
  const canvasRef = useRef(null);
  const pdfRef = useRef(null);
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrProgress, setOcrProgress] = useState("");
  const [ocrDone, setOcrDone] = useState(false);
  const [ocrLang, setOcrLang] = useState("eng");
  const [ocrLangs, setOcrLangs] = useState([{ code: "eng", label: "English" }]);

  useEffect(() => {
    api("/api/notes/ocr/lang")
      .then((res) => {
        if (res?.languages?.length) setOcrLangs(res.languages);
      })
      .catch(() => {});
  }, []);
  const [pageText, setPageText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [searchMatches, setSearchMatches] = useState([]);
  const [annotations, setAnnotations] = useState(initialAnnotations);
  const [noteInput, setNoteInput] = useState("");
  const [quoteInput, setQuoteInput] = useState("");
  const [kindInput, setKindInput] = useState("note");
  const [fullScreen, setFullScreen] = useState(false);

  useEffect(() => {
    let active = true;
    let doc = null;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument(`/api/notes/${itemId}/file`);
        doc = await loadingTask.promise;
        if (!active) return;
        pdfRef.current = doc;
        setNumPages(doc.numPages);
        setPage((p) => Math.min(Math.max(1, p), doc.numPages));
      } catch (err) {
        if (active) setError(err?.message || "Could not render PDF document.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      if (doc && typeof doc.cleanup === "function") doc.cleanup().catch(() => {});
    };
  }, [itemId]);

  const renderPage = useCallback(async () => {
    const doc = pdfRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas) return;
    try {
      const pdfPage = await doc.getPage(page);
      const viewport = pdfPage.getViewport({ scale });
      const ctx = canvas.getContext("2d");
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      await pdfPage.render({ canvasContext: ctx, viewport }).promise;
      const textContent = await pdfPage.getTextContent();
      setPageText(textContent.items.map((it) => it.str || "").join(" ").replace(/\s+/g, " ").trim());
      api(`/api/notes/${itemId}`, { method: "PATCH", body: { readingPosition: { page, scale } } }).catch(() => {});
    } catch {
      // ignore cancelled render
    }
  }, [page, scale, itemId]);

  useEffect(() => {
    if (numPages > 0) renderPage();
  }, [numPages, renderPage]);

  const runSearch = async (e) => {
    e.preventDefault();
    const q = searchTerm.trim().toLowerCase();
    if (!q || !pdfRef.current) {
      setSearchMatches([]);
      return;
    }
    const hits = [];
    for (let p = 1; p <= Math.min(numPages, 120); p += 1) {
      const pg = await pdfRef.current.getPage(p);
      const tc = await pg.getTextContent();
      const txt = tc.items.map((it) => it.str || "").join(" ");
      if (txt.toLowerCase().includes(q)) hits.push(p);
    }
    setSearchMatches(hits);
    if (hits.length) setPage(hits[0]);
  };

  const addAnnotation = async (e) => {
    e.preventDefault();
    if (!noteInput.trim() && !quoteInput.trim() && kindInput !== "bookmark") return;
    try {
      const created = await api(`/api/notes/${itemId}/annotations`, {
        method: "POST",
        body: {
          page,
          kind: kindInput,
          quote: quoteInput.trim() || undefined,
          note: noteInput.trim() || (kindInput === "bookmark" ? `Page ${page} bookmark` : undefined),
        },
      });
      setAnnotations((prev) => [...prev, created]);
      setNoteInput("");
      setQuoteInput("");
    } catch (err) {
      setError(err.message);
    }
  };

  const removeAnnotation = async (annotationId) => {
    await api(`/api/notes/${itemId}/annotations?annotationId=${annotationId}`, { method: "DELETE" });
    setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
  };

  const runOfflinePdfOcr = async () => {
    if (!pdfRef.current || ocrBusy) return;
    setOcrBusy(true);
    setError("");
    setOcrProgress(`Starting offline OCR engine (${ocrLang})…`);
    let worker = null;
    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(ocrLang, 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr",
        langPath: "/api/notes/ocr/lang",
        cacheMethod: "none",
        gzip: true,
        logger: () => {},
      });
      const limit = Math.min(numPages || 1, 15);
      const offscreen = document.createElement("canvas");
      const pagesOut = [];
      for (let p = 1; p <= limit; p += 1) {
        setOcrProgress(`Scanning page ${p} / ${limit}…`);
        const pg = await pdfRef.current.getPage(p);
        const vp = pg.getViewport({ scale: 1.5 });
        offscreen.width = vp.width;
        offscreen.height = vp.height;
        await pg.render({ canvasContext: offscreen.getContext("2d"), viewport: vp }).promise;
        const ret = await worker.recognize(offscreen);
        const cleaned = String(ret?.data?.text ?? "").trim();
        if (cleaned) pagesOut.push(`--- Page ${p} ---\n${cleaned}`);
      }
      const joined = pagesOut.join("\n\n").trim();
      if (!joined) {
        setError("Offline OCR completed cleanly but detected no legible English text on these pages.");
        setOcrProgress("");
      } else {
        setOcrProgress("Indexing extracted text…");
        await api(`/api/notes/${itemId}/ocr`, { method: "POST", body: { text: joined, mode: "client", lang: ocrLang } });
        setPageText(joined.slice(0, 3000));
        setOcrDone(true);
        setOcrProgress(`Indexed ${joined.length} characters across ${limit} page${limit === 1 ? "" : "s"}.`);
        router.refresh();
      }
    } catch (err) {
      setError(err?.message || "Offline PDF OCR failed.");
      setOcrProgress("");
    } finally {
      if (worker) await worker.terminate().catch(() => {});
      setOcrBusy(false);
    }
  };

  return (
    <div className={fullScreen ? "fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-paper)] p-4" : "space-y-4"}>
      <Card className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              ← Prev
            </Button>
            <span className="px-2 font-mono text-[var(--text-primary)]">
              Page {page} / {numPages || "?"}
            </span>
            <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" disabled={!numPages || page >= numPages} onClick={() => setPage((p) => Math.min(numPages, p + 1))}>
              Next →
            </Button>
            <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}>
              −
            </Button>
            <span className="font-mono text-[var(--text-muted)]">{Math.round(scale * 100)}%</span>
            <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}>
              +
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={runSearch} className="flex gap-1">
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Find in PDF…"
                className="w-36 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
              />
              <Button type="submit" variant="secondary" className="px-2.5 py-1 text-xs">
                Find
              </Button>
            </form>
            <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => setFullScreen((v) => !v)}>
              {fullScreen ? "Exit fullscreen" : "Fullscreen"}
            </Button>
            {(ocrRequired || !ocrDone) && (
              <div className="flex items-center gap-1">
                <select
                  value={ocrLang}
                  onChange={(e) => setOcrLang(e.target.value)}
                  aria-label="PDF OCR language"
                  className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-1 text-[11px]"
                >
                  {ocrLangs.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.code}
                    </option>
                  ))}
                </select>
                <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" disabled={ocrBusy || !numPages} onClick={runOfflinePdfOcr}>
                  {ocrBusy ? "Running OCR…" : "Run offline OCR"}
                </Button>
              </div>
            )}
            <a href={`/api/notes/${itemId}/file?download=1`} className="font-medium text-[var(--accent-forest)] hover:underline">
              Download
            </a>
          </div>
        </div>

        {ocrProgress && (
          <div className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-xs font-medium text-[var(--accent-forest)]">
            {ocrProgress}
          </div>
        )}

        {searchMatches.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2 text-xs">
            <span className="text-[var(--text-muted)]">Matches on pages:</span>
            {searchMatches.map((p) => (
              <button key={p} type="button" onClick={() => setPage(p)} className="rounded bg-[var(--accent-ochre-soft)] px-2 py-0.5 font-medium">
                p.{p}
              </button>
            ))}
          </div>
        )}
      </Card>

      {error && <Notice tone="rose">{error}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[#E8E5DC] p-3 text-center">
          {loading ? (
            <p className="py-12 text-sm text-[var(--text-muted)]">Loading {fileName}…</p>
          ) : (
            <canvas ref={canvasRef} className="mx-auto max-w-full rounded bg-white shadow" />
          )}
          {pageText && (
            <details className="mt-3 rounded-lg bg-[var(--bg-surface)] p-3 text-left text-xs text-[var(--text-secondary)]">
              <summary className="cursor-pointer font-medium text-[var(--text-primary)]">Selectable page text (Page {page})</summary>
              <p className="mt-2 select-text whitespace-pre-wrap leading-relaxed">{pageText}</p>
            </details>
          )}
        </div>

        <Card className="h-fit space-y-4">
          <h3 className="font-display text-base font-semibold">Page {page} annotations</h3>
          <form onSubmit={addAnnotation} className="space-y-2 text-xs">
            <select
              value={kindInput}
              onChange={(e) => setKindInput(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
            >
              <option value="note">Page note</option>
              <option value="highlight">Highlight quote</option>
              <option value="bookmark">Bookmark page</option>
            </select>
            {kindInput === "highlight" && (
              <textarea
                value={quoteInput}
                onChange={(e) => setQuoteInput(e.target.value)}
                rows={2}
                placeholder="Paste excerpt from selectable text…"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
              />
            )}
            {kindInput !== "bookmark" && (
              <textarea
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                rows={3}
                placeholder="Your annotation…"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
              />
            )}
            <Button type="submit" className="w-full py-1.5 text-xs">
              Save on page {page}
            </Button>
          </form>

          <ul className="space-y-2 text-xs">
            {annotations.length === 0 ? (
              <li className="text-[var(--text-muted)]">No annotations yet.</li>
            ) : (
              annotations.map((a) => (
                <li key={a.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => setPage(a.page)} className="font-semibold text-[var(--accent-forest)] hover:underline">
                      Page {a.page}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={a.kind === "highlight" ? "amber" : "emerald"}>{a.kind}</Badge>
                      <button type="button" onClick={() => removeAnnotation(a.id)} className="text-[var(--text-muted)] hover:text-[var(--accent-crimson)]">
                        ×
                      </button>
                    </div>
                  </div>
                  {a.quote && <p className="mt-1 italic text-[var(--text-secondary)]">“{a.quote}”</p>}
                  {a.note && <p className="mt-1 text-[var(--text-primary)]">{a.note}</p>}
                </li>
              ))
            )}
          </ul>
        </Card>
      </div>
    </div>
  );
}
