"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn, after) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      if (after) after();
      router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** Install button for a pack that came with this copy of Mentiq, or one from the online catalogue. */
export function InstallButton({ packId, from = "bundled", label = "Install" }) {
  const { busy, error, run } = useAction();
  return (
    <div>
      <Button disabled={busy} onClick={() => run(() => api("/api/packs", { method: "POST", body: { packId, from } }))}>{busy ? "Installing…" : label}</Button>
      {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}

/** Open, export and remove buttons for an installed pack. */
export function InstalledPackActions({ packId, subjectId, name, active }) {
  const { busy, error, run } = useAction();
  const remove = () => {
    if (!window.confirm(`Remove ${name}? Your practice history and progress in it will be deleted. Notes and files you added yourself stay in My notes.`)) return;
    run(() => api(`/api/packs/${packId}`, { method: "DELETE" }));
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {active ? <Badge tone="emerald">Open now</Badge> : (
          <Button variant="secondary" disabled={busy} onClick={() => run(() => api("/api/subjects/active", { method: "POST", body: { subjectId } }))}>Study this</Button>
        )}
        <a href={`/library/${packId}`} className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">Study notes</a>
        <a href={`/api/packs/${packId}`} download className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Export</a>
        <Button variant="ghost" disabled={busy} onClick={remove} className="text-rose-700 hover:bg-rose-50">Remove</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}

/** Installs a pack from a .json file. */
export function ImportPackForm() {
  const { busy, error, run } = useAction();
  const [done, setDone] = useState(false);
  const submit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!data.get("file")?.size) return;
    setDone(false);
    run(async () => {
      const response = await fetch("/api/packs/import", { method: "POST", body: data });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "The pack couldn't be installed.");
    }, () => { form.reset(); setDone(true); });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="file" name="file" accept=".json,application/json" required className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700" />
      <Button type="submit" variant="secondary" disabled={busy}>{busy ? "Checking and installing…" : "Install from file"}</Button>
      {error && <Notice tone="rose">{error}</Notice>}
      {done && <Notice tone="emerald">Installed. It's in your packs above.</Notice>}
    </form>
  );
}

/** Looks up the online catalogue, only when asked. */
export function OnlineCatalog() {
  const [state, setState] = useState({ loading: false, packs: null, error: "" });
  const load = async () => {
    setState({ loading: true, packs: null, error: "" });
    try {
      const { packs } = await api("/api/packs/catalog");
      setState({ loading: false, packs, error: "" });
    } catch (e) {
      setState({ loading: false, packs: null, error: e.message });
    }
  };
  return (
    <div className="space-y-3">
      <Button variant="secondary" onClick={load} disabled={state.loading}>{state.loading ? "Checking…" : state.packs ? "Check again" : "Check for packs online"}</Button>
      {state.error && <Notice tone="rose">{state.error}</Notice>}
      {state.packs && state.packs.length === 0 && <p className="text-sm text-slate-500">The online catalogue has no packs yet.</p>}
      {state.packs && state.packs.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {state.packs.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{p.name} <span className="text-sm font-normal text-slate-500">v{p.version}</span></p>
                <p className="text-sm text-slate-600">{[p.label, p.counts?.questions && `${p.counts.questions} questions`, `${Math.max(1, Math.round(p.bytes / 1024))} KB`].filter(Boolean).join(" · ")}</p>
                {p.fit > 0 && <Badge tone="indigo" className="mt-1">Fits what you study</Badge>}
              </div>
              {p.installedVersion === p.version ? <Badge tone="emerald">Installed</Badge>
                : p.installedVersion ? <Badge tone="amber">You have v{p.installedVersion}</Badge>
                  : <InstallButton packId={p.id} from="catalogue" label="Download and install" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Opens another installed subject, then goes to a page in it (for example practice on one topic). */
export function OpenSubjectButton({ subjectId, href, label }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async () => {
    setBusy(true);
    setError("");
    try {
      await api("/api/subjects/active", { method: "POST", body: { subjectId } });
      router.push(href);
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <div>
      <Button disabled={busy} onClick={go}>{busy ? "Opening…" : label}</Button>
      {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}
