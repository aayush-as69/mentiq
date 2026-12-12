"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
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
      const res = await fn();
      if (after) after(res);
      router.refresh();
      return res;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function InstallButton({ packId, from = "bundled", label = "Install" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  const start = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError("");
    try {
      await api("/api/packs", { method: "POST", body: { packId, from }, signal: controller.signal });
      router.refresh();
    } catch (e) {
      if (e.name === "AbortError") {
        setError("Cancelled. Any partial download is retained cleanly for resume.");
      } else {
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy} onClick={start}>
          {busy ? (from === "catalogue" ? "Downloading & verifying…" : "Installing…") : label}
        </Button>
        {busy && from === "catalogue" && (
          <Button type="button" variant="ghost" onClick={() => abortRef.current?.abort()} className="text-xs">
            Cancel
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-[var(--accent-crimson)]">{error}</p>}
    </div>
  );
}

export function InstalledPackActions({ packId, subjectId, name, active, canRollback = false }) {
  const { busy, error, run } = useAction();
  const [retainProgress, setRetainProgress] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const doRemove = () => {
    run(
      () => api(`/api/packs/${packId}?retainProgress=${retainProgress ? "1" : "0"}`, { method: "DELETE" }),
      () => setConfirmRemove(false),
    );
  };

  const doRollback = () => {
    run(() => api(`/api/packs/${packId}`, { method: "POST", body: { action: "rollback" } }));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <Badge tone="emerald">Active subject</Badge>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => run(() => api("/api/subjects/active", { method: "POST", body: { subjectId } }))}>
            Activate
          </Button>
        )}
        <Link
          href={`/library/${packId}`}
          className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          Details & Notes
        </Link>
        <a
          href={`/api/packs/${packId}?format=mentiqpack`}
          download
          className="inline-flex items-center rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
        >
          Export .mentiqpack
        </a>
        <a
          href={`/api/packs/${packId}?format=json`}
          download
          className="inline-flex items-center rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
        >
          .json
        </a>
        {canRollback && (
          <Button variant="ghost" disabled={busy} onClick={doRollback} className="text-xs">
            Roll back
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={() => setConfirmRemove((v) => !v)} className="text-xs text-[var(--accent-crimson)]">
          Uninstall
        </Button>
      </div>

      {confirmRemove && (
        <div className="rounded-lg border border-[var(--accent-crimson)]/40 bg-[var(--accent-crimson-soft)] p-3 text-xs">
          <p className="font-semibold text-[var(--text-primary)]">Uninstall {name}?</p>
          <p className="mt-0.5 text-[var(--text-secondary)]">Your personal notes and uploaded files always stay safe in Knowledge.</p>
          <label className="mt-2 flex items-center gap-2 text-[var(--text-primary)]">
            <input type="checkbox" checked={retainProgress} onChange={(e) => setRetainProgress(e.target.checked)} />
            Keep my mastery & review progress in case I reinstall later
          </label>
          <div className="mt-2.5 flex gap-2">
            <Button variant="danger" disabled={busy} onClick={doRemove} className="px-3 py-1 text-xs">
              Confirm uninstall
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmRemove(false)} className="px-3 py-1 text-xs">
              Cancel
            </Button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-xs text-[var(--accent-crimson)]">{error}</p>}
    </div>
  );
}

export function ImportPackForm({ installedPacks = [] }) {
  const { busy, error, run } = useAction();
  const [summary, setSummary] = useState("");
  const [updatePackId, setUpdatePackId] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!data.get("file")?.size) return;
    if (updatePackId) {
      data.set("mode", "update");
      data.set("packId", updatePackId);
    }
    setSummary("");
    run(
      async () => {
        const response = await fetch("/api/packs/import", { method: "POST", body: data });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "The pack couldn't be installed.");
        return body;
      },
      (res) => {
        form.reset();
        const sigNote =
          res?.signature?.status === "verified_trusted"
            ? ` · Signature verified (${res.signature.keyId})`
            : res?.signature?.status === "signed_author"
              ? ` · Signed by author key (${res.signature.keyId})`
              : "";
        if (res?.summary) {
          setSummary(
            `Updated from v${res.summary.fromVersion} to v${res.summary.toVersion} (${res.summary.preservedProgressCount} mastery records preserved)${sigNote}.`,
          );
        } else {
          setSummary(`Pack validated and installed${sigNote}.`);
        }
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <input
        type="file"
        name="file"
        accept=".json,.mentiqpack,application/json,application/zip"
        required
        className="block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-lg file:border file:border-[var(--border-strong)] file:bg-[var(--bg-subtle)] file:px-3 file:py-1.5 file:font-medium file:text-[var(--text-primary)]"
      />
      {installedPacks.length > 0 && (
        <label className="block text-xs text-[var(--text-muted)]">
          Mode
          <select
            value={updatePackId}
            onChange={(e) => setUpdatePackId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value="">Install as new pack</option>
            {installedPacks.map((p) => (
              <option key={p.packId} value={p.packId}>
                Update existing: {p.name} (v{p.version}) — preserves progress
              </option>
            ))}
          </select>
        </label>
      )}
      <Button type="submit" variant="secondary" disabled={busy}>
        {busy ? "Validating & staging…" : updatePackId ? "Update from file" : "Install from file"}
      </Button>
      {error && <Notice tone="rose">{error}</Notice>}
      {summary && <Notice tone="emerald">{summary}</Notice>}
    </form>
  );
}

export function OnlineCatalog({ offlineMode = false, cachedPacks = [] }) {
  const [state, setState] = useState({ loading: false, packs: null, error: "" });
  const abortRef = useRef(null);

  const load = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ loading: true, packs: null, error: "" });
    try {
      const response = await fetch("/api/packs/catalog", { signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load online catalogue.");
      setState({ loading: false, packs: data.packs ?? [], error: "" });
    } catch (e) {
      if (e.name === "AbortError") {
        setState({ loading: false, packs: null, error: "Catalogue sync cancelled." });
      } else {
        setState({ loading: false, packs: null, error: e.message });
      }
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
  };

  const displayList = state.packs ?? cachedPacks;

  return (
    <div className="space-y-3">
      {offlineMode ? (
        <Notice tone="amber" title="Offline Mode active">
          Network requests are disabled. Showing locally cached catalogue only. Change this in Settings if you want to sync online packs.
        </Notice>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={load} disabled={state.loading}>
            {state.loading ? "Fetching catalogue…" : state.packs ? "Refresh online catalogue" : "Check online catalogue"}
          </Button>
          {state.loading && (
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          )}
        </div>
      )}

      {state.error && <Notice tone="rose">{state.error}</Notice>}

      {displayList.length > 0 && (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {displayList.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {p.name} <span className="text-xs font-normal text-[var(--text-muted)]">v{p.version}</span>
                  </p>
                  <Badge tone={p.reviewStatus === "official" ? "emerald" : "slate"}>{p.reviewStatus || "community"}</Badge>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {[p.label, p.counts?.questions && `${p.counts.questions} questions`, p.bytes && `${Math.max(1, Math.round(p.bytes / 1024))} KB`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {p.installedVersion === p.version ? (
                <Badge tone="emerald">Installed</Badge>
              ) : p.installedVersion ? (
                <Badge tone="amber">Installed v{p.installedVersion}</Badge>
              ) : !offlineMode ? (
                <InstallButton packId={p.id} from="catalogue" label="Download & install" />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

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
      <Button disabled={busy} onClick={go}>
        {busy ? "Opening…" : label}
      </Button>
      {error && <p role="alert" className="mt-2 text-xs text-[var(--accent-crimson)]">{error}</p>}
    </div>
  );
}

export function TrustedKeyManager({ initialKeys = [] }) {
  const [keys, setKeys] = useState(initialKeys);
  const [label, setLabel] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const addKey = async (e) => {
    e.preventDefault();
    if (!publicKey.trim()) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const added = await api("/api/packs/trusted-keys", {
        method: "POST",
        body: { publicKey: publicKey.trim(), label: label.trim() || "Custom Publisher" },
      });
      setKeys((prev) => [...prev.filter((k) => k.keyId !== added.keyId), added]);
      setLabel("");
      setPublicKey("");
      setStatus(`Pinned Ed25519 key ${added.keyId}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeKey = async (keyId) => {
    setBusy(true);
    setError("");
    try {
      await api(`/api/packs/trusted-keys?keyId=${encodeURIComponent(keyId)}`, { method: "DELETE" });
      setKeys((prev) => prev.filter((k) => k.keyId !== keyId));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {keys.length > 0 ? (
        <ul className="space-y-2 text-xs">
          {keys.map((k) => (
            <li key={k.keyId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">{k.label || "Trusted Key"}</span>
                <span className="ml-2 font-mono text-[var(--text-muted)]">keyId: {k.keyId}</span>
              </div>
              {k.builtin ? (
                <Badge tone="emerald">Built-in</Badge>
              ) : (
                <button type="button" disabled={busy} onClick={() => removeKey(k.keyId)} className="font-medium text-[var(--accent-crimson)] hover:underline">
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">
          No custom Ed25519 publisher keys pinned yet. Signed <code>.mentiqpack</code> archives still verify signature integrity automatically.
        </p>
      )}

      <form onSubmit={addKey} className="grid gap-2 text-xs sm:grid-cols-[180px_1fr_auto]">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Publisher name"
          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
        />
        <input
          value={publicKey}
          onChange={(e) => setPublicKey(e.target.value)}
          placeholder="Paste -----BEGIN PUBLIC KEY----- PEM…"
          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono"
        />
        <Button type="submit" variant="secondary" disabled={busy} className="px-3 py-1.5 text-xs">
          Pin key
        </Button>
      </form>
      {error && <p role="alert" className="text-xs text-[var(--accent-crimson)]">{error}</p>}
      {status && <p className="text-xs text-[var(--accent-forest)]">{status}</p>}
    </div>
  );
}
