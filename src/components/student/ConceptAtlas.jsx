"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Badge, Button, ButtonLink, Card, Notice } from "@/components/ui/primitives";
import { MasteryBar, StatusPill } from "@/components/ui/Mastery";
import { DIFFICULTY_LABELS, STATUS, cn, pct, relativeDay } from "@/lib/format";

const FILTERS = [
  ["all", "All"],
  ["not_started", `${STATUS.not_started.symbol} Not assessed`],
  ["weak", `${STATUS.weak.symbol} Needs revision`],
  ["learning", `${STATUS.learning.symbol} Developing`],
  ["mastered", `${STATUS.mastered.symbol} Strong`],
];

const EVIDENCE_LABELS = {
  none: { label: "No attempts yet", tone: "neutral" },
  insufficient: { label: "Insufficient evidence (<3)", tone: "ochre" },
  moderate: { label: "Moderate evidence", tone: "sky" },
  strong: { label: "Strong evidence", tone: "forest" },
};

const NODE_W = 204;
const NODE_H = 74;
const COL_GAP = 72;
const ROW_GAP = 26;
const PAD = 32;

function collectChain(startSlug, bySlug, key) {
  const seen = new Set();
  const stack = [...(bySlug[startSlug]?.[key] ?? [])];
  while (stack.length) {
    const slug = stack.pop();
    if (!slug || seen.has(slug) || !bySlug[slug]) continue;
    seen.add(slug);
    for (const next of bySlug[slug][key] ?? []) stack.push(next);
  }
  return seen;
}

function computeGraphLayout(nodes) {
  const bySlug = Object.fromEntries(nodes.map((n) => [n.slug, n]));
  const depth = {};

  function getDepth(slug, visiting = new Set()) {
    if (depth[slug] !== undefined) return depth[slug];
    if (visiting.has(slug)) return 0;
    visiting.add(slug);
    const node = bySlug[slug];
    const parents = (node?.prerequisites ?? []).filter((p) => bySlug[p]);
    const d = parents.length ? Math.max(...parents.map((p) => getDepth(p, visiting) + 1)) : 0;
    visiting.delete(slug);
    depth[slug] = d;
    return d;
  }

  for (const n of nodes) getDepth(n.slug);

  const columns = new Map();
  for (const n of nodes) {
    const d = depth[n.slug] ?? 0;
    if (!columns.has(d)) columns.set(d, []);
    columns.get(d).push(n);
  }

  const colKeys = [...columns.keys()].sort((a, b) => a - b);
  let maxRows = 1;
  const positions = {};

  for (const col of colKeys) {
    const list = columns.get(col).sort((a, b) => a.chapterId - b.chapterId || a.name.localeCompare(b.name));
    maxRows = Math.max(maxRows, list.length);
    list.forEach((node, rowIdx) => {
      positions[node.slug] = {
        x: PAD + col * (NODE_W + COL_GAP),
        y: PAD + rowIdx * (NODE_H + ROW_GAP),
      };
    });
  }

  const width = Math.max(760, PAD * 2 + Math.max(1, colKeys.length) * (NODE_W + COL_GAP));
  const height = Math.max(420, PAD * 2 + maxRows * (NODE_H + ROW_GAP));
  return { positions, width, height };
}

export function ConceptAtlas({ chapters, concepts, recommendedPath = [], recentAttempts = [], linkedNotes = [], initial }) {
  const [view, setView] = useState("graph"); // graph | list
  const [selectedSlug, setSelectedSlug] = useState(initial || concepts[0]?.slug || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [unitFilter, setUnitFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  const bySlug = useMemo(() => Object.fromEntries(concepts.map((c) => [c.slug, c])), [concepts]);
  const selected = bySlug[selectedSlug] ?? concepts[0] ?? null;

  const { ancestors, descendants } = useMemo(() => {
    if (!selected) return { ancestors: new Set(), descendants: new Set() };
    return {
      ancestors: collectChain(selected.slug, bySlug, "prerequisites"),
      descendants: collectChain(selected.slug, bySlug, "dependents"),
    };
  }, [selected, bySlug]);

  const filteredConcepts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return concepts.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (unitFilter !== "all" && String(c.chapterId) !== unitFilter) return false;
      if (focusMode && selected) {
        if (c.slug !== selected.slug && !ancestors.has(c.slug) && !descendants.has(c.slug)) return false;
      }
      if (q && !c.name.toLowerCase().includes(q) && !c.topic?.toLowerCase().includes(q) && !c.chapterName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [concepts, statusFilter, unitFilter, focusMode, selected, ancestors, descendants, search]);

  const layout = useMemo(() => computeGraphLayout(filteredConcepts), [filteredConcepts]);
  const visibleSlugs = useMemo(() => new Set(filteredConcepts.map((c) => c.slug)), [filteredConcepts]);

  const edges = useMemo(() => {
    const list = [];
    for (const c of filteredConcepts) {
      for (const p of c.prerequisites ?? []) {
        if (visibleSlugs.has(p) && layout.positions[p] && layout.positions[c.slug]) {
          const from = layout.positions[p];
          const to = layout.positions[c.slug];
          const active =
            selected &&
            ((p === selected.slug && descendants.has(c.slug)) ||
              (c.slug === selected.slug && ancestors.has(p)) ||
              (ancestors.has(p) && ancestors.has(c.slug)) ||
              (descendants.has(p) && descendants.has(c.slug)));
          list.push({
            id: `pre-${p}-${c.slug}`,
            kind: "prerequisite",
            active: Boolean(active),
            x1: from.x + NODE_W,
            y1: from.y + NODE_H / 2,
            x2: to.x,
            y2: to.y + NODE_H / 2,
          });
        }
      }
      for (const rel of c.related ?? []) {
        if (c.slug < rel && visibleSlugs.has(rel) && layout.positions[rel] && layout.positions[c.slug]) {
          const from = layout.positions[c.slug];
          const to = layout.positions[rel];
          list.push({
            id: `rel-${c.slug}-${rel}`,
            kind: "related",
            active: Boolean(selected && (selected.slug === c.slug || selected.slug === rel)),
            x1: from.x + NODE_W / 2,
            y1: from.y + NODE_H,
            x2: to.x + NODE_W / 2,
            y2: to.y,
          });
        }
      }
    }
    return list;
  }, [filteredConcepts, visibleSlugs, layout.positions, selected, ancestors, descendants]);

  const selectedAttempts = useMemo(
    () => (selected ? recentAttempts.filter((a) => a.conceptSlug === selected.slug).slice(0, 5) : []),
    [selected, recentAttempts],
  );
  const selectedNotes = useMemo(
    () => (selected ? linkedNotes.filter((n) => n.conceptSlug === selected.slug) : []),
    [selected, linkedNotes],
  );

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map(([k]) => [k, k === "all" ? concepts.length : concepts.filter((c) => c.status === k).length]),
      ),
    [concepts],
  );

  if (!selected) {
    return <Notice title="Empty curriculum graph">No concepts found in the installed subject pack.</Notice>;
  }

  const evidenceMeta = EVIDENCE_LABELS[selected.evidenceStrength || "none"] ?? EVIDENCE_LABELS.none;

  const startDrag = (e) => {
    if (e.target.closest("button")) return;
    dragRef.current = { startX: e.clientX - pan.x, startY: e.clientY - pan.y };
  };
  const onMove = (e) => {
    if (!dragRef.current) return;
    setPan({ x: e.clientX - dragRef.current.startX, y: e.clientY - dragRef.current.startY });
  };
  const stopDrag = () => {
    dragRef.current = null;
  };

  return (
    <div className="space-y-5">
      {recommendedPath.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-[var(--accent-forest)]">Recommended path:</span>
            {recommendedPath.map((item, idx) => (
              <span key={item.slug} className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSlug(item.slug)}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-xs font-medium transition",
                    selected.slug === item.slug
                      ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-forest)]",
                  )}
                >
                  {idx + 1}. {item.name}
                </button>
                {idx < recommendedPath.length - 1 && <span aria-hidden className="text-[var(--text-muted)]">→</span>}
              </span>
            ))}
          </div>
          <ButtonLink href={`/practice?concept=${recommendedPath[0].slug}`} className="py-1.5 text-xs">
            Practise next: {recommendedPath[0].name}
          </ButtonLink>
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search concept…"
            aria-label="Filter concepts by name"
            className="w-44 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-forest)] focus:outline-none"
          />
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            aria-label="Filter by unit"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All units ({chapters.length})</option>
            {chapters.map((ch) => (
              <option key={ch.id} value={String(ch.id)}>
                {ch.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={focusMode}
            onClick={() => setFocusMode((v) => !v)}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
              focusMode
                ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
            )}
          >
            Focus dependency chain
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="View mode">
          <button
            type="button"
            aria-pressed={view === "graph"}
            onClick={() => setView("graph")}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-semibold",
              view === "graph"
                ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
            )}
          >
            Graph view
          </button>
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-semibold",
              view === "list"
                ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
            )}
          >
            Accessible list
          </button>
        </div>
      </div>

      {/* Mastery State Filters */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter concepts by learning state">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={statusFilter === key}
            onClick={() => setStatusFilter(key)}
            className={cn(
              "rounded-lg border px-3 py-1 text-xs font-medium transition",
              statusFilter === key
                ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
            )}
          >
            {label} · {counts[key]}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Graph or Accessible List */}
        <div className="lg:col-span-7">
          {view === "graph" ? (
            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <span>Drag canvas to pan · Click any concept to highlight prerequisites &amp; unlocks</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[var(--text-primary)]"
                  >
                    −
                  </button>
                  <span className="w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[var(--text-primary)]"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(0.95);
                      setPan({ x: 0, y: 0 });
                    }}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-primary)]"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div
                onMouseDown={startDrag}
                onMouseMove={onMove}
                onMouseUp={stopDrag}
                onMouseLeave={stopDrag}
                className="relative h-[540px] cursor-grab overflow-auto bg-[var(--bg-paper)] active:cursor-grabbing"
              >
                {filteredConcepts.length === 0 ? (
                  <p className="p-8 text-sm text-[var(--text-muted)]">No concepts match the active filters.</p>
                ) : (
                  <div
                    style={{
                      width: layout.width,
                      height: layout.height,
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                      transformOrigin: "0 0",
                    }}
                    className="relative select-none"
                  >
                    <svg width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0" aria-hidden="true">
                      <defs>
                        <marker id="arrow-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong)" />
                        </marker>
                        <marker id="arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-forest)" />
                        </marker>
                      </defs>
                      {edges.map((e) => {
                        if (e.kind === "related") {
                          return (
                            <line
                              key={e.id}
                              x1={e.x1}
                              y1={e.y1}
                              x2={e.x2}
                              y2={e.y2}
                              stroke={e.active ? "var(--accent-ochre)" : "var(--border-subtle)"}
                              strokeDasharray="4 4"
                              strokeWidth={e.active ? 1.8 : 1.1}
                            />
                          );
                        }
                        const dx = Math.max(24, (e.x2 - e.x1) * 0.48);
                        const d = `M ${e.x1} ${e.y1} C ${e.x1 + dx} ${e.y1}, ${e.x2 - dx} ${e.y2}, ${e.x2} ${e.y2}`;
                        return (
                          <path
                            key={e.id}
                            d={d}
                            fill="none"
                            stroke={e.active ? "var(--accent-forest)" : "var(--border-strong)"}
                            strokeWidth={e.active ? 2.4 : 1.3}
                            strokeOpacity={e.active ? 1 : 0.65}
                            markerEnd={e.active ? "url(#arrow-active)" : "url(#arrow-muted)"}
                          />
                        );
                      })}
                    </svg>

                    {filteredConcepts.map((c) => {
                      const pos = layout.positions[c.slug];
                      if (!pos) return null;
                      const isSelected = c.slug === selected.slug;
                      const isLinked = ancestors.has(c.slug) || descendants.has(c.slug);
                      const dimmed = selected && !focusMode && !isSelected && !isLinked && (ancestors.size > 0 || descendants.size > 0);
                      const st = STATUS[c.status] ?? STATUS.not_started;

                      return (
                        <button
                          key={c.slug}
                          type="button"
                          onClick={() => setSelectedSlug(c.slug)}
                          aria-current={isSelected ? "true" : undefined}
                          style={{ left: pos.x, top: pos.y, width: NODE_W, height: NODE_H }}
                          className={cn(
                            "absolute flex flex-col justify-between rounded-lg border px-3 py-2 text-left transition",
                            isSelected
                              ? "z-10 border-[var(--accent-forest)] bg-[var(--bg-surface)] ring-2 ring-[var(--accent-forest)] shadow-md"
                              : isLinked
                                ? "border-[var(--accent-sage)] bg-[var(--bg-surface)] shadow-sm"
                                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]",
                            dimmed ? "opacity-75 hover:opacity-100" : "",
                          )}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--text-primary)]">{c.name}</span>
                            <span className={cn("shrink-0 text-xs font-bold", st.text)} title={st.label} aria-label={st.label}>
                              {st.symbol}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                            <span className="truncate">{c.chapterName}</span>
                            <span className="shrink-0 tabular-nums font-medium">
                              {c.attempts > 0 ? (c.evidenceStrength === "insufficient" ? `${pct(c.mastery)}*` : pct(c.mastery)) : "Unassessed"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <span><strong className="text-[var(--text-primary)]">—→</strong> Prerequisite</span>
                <span><strong className="text-[var(--accent-ochre)]">- -</strong> Related concept</span>
                <span><strong>*</strong> Insufficient evidence (&lt;3 attempts)</span>
              </div>
            </div>
          ) : (
            <Card className="p-3">
              {chapters.map((chapter) => {
                const list = filteredConcepts.filter((c) => c.chapterId === chapter.id);
                if (!list.length) return null;
                return (
                  <div key={chapter.id} className="mb-4 last:mb-0">
                    <p className="border-b border-[var(--border-subtle)] px-2 py-1.5 font-serif text-base font-semibold text-[var(--text-primary)]">
                      {chapter.name}
                    </p>
                    <ul className="divide-y divide-[var(--border-subtle)]">
                      {list.map((c) => {
                        const st = STATUS[c.status] ?? STATUS.not_started;
                        return (
                          <li key={c.slug}>
                            <button
                              type="button"
                              onClick={() => setSelectedSlug(c.slug)}
                              aria-current={selected.slug === c.slug}
                              className={cn(
                                "flex w-full items-center gap-3 px-2.5 py-2.5 text-left text-sm transition",
                                selected.slug === c.slug ? "bg-[var(--accent-sage-soft)]" : "hover:bg-[var(--bg-subtle)]",
                              )}
                            >
                              <span className={cn("w-4 shrink-0 text-center font-bold", st.text)} aria-hidden>
                                {st.symbol}
                              </span>
                              <span className="flex-1 font-medium text-[var(--text-primary)]">{c.name}</span>
                              <span className="text-xs text-[var(--text-muted)]">
                                {c.prerequisites?.length ? `Needs ${c.prerequisites.length}` : "Entry concept"}
                              </span>
                              <span className="w-16 text-right text-xs tabular-nums font-medium text-[var(--text-secondary)]">
                                {c.attempts ? pct(c.mastery) : "Unassessed"}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
              {filteredConcepts.length === 0 && <p className="p-4 text-sm text-[var(--text-muted)]">No concepts match these filters.</p>}
            </Card>
          )}
        </div>

        {/* Right: Detailed Concept Inspector */}
        <div className="lg:col-span-5">
          <Card className="space-y-5 lg:sticky lg:top-20" aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {selected.chapterName}{selected.topic ? ` · ${selected.topic}` : ""}
                </p>
                <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[var(--text-primary)]">{selected.name}</h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <StatusPill status={selected.status} />
                <Badge tone={evidenceMeta.tone}>{evidenceMeta.label}</Badge>
                <Badge>{DIFFICULTY_LABELS[selected.difficulty]}</Badge>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <MasteryBar value={selected.mastery} attempts={selected.attempts} label={`${selected.name} mastery estimate`} />
              <dl className="grid grid-cols-3 gap-3 pt-1 text-xs">
                <div>
                  <dt className="text-[var(--text-muted)]">Mastery est.</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {selected.attempts > 0 ? pct(selected.mastery) : "Not assessed"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Recall est.</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {selected.retention != null ? pct(selected.retention) : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Next review</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {selected.nextReview ? relativeDay(selected.nextReview) : "Unscheduled"}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{selected.summary}</p>

            {(selected.learningObjectives?.length > 0 || selected.keyIdeas?.length > 0) && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {selected.learningObjectives?.length ? "Learning objectives" : "Core ideas"}
                </p>
                <ul className="mt-1.5 space-y-1 text-sm text-[var(--text-primary)]">
                  {(selected.learningObjectives?.length ? selected.learningObjectives : selected.keyIdeas).map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="text-[var(--accent-sage)]" aria-hidden>•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selected.formulas?.length > 0 && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]">
                {selected.formulas.join("   ·   ")}
              </div>
            )}

            {/* Prerequisites & Unlocks */}
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Dependency neighbourhood</p>
              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-[var(--text-muted)]">Prerequisites:</span>
                  {selected.prerequisites?.length ? (
                    selected.prerequisites.map((p) => {
                      const c = bySlug[p];
                      if (!c) return null;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setSelectedSlug(p)}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
                        >
                          {STATUS[c.status]?.symbol} {c.name}
                        </button>
                      );
                    })
                  ) : (
                    <span className="text-[var(--text-muted)]">Entry-level concept (none required)</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-[var(--text-muted)]">Unlocks:</span>
                  {selected.dependents?.length ? (
                    selected.dependents.map((d) => {
                      const c = bySlug[d];
                      if (!c) return null;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setSelectedSlug(d)}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--text-primary)] hover:border-[var(--accent-forest)]"
                        >
                          {STATUS[c.status]?.symbol} {c.name}
                        </button>
                      );
                    })
                  ) : (
                    <span className="text-[var(--text-muted)]">Capstone / leaf topic</span>
                  )}
                </div>
              </div>
            </div>

            {/* Misconceptions, Recent Attempts, Related Notes */}
            {selected.misconceptions?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Watch out for</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selected.misconceptions.map((m) => (
                    <Badge key={m.code} tone={m.status === "resolved" ? "sage" : m.status === "active" ? "crimson" : "neutral"}>
                      {m.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {selectedAttempts.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Recent attempts</p>
                <ul className="mt-1.5 space-y-1 text-xs">
                  {selectedAttempts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between rounded border border-[var(--border-subtle)] px-2.5 py-1.5">
                      <span className={a.isCorrect ? "font-medium text-[var(--accent-forest)]" : "font-medium text-[var(--accent-crimson)]"}>
                        {a.isCorrect ? "✓ Correct" : "✕ Incorrect"} · {a.errorType !== "none" ? a.errorType.replace(/_/g, " ") : "clean"}
                      </span>
                      <span className="text-[var(--text-muted)]">{relativeDay(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedNotes.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Personal notes &amp; files</p>
                <ul className="mt-1 flex flex-wrap gap-2 text-xs">
                  {selectedNotes.map((n) => (
                    <li key={n.id}>
                      <Link href={`/notes/${n.id}`} className="underline decoration-[var(--border-strong)] hover:text-[var(--accent-forest)]">
                        {n.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
              <ButtonLink href={`/topics/${selected.slug}`}>Open topic workspace →</ButtonLink>
              <ButtonLink href={`/practice?concept=${selected.slug}`} variant="secondary">
                Adaptive practice
              </ButtonLink>
              <ButtonLink href={`/tutor?q=${encodeURIComponent(`Explain ${selected.name} clearly with a worked example`)}`} variant="ghost">
                Ask tutor
              </ButtonLink>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
