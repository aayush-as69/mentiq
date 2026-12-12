"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import {
  VSEPR_GEOMETRIES,
  computeHardyWeinberg,
  computePunnettSquare,
  getVseprGeometry,
} from "@/engine/bioChemLab";
import { cn } from "@/lib/format";

export function BioMolecularLab() {
  const [p1, setP1] = useState("Tt");
  const [p2, setP2] = useState("Tt");
  const [alleleP, setAlleleP] = useState(0.7);
  const [vseprId, setVseprId] = useState("tetrahedral");

  const punnett = useMemo(() => {
    try {
      return { ok: true, data: computePunnettSquare(p1, p2) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }, [p1, p2]);

  const hw = useMemo(() => {
    try {
      return { ok: true, data: computeHardyWeinberg(alleleP) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }, [alleleP]);

  const vsepr = useMemo(() => getVseprGeometry(vseprId), [vseprId]);

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
          Genetics (Punnett &amp; Hardy-Weinberg) &amp; VSEPR Molecular Geometry
        </h2>
        <p className="text-xs text-[var(--text-muted)]">
          Cross parental genotypes, inspect Hardy-Weinberg equilibrium frequencies, and explore VSEPR hybridization shapes.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Genetics */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3 text-xs">
            <label className="text-[var(--text-secondary)]">
              Parent 1:
              <input value={p1} maxLength={2} onChange={(e) => setP1(e.target.value)} className="ml-2 w-16 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-sm" />
            </label>
            <label className="text-[var(--text-secondary)]">
              Parent 2:
              <input value={p2} maxLength={2} onChange={(e) => setP2(e.target.value)} className="ml-2 w-16 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-sm" />
            </label>
            <label className="text-[var(--text-secondary)]">
              Allele p:
              <input type="number" step="0.05" min="0" max="1" value={alleleP} onChange={(e) => setAlleleP(e.target.value)} className="ml-2 w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-sm" />
            </label>
          </div>

          {!punnett.ok ? (
            <Notice tone="rose">{punnett.error}</Notice>
          ) : (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">Punnett Cross</span>
                <Badge tone="emerald">Phenotypic Ratio {punnett.data.phenotypicRatio}</Badge>
              </div>
              <table className="w-full max-w-[240px] border-collapse text-center font-mono">
                <thead>
                  <tr>
                    <th className="p-1 text-[var(--text-muted)]">×</th>
                    {punnett.data.parent2.map((a, i) => (
                      <th key={i} className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {punnett.data.grid.map((row, r) => (
                    <tr key={r}>
                      <th className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">{punnett.data.parent1[r]}</th>
                      {row.map((cell, c) => (
                        <td key={c} className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 font-semibold text-[var(--accent-forest)]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hw.ok && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge tone="neutral">q = {hw.data.q}</Badge>
              <Badge tone="forest">p² = {hw.data.p2}</Badge>
              <Badge tone="amber">2pq = {hw.data.pq2}</Badge>
              <Badge tone="sky">q² = {hw.data.q2}</Badge>
            </div>
          )}
        </div>

        {/* VSEPR Geometry */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {VSEPR_GEOMETRIES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setVseprId(g.id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium",
                  vseprId === g.id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                )}
              >
                {g.formula}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            <Badge tone="emerald">{vsepr.shape}</Badge>
            <Badge tone="amber">{vsepr.hybridization}</Badge>
            <Badge tone="sky">Angle: {vsepr.angle}</Badge>
            <Badge tone="neutral">Lone pairs: {vsepr.lonePairs}</Badge>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2">
            <svg viewBox="0 0 220 148" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`${vsepr.shape} molecular geometry`}>
              {vsepr.bonds.map(([a, b], i) => (
                <line
                  key={i}
                  x1={vsepr.atoms[a].x}
                  y1={vsepr.atoms[a].y}
                  x2={vsepr.atoms[b].x}
                  y2={vsepr.atoms[b].y}
                  stroke="var(--border-strong)"
                  strokeWidth="3"
                />
              ))}
              {vsepr.atoms.map((atom, idx) => (
                <g key={idx} transform={`translate(${atom.x}, ${atom.y})`}>
                  <circle
                    r={atom.center ? 16 : 13}
                    fill={atom.center ? "var(--accent-forest)" : "var(--accent-ochre)"}
                    stroke="var(--border-strong)"
                    strokeWidth="1.5"
                  />
                  <text
                    y="4"
                    textAnchor="middle"
                    fontSize="11"
                    fontFamily="monospace"
                    fontWeight="700"
                    fill={atom.center ? "var(--text-on-accent)" : "#161918"}
                  >
                    {atom.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </Card>
  );
}
