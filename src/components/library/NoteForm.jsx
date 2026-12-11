"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { cn } from "@/lib/format";

const field = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";
const KINDS = [["note", "Write a note"], ["file", "Add a file"], ["link", "Save a link"]];

async function send(url, init) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "That didn't save. Please try again.");
  return data;
}

/** Subject and topic pickers; the topic list follows the chosen subject. */
function Placement({ subjects, subjectId, setSubjectId, conceptSlug, setConceptSlug }) {
  const topics = useMemo(() => subjects.find((s) => String(s.id) === String(subjectId))?.concepts ?? [], [subjects, subjectId]);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-medium text-slate-700">Subject
        <select className={field} value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setConceptSlug(""); }}>
          <option value="">None</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-slate-700">Topic
        <select className={field} value={conceptSlug} onChange={(e) => setConceptSlug(e.target.value)} disabled={!topics.length}>
          <option value="">Whole subject</option>
          {topics.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </label>
    </div>
  );
}

/** Adds a note, a file or a link to My notes. */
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
      if (kind === "file") {
        data.set("subjectId", subjectId);
        data.set("conceptSlug", conceptSlug);
        await send("/api/notes", { method: "POST", body: data });
      } else {
        const body = { kind, title: data.get("title"), body: data.get("body") ?? "", tags: data.get("tags") ?? "", subjectId: subjectId || undefined, conceptSlug: conceptSlug || undefined };
        if (kind === "link") body.url = data.get("url");
        await send("/api/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      }
      form.reset();
      setSaved(kind === "file" ? "File added." : kind === "link" ? "Link saved." : "Note saved.");
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div role="tablist" aria-label="What to add" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 text-sm">
        {KINDS.map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={kind === value} onClick={() => { setKind(value); setError(""); setSaved(""); }}
            className={cn("rounded-lg px-3 py-1.5 font-medium", kind === value ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900")}>{label}</button>
        ))}
      </div>
      {kind === "file" ? (
        <>
          <input type="file" name="file" required className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700" />
          <p className="text-xs text-slate-500">Class notes, lab manuals, past papers, slides: up to 25 MB each. Files stay in Mentiq&apos;s data folder on this computer.</p>
          <label className="block text-sm font-medium text-slate-700">Title (optional)<input name="title" maxLength={200} className={field} placeholder="Uses the file name if left empty" /></label>
        </>
      ) : (
        <label className="block text-sm font-medium text-slate-700">Title<input name="title" required maxLength={200} className={field} placeholder={kind === "link" ? "e.g. NPTEL lecture on AVL trees" : "e.g. Unit 2 class notes"} /></label>
      )}
      {kind === "link" && <label className="block text-sm font-medium text-slate-700">Web address<input name="url" type="url" required maxLength={500} className={field} placeholder="https://" /></label>}
      {kind === "note" && (
        <label className="block text-sm font-medium text-slate-700">Note
          <textarea name="body" rows={8} maxLength={100000} className={cn(field, "font-mono text-sm")} placeholder={"## Heading\n- a point\n**bold** and `code` work too"} />
        </label>
      )}
      {kind !== "note" && <label className="block text-sm font-medium text-slate-700">Description (optional)<input name="body" maxLength={2000} className={field} /></label>}
      <Placement subjects={subjects} subjectId={subjectId} setSubjectId={setSubjectId} conceptSlug={conceptSlug} setConceptSlug={setConceptSlug} />
      <label className="block text-sm font-medium text-slate-700">Tags (optional, separated by commas)<input name="tags" maxLength={400} className={field} placeholder="e.g. unit-2, lab, sessional-1" /></label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        {saved && <span role="status" className="text-sm font-medium text-emerald-700">{saved}</span>}
      </div>
      {error && <Notice tone="rose">{error}</Notice>}
    </form>
  );
}

/** Edits or deletes one item in My notes. */
export function NoteEditor({ item, subjects }) {
  const router = useRouter();
  const [subjectId, setSubjectId] = useState(String(item.subjectId ?? ""));
  const [conceptSlug, setConceptSlug] = useState(item.conceptSlug ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const body = { title: data.get("title"), body: data.get("body") ?? undefined, tags: data.get("tags") ?? "", subjectId: subjectId ? Number(subjectId) : null, conceptSlug: conceptSlug || null };
      if (item.kind === "link") body.url = data.get("url");
      await send(`/api/notes/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete "${item.title}"?${item.kind === "file" ? " The file is removed from this computer too." : ""}`)) return;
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

  return (
    <form onSubmit={save} className="space-y-3">
      <label className="block text-sm font-medium text-slate-700">Title<input name="title" required maxLength={200} defaultValue={item.title} className={field} /></label>
      {item.kind === "link" && <label className="block text-sm font-medium text-slate-700">Web address<input name="url" type="url" required maxLength={500} defaultValue={item.url} className={field} /></label>}
      <label className="block text-sm font-medium text-slate-700">{item.kind === "note" ? "Note" : "Description"}
        <textarea name="body" rows={item.kind === "note" ? 14 : 3} maxLength={item.kind === "note" ? 100000 : 2000} defaultValue={item.body ?? ""} className={cn(field, item.kind === "note" && "font-mono text-sm")} />
      </label>
      <Placement subjects={subjects} subjectId={subjectId} setSubjectId={setSubjectId} conceptSlug={conceptSlug} setConceptSlug={setConceptSlug} />
      <label className="block text-sm font-medium text-slate-700">Tags (separated by commas)<input name="tags" maxLength={400} defaultValue={(item.tags ?? []).join(", ")} className={field} /></label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
        <Button type="button" variant="ghost" onClick={remove} disabled={busy} className="text-rose-700 hover:bg-rose-50">Delete</Button>
        {saved && <span role="status" className="text-sm font-medium text-emerald-700">Saved.</span>}
      </div>
      {error && <Notice tone="rose">{error}</Notice>}
    </form>
  );
}
