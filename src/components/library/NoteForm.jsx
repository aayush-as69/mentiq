"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

const field =
  "mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none";
const KINDS = [
  ["note", "Write note"],
  ["file", "Import file"],
  ["link", "Save link"],
];

async function send(url, init) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "That didn't save. Please try again.");
  return data;
}

function Placement({ subjects, subjectId, setSubjectId, conceptSlug, setConceptSlug }) {
  const topics = useMemo(
    () => subjects.find((s) => String(s.id) === String(subjectId))?.concepts ?? [],
    [subjects, subjectId],
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-medium text-[var(--text-secondary)]">
        Subject
        <select
          className={field}
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setConceptSlug("");
          }}
        >
          <option value="">General</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-medium text-[var(--text-secondary)]">
        Topic
        <select className={field} value={conceptSlug} onChange={(e) => setConceptSlug(e.target.value)} disabled={!topics.length}>
          <option value="">Whole subject</option>
          {topics.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function NoteComposer({ subjects, defaultSubjectId = "", defaultConcept = "" }) {
  const router = useRouter();
  const [kind, setKind] = useState("note");
  const [subjectId, setSubjectId] = useState(String(defaultSubjectId ?? ""));
  const [conceptSlug, setConceptSlug] = useState(defaultConcept ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    setSaved("");
    try {
      let res;
      if (kind === "file") {
        data.set("subjectId", subjectId);
        data.set("conceptSlug", conceptSlug);
        res = await send("/api/notes", { method: "POST", body: data });
      } else {
        const body = {
          kind,
          title: data.get("title"),
          body: data.get("body") ?? "",
          tags: data.get("tags") ?? "",
          collection: data.get("collection") ?? "",
          subjectId: subjectId || undefined,
          conceptSlug: conceptSlug || undefined,
        };
        if (kind === "link") body.url = data.get("url");
        res = await send("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      }
      form.reset();
      if (res?.duplicateOf) {
        setSaved(`File saved (note: identical content already exists in "${res.duplicateOf.title}").`);
      } else if (res?.ocrRequired) {
        setSaved("PDF saved. No extractable text layer detected (scanned PDF — OCR required for full-text search).");
      } else {
        setSaved(kind === "file" ? "File imported locally." : kind === "link" ? "Link saved." : "Note saved.");
      }
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div role="tablist" aria-label="What to add" className="flex flex-wrap gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 text-xs">
        {KINDS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={kind === value}
            onClick={() => {
              setKind(value);
              setError("");
              setSaved("");
            }}
            className={cn(
              "rounded-md px-3 py-1.5 font-medium transition",
              kind === value ? "bg-[var(--bg-surface)] text-[var(--accent-forest)] shadow-sm" : "text-[var(--text-secondary)]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {kind === "file" ? (
        <>
          <input
            type="file"
            name="file"
            required
            className="block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-lg file:border file:border-[var(--border-strong)] file:bg-[var(--bg-subtle)] file:px-3 file:py-1.5 file:font-medium"
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            PDFs, images, Markdown, TXT, DOCX, PPTX up to 25 MB. Stored locally with SHA-256 duplicate checks and automatic text extraction for PDF/TXT/MD.
          </p>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Title (optional)
            <input name="title" maxLength={200} className={field} placeholder="Uses filename if blank" />
          </label>
        </>
      ) : (
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Title
          <input
            name="title"
            required
            maxLength={200}
            className={field}
            placeholder={kind === "link" ? "e.g. MIT OCW Lecture on Balanced Trees" : "e.g. Unit 3 Hashing Notes"}
          />
        </label>
      )}

      {kind === "link" && (
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Web address
          <input name="url" type="url" required maxLength={500} className={field} placeholder="https://" />
        </label>
      )}

      {kind === "note" && (
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Markdown content
          <textarea
            name="body"
            rows={8}
            maxLength={150000}
            className={cn(field, "font-mono text-xs")}
            placeholder={"## Summary\n- [ ] Review proof\nEquation: $O(n \\log n)$\nLink note: [[Another Note]]"}
          />
        </label>
      )}

      {kind !== "note" && (
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Description (optional)
          <input name="body" maxLength={2000} className={field} />
        </label>
      )}

      <Placement subjects={subjects} subjectId={subjectId} setSubjectId={setSubjectId} conceptSlug={conceptSlug} setConceptSlug={setConceptSlug} />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Collection (optional)
          <input name="collection" maxLength={80} className={field} placeholder="e.g. Semester 3, Exam Prep" />
        </label>
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Tags (comma separated)
          <input name="tags" maxLength={400} className={field} placeholder="e.g. unit-2, formula" />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save to Knowledge"}
        </Button>
      </div>
      {saved && <Notice tone="emerald">{saved}</Notice>}
      {error && <Notice tone="rose">{error}</Notice>}
    </form>
  );
}

export function NoteEditor({ item, subjects, versions = [] }) {
  const router = useRouter();
  const [title, setTitle] = useState(item.title);
  const [bodyText, setBodyText] = useState(item.body ?? "");
  const [urlText, setUrlText] = useState(item.url ?? "");
  const [collection, setCollection] = useState(item.collection ?? "");
  const [tagsText, setTagsText] = useState((item.tags ?? []).join(", "));
  const [bookmarked, setBookmarked] = useState(Boolean(item.isBookmarked));
  const [subjectId, setSubjectId] = useState(String(item.subjectId ?? ""));
  const [conceptSlug, setConceptSlug] = useState(item.conceptSlug ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedLabel, setSavedLabel] = useState("");
  const dirtyRef = useRef(false);

  // Debounced autosave for note text edits
  useEffect(() => {
    if (item.kind !== "note" || !dirtyRef.current) return undefined;
    const timer = setTimeout(async () => {
      try {
        await send(`/api/notes/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body: bodyText }),
        });
        dirtyRef.current = false;
        setSavedLabel("Autosaved");
        router.refresh();
      } catch {
        // user can manually save if autosave fails
      }
    }, 1800);
    return () => clearTimeout(timer);
  }, [title, bodyText, item.id, item.kind, router]);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSavedLabel("");
    try {
      const payload = {
        title,
        body: bodyText,
        tags: tagsText,
        collection: collection || null,
        isBookmarked: bookmarked,
        subjectId: subjectId ? Number(subjectId) : null,
        conceptSlug: conceptSlug || null,
      };
      if (item.kind === "link") payload.url = urlText;
      await send(`/api/notes/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      dirtyRef.current = false;
      setSavedLabel("Saved");
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const moveToTrash = async () => {
    setBusy(true);
    try {
      await send(`/api/notes/${item.id}`, { method: "DELETE" });
      router.push("/notes");
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const restoreVersion = async (versionId) => {
    setBusy(true);
    setError("");
    try {
      await send(`/api/notes/${item.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId }),
      });
      setSavedLabel("Restored version");
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={save} className="space-y-3">
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Title
          <input
            value={title}
            onChange={(e) => {
              dirtyRef.current = true;
              setTitle(e.target.value);
            }}
            required
            maxLength={200}
            className={field}
          />
        </label>
        {item.kind === "link" && (
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Web address
            <input value={urlText} onChange={(e) => setUrlText(e.target.value)} type="url" required maxLength={500} className={field} />
          </label>
        )}
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          {item.kind === "note" ? "Markdown content" : "Description"}
          <textarea
            value={bodyText}
            onChange={(e) => {
              dirtyRef.current = true;
              setBodyText(e.target.value);
            }}
            rows={item.kind === "note" ? 13 : 3}
            maxLength={item.kind === "note" ? 150000 : 2000}
            className={cn(field, item.kind === "note" && "font-mono text-xs")}
          />
        </label>

        <Placement subjects={subjects} subjectId={subjectId} setSubjectId={setSubjectId} conceptSlug={conceptSlug} setConceptSlug={setConceptSlug} />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Collection
            <input value={collection} onChange={(e) => setCollection(e.target.value)} maxLength={80} className={field} />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Tags
            <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} maxLength={400} className={field} />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <input type="checkbox" checked={bookmarked} onChange={(e) => setBookmarked(e.target.checked)} />
          Bookmark in Knowledge
        </label>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </Button>
          <Button type="button" variant="ghost" onClick={moveToTrash} disabled={busy} className="text-[var(--accent-crimson)]">
            Move to Trash
          </Button>
          {savedLabel && <span role="status" className="text-xs font-medium text-[var(--accent-sage)]">{savedLabel}</span>}
        </div>
        {error && <Notice tone="rose">{error}</Notice>}
      </form>

      {versions.length > 0 && (
        <div className="border-t border-[var(--border-subtle)] pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Version history ({versions.length})</p>
          <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto text-xs">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 rounded bg-[var(--bg-paper)] px-2.5 py-1.5">
                <span className="truncate text-[var(--text-secondary)]">
                  {new Date(v.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {v.title}
                </span>
                <button type="button" onClick={() => restoreVersion(v.id)} className="shrink-0 font-medium text-[var(--accent-forest)] hover:underline">
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function TrashItemActions({ itemId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const restore = async () => {
    setBusy(true);
    await send(`/api/notes/${itemId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore" }),
    });
    router.refresh();
  };

  const destroy = async () => {
    if (!window.confirm("Permanently delete this item and its file? This cannot be undone.")) return;
    setBusy(true);
    await send(`/api/notes/${itemId}?permanent=1`, { method: "DELETE" });
    router.refresh();
  };

  return (
    <div className="flex gap-2 text-xs">
      <Button type="button" variant="secondary" disabled={busy} onClick={restore} className="px-2.5 py-1 text-xs">
        Restore
      </Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={destroy} className="px-2.5 py-1 text-xs text-[var(--accent-crimson)]">
        Delete permanently
      </Button>
    </div>
  );
}
