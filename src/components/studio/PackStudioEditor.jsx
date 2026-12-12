"use client";

import { useState } from "react";
import { Markdown } from "@/components/library/Markdown";
import { Badge, Button, Card, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { DIFFICULTY_LABELS, TYPE_LABELS, cn } from "@/lib/format";

const TABS = [
  ["meta", "1. Metadata"],
  ["units", "2. Units"],
  ["concepts", "3. Concept Graph"],
  ["notes", "4. Notes & Links"],
  ["questions", "5. Questions & Misconceptions"],
  ["exam", "6. Flashcards, Exam & Overlay"],
  ["publish", "7. Validate & Export"],
];

const LICENCES = ["CC-BY-4.0", "CC-BY-SA-4.0", "CC0-1.0", "MIT", "Apache-2.0"];
const QUESTION_TYPES = ["mcq", "multiple_select", "true_false", "numerical", "short_answer", "fill_blank", "ordering", "matching", "code_tracing", "algorithm_analysis"];

const slugify = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || `id-${Date.now()}`;

export function PackStudioEditor({ initialProjects, sourceCatalog = [], overlays = [], initialSigningInfo = null }) {
  const [projects, setProjects] = useState(initialProjects);
  const [signingInfo, setSigningInfo] = useState(initialSigningInfo ?? { configured: false, keyId: null, publicKey: null });
  const [selectedId, setSelectedId] = useState(initialProjects[0]?.id ?? null);
  const [draft, setDraft] = useState(() => (initialProjects[0] ? structuredClone(initialProjects[0].content) : null));
  const [report, setReport] = useState(() => initialProjects[0]?.validationReport ?? { valid: true, errors: [], warnings: [] });
  const [history, setHistory] = useState(() => initialProjects[0]?.history ?? []);
  const [tab, setTab] = useState("meta");
  const [previewStudent, setPreviewStudent] = useState(false);

  // New project wizard state
  const [wizardTitle, setWizardTitle] = useState("");
  const [wizardSubject, setWizardSubject] = useState("");
  const [wizardForkId, setWizardForkId] = useState(sourceCatalog[0]?.id ?? "class10-physics");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Selected entity indices inside editors
  const [activeConceptIdx, setActiveConceptIdx] = useState(0);
  const [activeNoteIdx, setActiveNoteIdx] = useState(0);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);

  const selectProject = (proj) => {
    setSelectedId(proj.id);
    setDraft(structuredClone(proj.content));
    setReport(proj.validationReport ?? { valid: true, errors: [], warnings: [] });
    setHistory(proj.history ?? []);
    setActiveConceptIdx(0);
    setActiveNoteIdx(0);
    setActiveQuestionIdx(0);
    setMsg("");
    setErr("");
  };

  const syncAfterMutation = (updated) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setDraft(structuredClone(updated.content));
    setReport(updated.validationReport ?? { valid: true, errors: [], warnings: [] });
    setHistory(updated.history ?? []);
  };

  const createBlank = async (e) => {
    e.preventDefault();
    if (!wizardSubject.trim()) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const created = await api("/api/studio", {
        method: "POST",
        body: {
          action: "create",
          mode: "blank",
          title: wizardTitle.trim() || `${wizardSubject.trim()} Study Pack`,
          subjectName: wizardSubject.trim(),
        },
      });
      setProjects((prev) => [created, ...prev]);
      selectProject(created);
      setWizardTitle("");
      setWizardSubject("");
      setMsg("Created starter pack project.");
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const forkPack = async () => {
    if (!wizardForkId) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const created = await api("/api/studio", {
        method: "POST",
        body: { action: "create", mode: "fork", sourcePackId: wizardForkId },
      });
      setProjects((prev) => [created, ...prev]);
      selectProject(created);
      setMsg(`Forked "${wizardForkId}" into an isolated personal copy preserving original provenance.`);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = async (note = "Updated in Studio") => {
    if (!selectedId || !draft) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const updated = await api("/api/studio", {
        method: "POST",
        body: { action: "save", id: selectedId, content: draft, note },
      });
      syncAfterMutation(updated);
      setMsg("Draft saved & validation updated.");
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const bumpVersion = async (part) => {
    if (!selectedId || !draft) return;
    setBusy(true);
    setErr("");
    try {
      // Save current content first cleanly, then bump
      await api("/api/studio", { method: "POST", body: { action: "save", id: selectedId, content: draft, note: "Pre-bump save" } });
      const updated = await api("/api/studio", { method: "POST", body: { action: "bump", id: selectedId, part } });
      syncAfterMutation(updated);
      setMsg(`Version bumped to v${updated.version}.`);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const applyOverlay = async (ov) => {
    if (!selectedId) return;
    setBusy(true);
    setErr("");
    try {
      await api("/api/studio", { method: "POST", body: { action: "save", id: selectedId, content: draft, note: "Save before overlay" } });
      const updated = await api("/api/studio", { method: "POST", body: { action: "overlay", id: selectedId, overlay: ov } });
      syncAfterMutation(updated);
      setMsg(`Applied overlay profile: ${ov.name}.`);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const installToLibrary = async () => {
    if (!selectedId || !draft) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      await api("/api/studio", { method: "POST", body: { action: "save", id: selectedId, content: draft, note: "Pre-install save" } });
      await api("/api/studio", { method: "POST", body: { action: "install", id: selectedId } });
      setMsg(`Installed "${draft.name}" into your local library as a Personal study pack!`);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const removeProject = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      await api(`/api/studio?id=${selectedId}`, { method: "DELETE" });
      const rest = projects.filter((p) => p.id !== selectedId);
      setProjects(rest);
      if (rest[0]) selectProject(rest[0]);
      else {
        setSelectedId(null);
        setDraft(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const currentConcept = draft?.concepts?.[activeConceptIdx] ?? null;
  const currentNote = draft?.notes?.[activeNoteIdx] ?? null;
  const currentQuestion = draft?.questions?.[activeQuestionIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* Creation / Project Bar */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Your Studio Projects ({projects.length})</h2>
            {draft && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => saveDraft()} disabled={busy} className="py-1.5 text-xs">
                  Save &amp; validate
                </Button>
                <Button type="button" variant="secondary" onClick={installToLibrary} disabled={busy} className="py-1.5 text-xs">
                  Install personal copy
                </Button>
                <a
                  href={`/api/studio/export?id=${selectedId}&format=mentiqpack`}
                  download
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
                >
                  Export .mentiqpack
                </a>
              </div>
            )}
          </div>

          {projects.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectProject(p)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium",
                    selectedId === p.id
                      ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-primary)]",
                  )}
                >
                  {p.title} (v{p.version})
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Start new or clone pack</p>
          <form onSubmit={createBlank} className="flex gap-2">
            <input
              value={wizardSubject}
              onChange={(e) => setWizardSubject(e.target.value)}
              placeholder="New subject (e.g. Operating Systems)"
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            />
            <Button type="submit" disabled={busy || !wizardSubject.trim()} className="py-1.5 text-xs">
              + Blank
            </Button>
          </form>
          {sourceCatalog.length > 0 && (
            <div className="flex gap-2">
              <select
                value={wizardForkId}
                onChange={(e) => setWizardForkId(e.target.value)}
                aria-label="Fork source pack"
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {sourceCatalog.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Button type="button" variant="secondary" onClick={forkPack} disabled={busy} className="py-1.5 text-xs">
                Fork copy
              </Button>
            </div>
          )}
        </Card>
      </div>

      {msg && <Notice tone="sage">{msg}</Notice>}
      {err && <Notice tone="crimson">{err}</Notice>}

      {!draft ? (
        <Card className="p-8 text-center">
          <h3 className="font-serif text-xl font-semibold">No Studio project open</h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Create a blank study pack above or fork an existing subject pack to edit units, concept prerequisite graphs, notes, questions, and exams cleanly.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                    tab === id
                      ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Badge tone={report.valid ? "sage" : "crimson"}>
              {report.valid ? "✓ Schema & DAG Valid" : `✕ ${report.errors?.length || 1} Validation Error(s)`}
            </Badge>
          </div>

          {/* 1. Metadata */}
          {tab === "meta" && (
            <Card className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Pack title
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Subject name
                <input
                  value={draft.subject?.name ?? ""}
                  onChange={(e) => setDraft({ ...draft, subject: { ...draft.subject, name: e.target.value } })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Author
                <input
                  value={draft.author}
                  onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Licence
                <select
                  value={draft.licence}
                  onChange={(e) => setDraft({ ...draft, licence: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  {LICENCES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                University / Board
                <input
                  value={draft.audience?.university || draft.audience?.board || ""}
                  onChange={(e) => setDraft({ ...draft, audience: { ...draft.audience, university: e.target.value } })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Curriculum description
                <input
                  value={draft.subject?.curriculum ?? ""}
                  onChange={(e) => setDraft({ ...draft, subject: { ...draft.subject, curriculum: e.target.value } })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
                Pack description
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-sm text-[var(--text-primary)]"
                />
              </label>
            </Card>
          )}

          {/* 2. Units */}
          {tab === "units" && (
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-semibold">Syllabus Units ({draft.chapters.length})</h3>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const n = draft.chapters.length + 1;
                    setDraft({
                      ...draft,
                      chapters: [
                        ...draft.chapters,
                        { slug: slugify(`${draft.id}-u${n}`), name: `Unit ${n}`, description: "Unit focus", estimatedMinutes: 60 },
                      ],
                    });
                  }}
                  className="py-1 text-xs"
                >
                  + Add unit
                </Button>
              </div>
              <ul className="space-y-3">
                {draft.chapters.map((ch, idx) => (
                  <li key={ch.slug} className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 sm:grid-cols-3">
                    <input
                      value={ch.name}
                      onChange={(e) => {
                        const chapters = [...draft.chapters];
                        chapters[idx] = { ...ch, name: e.target.value };
                        setDraft({ ...draft, chapters });
                      }}
                      aria-label={`Unit ${idx + 1} name`}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm font-medium"
                    />
                    <input
                      value={ch.description}
                      onChange={(e) => {
                        const chapters = [...draft.chapters];
                        chapters[idx] = { ...ch, description: e.target.value };
                        setDraft({ ...draft, chapters });
                      }}
                      aria-label={`Unit ${idx + 1} description`}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* 3. Concept Graph */}
          {tab === "concepts" && (
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-semibold">Concepts ({draft.concepts.length})</h3>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const n = draft.concepts.length + 1;
                      const unit = draft.chapters[0]?.slug ?? "";
                      const next = {
                        slug: slugify(`${draft.id}-c${n}`),
                        chapter: unit,
                        topic: "Core",
                        name: `New Concept ${n}`,
                        d: 1,
                        summary: "Concise concept definition.",
                        ideas: ["Key point 1"],
                        formulas: [],
                        prereq: [],
                        related: [],
                        subs: [],
                        kw: ["concept"],
                      };
                      setDraft({ ...draft, concepts: [...draft.concepts, next] });
                      setActiveConceptIdx(draft.concepts.length);
                    }}
                    className="py-1 text-xs"
                  >
                    + Add
                  </Button>
                </div>
                <ul className="max-h-96 space-y-1 overflow-y-auto text-xs">
                  {draft.concepts.map((c, idx) => (
                    <li key={c.slug}>
                      <button
                        type="button"
                        onClick={() => setActiveConceptIdx(idx)}
                        className={cn(
                          "w-full rounded-lg px-2.5 py-2 text-left font-medium",
                          activeConceptIdx === idx ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]" : "hover:bg-[var(--bg-subtle)]",
                        )}
                      >
                        {c.name} <span className="opacity-70">({c.prereq?.length || 0} prereq)</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="lg:col-span-2 space-y-3">
                {currentConcept ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
                        Concept name
                        <input
                          value={currentConcept.name}
                          onChange={(e) => {
                            const concepts = [...draft.concepts];
                            concepts[activeConceptIdx] = { ...currentConcept, name: e.target.value };
                            setDraft({ ...draft, concepts });
                          }}
                          className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                        />
                      </label>
                      <label className="text-xs font-medium text-[var(--text-secondary)]">
                        Difficulty
                        <select
                          value={currentConcept.d}
                          onChange={(e) => {
                            const concepts = [...draft.concepts];
                            concepts[activeConceptIdx] = { ...currentConcept, d: Number(e.target.value) };
                            setDraft({ ...draft, concepts });
                          }}
                          className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                        >
                          {[1, 2, 3, 4].map((d) => (
                            <option key={d} value={d}>
                              {DIFFICULTY_LABELS[d]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      Unit
                      <select
                        value={currentConcept.chapter}
                        onChange={(e) => {
                          const concepts = [...draft.concepts];
                          concepts[activeConceptIdx] = { ...currentConcept, chapter: e.target.value };
                          setDraft({ ...draft, concepts });
                        }}
                        className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                      >
                        {draft.chapters.map((ch) => (
                          <option key={ch.slug} value={ch.slug}>
                            {ch.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      Summary
                      <textarea
                        rows={2}
                        value={currentConcept.summary}
                        onChange={(e) => {
                          const concepts = [...draft.concepts];
                          concepts[activeConceptIdx] = { ...currentConcept, summary: e.target.value };
                          setDraft({ ...draft, concepts });
                        }}
                        className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2 text-sm"
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      Formulas / Complexity notes (one per line)
                      <textarea
                        rows={2}
                        value={(currentConcept.formulas ?? []).join("\n")}
                        onChange={(e) => {
                          const concepts = [...draft.concepts];
                          concepts[activeConceptIdx] = {
                            ...currentConcept,
                            formulas: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean),
                          };
                          setDraft({ ...draft, concepts });
                        }}
                        className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2 font-mono text-xs"
                      />
                    </label>
                    <div>
                      <p className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Prerequisites (click to connect DAG edges)</p>
                      <div className="flex flex-wrap gap-1.5">
                        {draft.concepts
                          .filter((other) => other.slug !== currentConcept.slug)
                          .map((other) => {
                            const activePrereq = (currentConcept.prereq ?? []).includes(other.slug);
                            return (
                              <button
                                key={other.slug}
                                type="button"
                                onClick={() => {
                                  const concepts = [...draft.concepts];
                                  const cur = currentConcept.prereq ?? [];
                                  const nextPre = activePrereq ? cur.filter((x) => x !== other.slug) : [...cur, other.slug];
                                  concepts[activeConceptIdx] = { ...currentConcept, prereq: nextPre };
                                  setDraft({ ...draft, concepts });
                                }}
                                className={cn(
                                  "rounded border px-2 py-1 text-xs",
                                  activePrereq
                                    ? "border-[var(--accent-forest)] bg-[var(--accent-sage-soft)] font-semibold"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)]",
                                )}
                              >
                                {other.name}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  </>
                ) : null}
              </Card>
            </div>
          )}

          {/* 4. Notes & Links + Live Student Preview */}
          {tab === "notes" && (
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-semibold">Study Notes ({draft.notes.length})</h3>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setDraft({
                        ...draft,
                        notes: [
                          ...draft.notes,
                          { concept: draft.concepts[0]?.slug, title: "New Study Note", markdown: "## Heading\n\nExplain clearly." },
                        ],
                      });
                      setActiveNoteIdx(draft.notes.length);
                    }}
                    className="py-1 text-xs"
                  >
                    + Add note
                  </Button>
                </div>
                <ul className="space-y-1 text-xs">
                  {draft.notes.map((n, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => setActiveNoteIdx(idx)}
                        className={cn(
                          "w-full rounded-lg px-2.5 py-2 text-left font-medium",
                          activeNoteIdx === idx ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]" : "hover:bg-[var(--bg-subtle)]",
                        )}
                      >
                        {n.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="lg:col-span-2 space-y-3">
                {currentNote ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={currentNote.title}
                        onChange={(e) => {
                          const notes = [...draft.notes];
                          notes[activeNoteIdx] = { ...currentNote, title: e.target.value };
                          setDraft({ ...draft, notes });
                        }}
                        className="flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm font-medium"
                      />
                      <Button type="button" variant="secondary" onClick={() => setPreviewStudent((v) => !v)} className="py-1 text-xs">
                        {previewStudent ? "Edit Markdown" : "Student Preview"}
                      </Button>
                    </div>
                    {previewStudent ? (
                      <div className="min-h-[220px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
                        <Markdown source={currentNote.markdown} />
                      </div>
                    ) : (
                      <textarea
                        rows={10}
                        value={currentNote.markdown}
                        onChange={(e) => {
                          const notes = [...draft.notes];
                          notes[activeNoteIdx] = { ...currentNote, markdown: e.target.value };
                          setDraft({ ...draft, notes });
                        }}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 font-mono text-xs"
                      />
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[var(--text-muted)]">Select or add a study note on the left.</p>
                )}
              </Card>
            </div>
          )}

          {/* 5. Questions & Misconceptions */}
          {tab === "questions" && (
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-semibold">Questions ({draft.questions.length})</h3>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const n = draft.questions.length + 1;
                      const cSlug = draft.concepts[0]?.slug ?? "";
                      setDraft({
                        ...draft,
                        questions: [
                          ...draft.questions,
                          {
                            code: `${draft.id.toUpperCase().replace(/[^A-Z0-9]/g, "")}-Q${n}`,
                            concept: cSlug,
                            d: 1,
                            type: "mcq",
                            prompt: "Write question stem here.",
                            options: [
                              { id: "A", text: "Option A" },
                              { id: "B", text: "Option B" },
                            ],
                            answer: "A",
                            explanation: "Explain clearly why option A is correct.",
                            hints: ["Think of the invariant."],
                            mis: [],
                            dm: {},
                            wp: [],
                            obj: "Assess concept understanding.",
                          },
                        ],
                      });
                      setActiveQuestionIdx(draft.questions.length);
                    }}
                    className="py-1 text-xs"
                  >
                    + Add question
                  </Button>
                </div>
                <ul className="max-h-96 space-y-1 overflow-y-auto text-xs">
                  {draft.questions.map((q, idx) => (
                    <li key={q.code}>
                      <button
                        type="button"
                        onClick={() => setActiveQuestionIdx(idx)}
                        className={cn(
                          "w-full truncate rounded-lg px-2.5 py-2 text-left font-medium",
                          activeQuestionIdx === idx ? "bg-[var(--accent-forest)] text-[var(--text-on-accent)]" : "hover:bg-[var(--bg-subtle)]",
                        )}
                      >
                        {q.code}: {q.prompt.slice(0, 32)}
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="lg:col-span-2 space-y-3">
                {currentQuestion ? (
                  <>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        value={currentQuestion.type}
                        onChange={(e) => {
                          const questions = [...draft.questions];
                          questions[activeQuestionIdx] = { ...currentQuestion, type: e.target.value };
                          setDraft({ ...draft, questions });
                        }}
                        aria-label="Question type"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs"
                      >
                        {QUESTION_TYPES.map((qt) => (
                          <option key={qt} value={qt}>
                            {TYPE_LABELS[qt] ?? qt}
                          </option>
                        ))}
                      </select>
                      <select
                        value={currentQuestion.concept}
                        onChange={(e) => {
                          const questions = [...draft.questions];
                          questions[activeQuestionIdx] = { ...currentQuestion, concept: e.target.value };
                          setDraft({ ...draft, questions });
                        }}
                        aria-label="Target concept"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs"
                      >
                        {draft.concepts.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        value={currentQuestion.answer}
                        onChange={(e) => {
                          const questions = [...draft.questions];
                          questions[activeQuestionIdx] = { ...currentQuestion, answer: e.target.value };
                          setDraft({ ...draft, questions });
                        }}
                        placeholder="Correct answer"
                        aria-label="Correct answer"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={currentQuestion.prompt}
                      onChange={(e) => {
                        const questions = [...draft.questions];
                        questions[activeQuestionIdx] = { ...currentQuestion, prompt: e.target.value };
                        setDraft({ ...draft, questions });
                      }}
                      placeholder="Question prompt"
                      className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={currentQuestion.explanation}
                      onChange={(e) => {
                        const questions = [...draft.questions];
                        questions[activeQuestionIdx] = { ...currentQuestion, explanation: e.target.value };
                        setDraft({ ...draft, questions });
                      }}
                      placeholder="Worked explanation (required for validation)"
                      className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5 text-sm"
                    />
                  </>
                ) : null}
              </Card>
            </div>
          )}

          {/* 6. Flashcards, Exam & Overlays */}
          {tab === "exam" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="space-y-3">
                <h3 className="font-serif text-lg font-semibold">Mock Exam Blueprint</h3>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Paper title
                  <input
                    value={draft.exam?.title ?? ""}
                    onChange={(e) => setDraft({ ...draft, exam: { ...draft.exam, title: e.target.value } })}
                    className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-1.5 text-sm"
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Questions
                    <input
                      type="number"
                      min={1}
                      value={draft.exam?.questionCount ?? 10}
                      onChange={(e) => setDraft({ ...draft, exam: { ...draft.exam, questionCount: Number(e.target.value) } })}
                      className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                    />
                  </label>
                  <label className="text-xs text-[var(--text-secondary)]">
                    Duration (min)
                    <input
                      type="number"
                      min={5}
                      value={draft.exam?.durationMinutes ?? 30}
                      onChange={(e) => setDraft({ ...draft, exam: { ...draft.exam, durationMinutes: Number(e.target.value) } })}
                      className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                    />
                  </label>
                  <label className="text-xs text-[var(--text-secondary)]">
                    Negative mark
                    <input
                      type="number"
                      step={0.25}
                      min={0}
                      value={draft.exam?.negativeMarking ?? 0}
                      onChange={(e) => setDraft({ ...draft, exam: { ...draft.exam, negativeMarking: Number(e.target.value) } })}
                      className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
                    />
                  </label>
                </div>
              </Card>

              <Card className="space-y-3">
                <h3 className="font-serif text-lg font-semibold">Curriculum Composition Overlays</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Apply an institution curriculum profile overlay on top of this pack without duplicating underlying notes or questions:
                </p>
                <div className="space-y-2">
                  {overlays.map((ov) => (
                    <div key={ov.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{ov.name}</p>
                        <p className="text-[var(--text-muted)]">{ov.notes}</p>
                      </div>
                      <Button type="button" variant="secondary" onClick={() => applyOverlay(ov)} disabled={busy} className="py-1 text-xs">
                        Apply overlay
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {/* 7. Validate, Version & Export */}
          {tab === "publish" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="space-y-3">
                <h3 className="font-serif text-lg font-semibold">Validation Report</h3>
                {report.valid ? (
                  <Notice tone="sage" title="Ready for installation & export">
                    Schema v2, prerequisite DAG (acyclic), concept references, worked solutions, and exam blueprint all validated cleanly.
                  </Notice>
                ) : (
                  <Notice tone="crimson" title="Fix before publishing">
                    <ul className="list-disc pl-4 text-xs">
                      {(report.errors ?? []).map((e, idx) => (
                        <li key={idx}>{e.message || String(e)}</li>
                      ))}
                    </ul>
                  </Notice>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button type="button" onClick={() => saveDraft()} disabled={busy}>
                    Save &amp; re-validate
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => bumpVersion("patch")} disabled={busy}>
                    Bump patch (v{draft.version})
                  </Button>
                  <Button type="button" variant="secondary" onClick={installToLibrary} disabled={busy}>
                    Install as Personal Pack
                  </Button>
                </div>

                <div className="flex flex-wrap gap-3 pt-2 text-xs">
                  <a href={`/api/studio/export?id=${selectedId}&format=mentiqpack`} download className="font-semibold text-[var(--accent-forest)] underline">
                    Download `.mentiqpack` archive
                  </a>
                  {signingInfo?.configured && (
                    <a href={`/api/studio/export?id=${selectedId}&format=mentiqpack&signed=1`} download className="font-semibold text-[var(--accent-ochre)] underline">
                      Download signed `.mentiqpack`
                    </a>
                  )}
                  <a href={`/api/studio/export?id=${selectedId}&format=json`} download className="font-semibold text-[var(--text-secondary)] underline">
                    Download `.json` pack
                  </a>
                  <button type="button" onClick={removeProject} className="text-[var(--accent-crimson)] hover:underline">
                    Delete Studio draft
                  </button>
                </div>

                <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Ed25519 Author Signing {signingInfo?.keyId ? `(Key ${signingInfo.keyId})` : "(Not configured)"}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      className="py-1 text-xs"
                      onClick={async () => {
                        setBusy(true);
                        setErr("");
                        try {
                          const kp = await api("/api/studio", { method: "POST", body: { action: "generate_key" } });
                          setSigningInfo(kp);
                          setMsg(`Generated sealed Ed25519 signing identity (${kp.keyId}).`);
                        } catch (e) {
                          setErr(e.message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {signingInfo?.configured ? "Rotate author keypair" : "Generate author keypair"}
                    </Button>
                  </div>
                  {signingInfo?.publicKey && (
                    <pre className="max-h-24 overflow-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 font-mono text-[10px] text-[var(--text-secondary)]">
                      {signingInfo.publicKey}
                    </pre>
                  )}
                </div>
              </Card>

              <Card className="space-y-2">
                <h3 className="font-serif text-lg font-semibold">Version &amp; Edit History</h3>
                <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                  {history.slice().reverse().map((h, i) => (
                    <li key={i} className="flex items-center justify-between py-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        v{h.version} — {h.summary}
                      </span>
                      <span className="text-[var(--text-muted)]">{new Date(h.savedAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
