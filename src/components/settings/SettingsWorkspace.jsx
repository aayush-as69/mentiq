"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { cn } from "@/lib/format";

const fmtBytes = (n) => {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let val = n;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
};

export function SettingsWorkspace({
  initialSettings,
  hasCloudApiKey: initialHasKey,
  secretProtection = null,
  storage,
  profile: initialProfile,
  userName,
  initialBackups = [],
}) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [hasKey, setHasKey] = useState(initialHasKey);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [profileForm, setProfileForm] = useState({
    name: userName || "Student",
    studyLevel: initialProfile?.studyLevel || "university",
    university: initialProfile?.university || "",
    board: initialProfile?.board || "",
    programme: initialProfile?.programme || "",
    branch: initialProfile?.branch || "",
    semester: initialProfile?.semester || "",
    dailyMinutes: initialProfile?.dailyMinutes ?? 45,
    targetScore: initialProfile?.targetScore ?? "",
  });

  const [backups, setBackups] = useState(initialBackups);
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreTargetFile, setRestoreTargetFile] = useState("");
  const [restoreUploadFile, setRestoreUploadFile] = useState(null);
  const [consistency, setConsistency] = useState(null);
  const [probeResult, setProbeResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const desktopBridge = useSyncExternalStore(
    () => () => {},
    () => (typeof window !== "undefined" && window.mentiqDesktop?.isDesktop ? window.mentiqDesktop : null),
    () => null,
  );

  const applyThemeDom = (next) => {
    document.documentElement.dataset.theme = next.theme;
    document.documentElement.dataset.fontScale = next.fontScale;
    document.documentElement.dataset.reducedMotion = String(Boolean(next.reducedMotion));
  };

  const saveSettings = async (patch, msgText = "Settings updated locally.") => {
    setBusy(true);
    setErrMsg("");
    setStatusMsg("");
    try {
      const res = await api("/api/settings", { method: "PATCH", body: patch });
      setSettings(res.settings);
      setHasKey(res.hasCloudApiKey);
      applyThemeDom(res.settings);
      setStatusMsg(msgText);
      router.refresh();
    } catch (e) {
      setErrMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg("");
    setStatusMsg("");
    try {
      await api("/api/profile", { method: "PATCH", body: profileForm });
      setStatusMsg("Academic profile saved locally.");
      router.refresh();
    } catch (e2) {
      setErrMsg(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const testAi = async () => {
    setBusy(true);
    setProbeResult(null);
    try {
      const res = await api("/api/tutor/probe", { method: "POST" });
      setProbeResult(res);
    } catch (e) {
      setProbeResult({ ok: false, message: e.message });
    } finally {
      setBusy(false);
    }
  };

  const createBackup = async () => {
    setBusy(true);
    setErrMsg("");
    try {
      await api("/api/backup", { method: "POST", body: { reason: "manual" } });
      const { backups: list } = await api("/api/backup");
      setBackups(list);
      setStatusMsg("Created verified local workspace backup snapshot (secrets excluded).");
    } catch (e) {
      setErrMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const runCheck = async () => {
    setBusy(true);
    try {
      const res = await api("/api/backup?check=1");
      setConsistency(res);
    } finally {
      setBusy(false);
    }
  };

  const previewLocalBackup = async (fileName) => {
    setBusy(true);
    setErrMsg("");
    setRestorePreview(null);
    try {
      const res = await api("/api/backup/restore?preview=1", { method: "POST", body: { fileName } });
      setRestorePreview(res.workspaceSummary);
      setRestoreTargetFile(fileName);
      setRestoreUploadFile(null);
    } catch (e) {
      setErrMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const previewUploadedBackup = async (e) => {
    e.preventDefault();
    if (!restoreUploadFile) return;
    setBusy(true);
    setErrMsg("");
    setRestorePreview(null);
    try {
      const fd = new FormData();
      fd.append("file", restoreUploadFile);
      const res = await fetch("/api/backup/restore?preview=1", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid backup archive.");
      setRestorePreview(data.workspaceSummary);
      setRestoreTargetFile("");
    } catch (e2) {
      setErrMsg(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const executeRestore = async () => {
    setBusy(true);
    setErrMsg("");
    try {
      if (restoreTargetFile) {
        await api("/api/backup/restore", { method: "POST", body: { fileName: restoreTargetFile } });
      } else if (restoreUploadFile) {
        const fd = new FormData();
        fd.append("file", restoreUploadFile);
        const res = await fetch("/api/backup/restore", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Restore failed.");
      }
      setRestorePreview(null);
      setStatusMsg("Workspace restored cleanly from verified backup snapshot.");
      router.refresh();
    } catch (e) {
      setErrMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && <Notice tone="sage">{statusMsg}</Notice>}
      {errMsg && <Notice tone="crimson">{errMsg}</Notice>}

      {/* Privacy & Network Controls */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">Privacy &amp; Data Sovereignty</p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold text-[var(--text-primary)]">Offline Mode &amp; Local Footprint</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Zero accounts, zero telemetry, zero advertising. All study packs, notes, uploaded PDFs, and learner models stay on this machine.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={settings.offlineMode ? "primary" : "secondary"}
              disabled={busy}
              onClick={() =>
                saveSettings(
                  { offlineMode: !settings.offlineMode },
                  !settings.offlineMode
                    ? "Strict Offline Mode enabled: external catalogue & cloud AI calls blocked."
                    : "Offline Mode disabled: optional catalogue downloads or BYOK cloud AI allowed when requested.",
                )
              }
            >
              {settings.offlineMode ? "Strict Offline Mode: ON" : "Strict Offline Mode: OFF"}
            </Button>
            <Button
              type="button"
              variant={settings.security?.requireSignedPacks ? "primary" : "secondary"}
              disabled={busy}
              onClick={() =>
                saveSettings(
                  { security: { requireSignedPacks: !settings.security?.requireSignedPacks } },
                  !settings.security?.requireSignedPacks
                    ? "Strict Signature Policy enabled: external downloads/imports require a pinned Ed25519 publisher signature."
                    : "Strict Signature Policy disabled: signed and unsigned personal packs allowed.",
                )
              }
            >
              {settings.security?.requireSignedPacks ? "Signed Packs Required: ON" : "Signed Packs Required: OFF"}
            </Button>
          </div>
        </div>

        <dl className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[var(--text-muted)]">Data directory</dt>
            <dd className="mt-0.5 break-all font-mono font-medium text-[var(--text-primary)]">{storage.root}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Total disk usage</dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">{fmtBytes(storage.totalBytes)}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">External requests</dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
              {settings.offlineMode ? "Strictly blocked" : "Manual opt-in only"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Telemetry &amp; ads</dt>
            <dd className="mt-0.5 font-semibold text-[var(--accent-forest)]">None (0 bytes sent)</dd>
          </div>
        </dl>
        {secretProtection && (
          <p className="text-xs text-[var(--text-muted)]">
            Credential Vault: <span className="font-medium text-[var(--text-primary)]">{secretProtection.mechanism}</span> ({secretProtection.fileMode})
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
          {[
            ["Database", storage.databaseBytes],
            ["Installed packs", storage.packsBytes],
            ["Notes & files", storage.libraryBytes],
            ["Backups", storage.backupsBytes],
            ["Local logs", storage.logsBytes],
          ].map(([label, bytes]) => (
            <div key={label} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
              <span className="block text-[var(--text-muted)]">{label}</span>
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">{fmtBytes(bytes)}</span>
            </div>
          ))}
        </div>

        {desktopBridge && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent-forest)]/30 bg-[var(--bg-paper)] p-3 text-xs">
            <span className="font-medium text-[var(--text-primary)]">Desktop App Integration ({desktopBridge.platform})</span>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" className="py-1 text-xs" onClick={() => desktopBridge.openDataFolder()}>
                Open data folder
              </Button>
              <Button type="button" variant="secondary" className="py-1 text-xs" onClick={() => desktopBridge.pickPackFile()}>
                Import .mentiqpack via OS dialog
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Appearance, Accessibility & Study Defaults */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Appearance &amp; Reading Accessibility</h2>
          <div className="flex flex-wrap gap-2">
            {["light", "dark"].map((theme) => (
              <button
                key={theme}
                type="button"
                onClick={() => saveSettings({ theme })}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-medium capitalize",
                  settings.theme === theme
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)]",
                )}
              >
                {theme === "light" ? "Editorial Paper (Light)" : "Slate Night (Dark)"}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-[var(--text-secondary)]">Reading font scale:</span>
            {["sm", "md", "lg"].map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => saveSettings({ fontScale: sc })}
                className={cn(
                  "rounded border px-2.5 py-1 uppercase",
                  settings.fontScale === sc
                    ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-semibold"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)]",
                )}
              >
                {sc}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-1.5 text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={Boolean(settings.reducedMotion)}
                onChange={(e) => saveSettings({ reducedMotion: e.target.checked })}
              />
              Reduced motion
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <label className="text-[var(--text-secondary)]">
              FSRS daily new cards
              <input
                type="number"
                min={1}
                max={200}
                value={settings.revision?.dailyNewLimit ?? 10}
                onChange={(e) => saveSettings({ revision: { dailyNewLimit: Number(e.target.value) } })}
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="text-[var(--text-secondary)]">
              FSRS daily review cap
              <input
                type="number"
                min={5}
                max={500}
                value={settings.revision?.dailyReviewLimit ?? 50}
                onChange={(e) => saveSettings({ revision: { dailyReviewLimit: Number(e.target.value) } })}
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
              />
            </label>
          </div>
        </Card>

        {/* Academic Profile */}
        <Card>
          <form onSubmit={saveProfile} className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Academic Profile</h2>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <label className="text-[var(--text-secondary)]">
                Display name
                <input
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="text-[var(--text-secondary)]">
                Study track
                <select
                  value={profileForm.studyLevel}
                  onChange={(e) => setProfileForm({ ...profileForm, studyLevel: e.target.value })}
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                >
                  <option value="school">School / Board</option>
                  <option value="university">University / Degree</option>
                  <option value="competitive">Competitive Exam</option>
                  <option value="independent">Independent Learning</option>
                </select>
              </label>
              <label className="text-[var(--text-secondary)]">
                University or Board
                <input
                  value={profileForm.studyLevel === "school" ? profileForm.board : profileForm.university}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      ...(profileForm.studyLevel === "school" ? { board: e.target.value } : { university: e.target.value }),
                    })
                  }
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="text-[var(--text-secondary)]">
                Programme / Branch
                <input
                  value={profileForm.programme}
                  onChange={(e) => setProfileForm({ ...profileForm, programme: e.target.value })}
                  placeholder="e.g. B.Tech CSE"
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="text-[var(--text-secondary)]">
                Daily study budget (min)
                <input
                  type="number"
                  min={10}
                  max={480}
                  value={profileForm.dailyMinutes}
                  onChange={(e) => setProfileForm({ ...profileForm, dailyMinutes: Number(e.target.value) })}
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="text-[var(--text-secondary)]">
                Exam target (%)
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={profileForm.targetScore}
                  onChange={(e) => setProfileForm({ ...profileForm, targetScore: e.target.value })}
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                />
              </label>
            </div>
            <Button type="submit" disabled={busy}>
              Save profile
            </Button>
          </form>
        </Card>
      </div>

      {/* 3-Level AI Provider Configuration */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Optional AI Tutor Configuration</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              API secrets are saved separately in `.secrets.json` (never exported in portable backups or logs). Cloud AI is off by default.
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={testAi} disabled={busy} className="py-1.5 text-xs">
            Test AI connection
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            ["offline", "Level 1: Offline Retrieval Only"],
            ["local", "Level 2: Local AI (Ollama / llama.cpp)"],
            ["cloud", "Level 3: Bring-Your-Own-Key Cloud AI"],
          ].map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => saveSettings({ ai: { mode: m } })}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium",
                settings.ai?.mode === m
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-paper)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {settings.ai?.mode === "local" && (
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <label className="text-[var(--text-secondary)]">
              Local inference endpoint
              <input
                defaultValue={settings.ai.localEndpoint}
                onBlur={(e) => saveSettings({ ai: { localEndpoint: e.target.value } })}
                placeholder="http://127.0.0.1:11434"
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
            <label className="text-[var(--text-secondary)]">
              Local model tag
              <input
                defaultValue={settings.ai.localModel}
                onBlur={(e) => saveSettings({ ai: { localModel: e.target.value } })}
                placeholder="e.g. llama3.2 or qwen2.5:7b"
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
          </div>
        )}

        {settings.ai?.mode === "cloud" && (
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <label className="text-[var(--text-secondary)]">
              Cloud provider
              <select
                value={settings.ai.cloudProvider}
                onChange={(e) => saveSettings({ ai: { cloudProvider: e.target.value } })}
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
              >
                <option value="none">None selected</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="compatible">OpenAI-compatible endpoint</option>
              </select>
            </label>
            <label className="text-[var(--text-secondary)]">
              Model ID
              <input
                defaultValue={settings.ai.cloudModel}
                onBlur={(e) => saveSettings({ ai: { cloudModel: e.target.value } })}
                placeholder="e.g. gemini-2.0-flash"
                className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
            <div className="space-y-1">
              <label className="text-[var(--text-secondary)]">
                API key ({hasKey ? "stored locally" : "not set"})
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Paste API key to store locally"
                  className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="flex gap-2">
                {apiKeyInput.trim() && (
                  <Button
                    type="button"
                    onClick={() => {
                      saveSettings({ ai: { cloudApiKey: apiKeyInput.trim() } }, "API key saved to local .secrets.json.");
                      setApiKeyInput("");
                    }}
                    className="py-1 text-xs"
                  >
                    Save key
                  </Button>
                )}
                {hasKey && (
                  <button
                    type="button"
                    onClick={() => saveSettings({ ai: { clearApiKey: true } }, "API key removed.")}
                    className="text-xs text-[var(--accent-crimson)] hover:underline"
                  >
                    Clear stored key
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {probeResult && (
          <Notice tone={probeResult.ok ? "sage" : "ochre"}>
            {probeResult.message}
          </Notice>
        )}
      </Card>

      {/* Backup, Recovery & Integrity */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Backup, Restore &amp; Portable Data Export</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Full workspace backups package installed packs, notes, documents, learning history, mistakes, flashcards, planner events, and Studio projects (excluding secrets).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={createBackup} disabled={busy}>
              Create backup snapshot
            </Button>
            <Button type="button" variant="secondary" onClick={runCheck} disabled={busy}>
              Check database integrity
            </Button>
            <a
              href="/api/backup?portable=1"
              download
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
            >
              Export Markdown + Files (.zip)
            </a>
          </div>
        </div>

        {consistency && (
          <Notice tone={consistency.ok ? "sage" : "crimson"} title={consistency.ok ? "Integrity verified" : "Issues detected"}>
            {consistency.ok
              ? `Database healthy · ${consistency.installedPacksCount} packs · ${consistency.uploadedFilesChecked} uploaded documents verified on disk.`
              : consistency.issues.join(" ")}
          </Notice>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Saved local backups ({backups.length})
            </p>
            {backups.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No snapshots created yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)]">
                {backups.map((b) => (
                  <li key={b.fileName} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-xs">
                    <div>
                      <span className="font-mono font-medium text-[var(--text-primary)]">{b.fileName}</span>
                      <span className="ml-2 text-[var(--text-muted)]">{fmtBytes(b.sizeBytes)}</span>
                      <Badge className="ml-2" tone={b.verified ? "sage" : "crimson"}>
                        {b.verified ? "Verified" : "Corrupt"}
                      </Badge>
                    </div>
                    <div className="flex gap-2">
                      <a href={`/api/backup?file=${encodeURIComponent(b.fileName)}`} download className="text-[var(--accent-forest)] underline">
                        Download
                      </a>
                      <button type="button" onClick={() => previewLocalBackup(b.fileName)} className="font-semibold text-[var(--text-primary)] hover:underline">
                        Preview restore
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form onSubmit={previewUploadedBackup} className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">Restore from external backup .zip</p>
            <input
              type="file"
              accept=".zip"
              onChange={(e) => setRestoreUploadFile(e.target.files?.[0] || null)}
              className="block w-full text-xs"
            />
            <Button type="submit" variant="secondary" disabled={busy || !restoreUploadFile} className="py-1 text-xs">
              Verify &amp; preview uploaded archive
            </Button>
          </form>
        </div>

        {restorePreview && (
          <Notice tone="ochre" title="Restore preview verified — review before confirming">
            <div className="space-y-2 text-xs">
              <p>
                Backup timestamp: <strong>{restorePreview.exportedAt}</strong> · Student: <strong>{restorePreview.userName}</strong> · Packs:{" "}
                <strong>{restorePreview.packs.map((p) => `${p.packId} v${p.version}`).join(", ") || "none"}</strong>
              </p>
              <p>
                Notes &amp; files: {restorePreview.notesCount} · Attempts: {restorePreview.attemptsCount} · Mistakes: {restorePreview.mistakesCount} · Flashcards:{" "}
                {restorePreview.flashcardsCount} · Studio packs: {restorePreview.studioCount}
              </p>
              <p className="font-semibold text-[var(--accent-crimson)]">
                Warning: Restoring replaces your current student progress, notes, and planner events with this snapshot (your host `.secrets.json` API key is untouched).
              </p>
              <div className="flex gap-2 pt-1">
                <Button type="button" onClick={executeRestore} disabled={busy} className="py-1.5 text-xs">
                  Confirm full workspace restore
                </Button>
                <Button type="button" variant="ghost" onClick={() => setRestorePreview(null)} className="py-1.5 text-xs">
                  Cancel
                </Button>
              </div>
            </div>
          </Notice>
        )}
      </Card>
    </div>
  );
}
