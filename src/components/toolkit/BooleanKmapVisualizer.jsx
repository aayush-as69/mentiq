"use client";

import { useMemo, useState } from "react";
import { CombinationalCircuitLab } from "@/components/toolkit/CombinationalCircuitLab";
import { SequentialTimingLab } from "@/components/toolkit/SequentialTimingLab";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { GRAY_2, GRAY_4, evalLogicGate, evaluateSopToTruthTable, simplifyKmap } from "@/engine/booleanKmap";
import { cn } from "@/lib/format";

const GROUP_COLORS = [
  "border-emerald-600 bg-emerald-500/15",
  "border-amber-600 bg-amber-500/15",
  "border-sky-600 bg-sky-500/15",
  "border-rose-600 bg-rose-500/15",
];

const VARS = ["A", "B", "C", "D"];
const GATES = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"];

export function BooleanKmapVisualizer() {
  const [varCount, setVarCount] = useState(3);
  const [cells, setCells] = useState([0, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [sopInput, setSopInput] = useState("A'B + BC");
  const [gateName, setGateName] = useState("NAND");
  const [gateA, setGateA] = useState(1);
  const [gateB, setGateB] = useState(0);

  const activeTotal = 1 << varCount;
  const activeCells = useMemo(() => cells.slice(0, activeTotal), [cells, activeTotal]);
  const solved = useMemo(() => simplifyKmap(varCount, activeCells), [varCount, activeCells]);

  const toggleCell = (minterm) => {
    setCells((prev) => {
      const next = [...prev];
      const cur = next[minterm];
      next[minterm] = cur === 0 ? 1 : cur === 1 ? 2 : 0; // cycles 0 -> 1 -> X (don't care)
      return next;
    });
  };

  const applySop = (e) => {
    e.preventDefault();
    const table = evaluateSopToTruthTable(sopInput, varCount);
    setCells((prev) => {
      const next = [...prev];
      table.forEach((val, idx) => {
        next[idx] = val;
      });
      return next;
    });
  };

  const loadPreset = (name) => {
    if (name === "majority") {
      setVarCount(3);
      setCells([0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    } else if (name === "bcd-unused") {
      setVarCount(4);
      // 7-segment style even digits >0 mod 2 with 10..15 as don't care
      setCells([0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 2, 2, 2, 2, 2, 2]);
    } else if (name === "xor") {
      setVarCount(2);
      setCells([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    }
  };

  // Determine K-map row and column variables using Gray codes
  const rowBits = varCount >= 4 ? 2 : 1;
  const colBits = varCount - rowBits;
  const rowGrays = rowBits === 2 ? GRAY_4 : GRAY_2;
  const colGrays = colBits === 2 ? GRAY_4 : GRAY_2;
  const rowLabels = VARS.slice(0, rowBits).join("");
  const colLabels = VARS.slice(rowBits, varCount).join("");
  const fmtBin = (val, width) => val.toString(2).padStart(width, "0");

  const gateOutput = evalLogicGate(gateName, gateA, gateB);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                Karnaugh Map &amp; Quine-McCluskey Minimizer
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Click any K-map cell or truth-table row to cycle between <code>0</code>, <code>1</code>, and <code>X</code> (don&apos;t care). Minimal SOP updates live.
              </p>
            </div>
            <div className="flex gap-1.5">
              {[2, 3, 4].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVarCount(v)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium",
                    varCount === v
                      ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                  )}
                >
                  {v}-Var
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">Presets:</span>
            <button type="button" onClick={() => loadPreset("majority")} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 hover:border-[var(--accent-forest)]">
              3-Var Majority
            </button>
            <button type="button" onClick={() => loadPreset("bcd-unused")} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 hover:border-[var(--accent-forest)]">
              4-Var BCD + Don&apos;t Cares
            </button>
            <button type="button" onClick={() => loadPreset("xor")} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 hover:border-[var(--accent-forest)]">
              2-Var XOR
            </button>
            <button
              type="button"
              onClick={() => setCells(Array(16).fill(0))}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Clear all
            </button>
          </div>

          {/* K-Map Grid */}
          <div className="overflow-x-auto">
            <table className="border-collapse text-center font-mono text-xs">
              <thead>
                <tr>
                  <th className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                    {rowLabels} \ {colLabels}
                  </th>
                  {colGrays.map((cg) => (
                    <th key={cg} className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-[var(--text-primary)]">
                      {fmtBin(cg, colBits)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowGrays.map((rg) => (
                  <tr key={rg}>
                    <th className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-[var(--text-primary)]">
                      {fmtBin(rg, rowBits)}
                    </th>
                    {colGrays.map((cg) => {
                      const m = (rg << colBits) | cg;
                      const val = cells[m];
                      const groupHitIdx = solved.essentialImplicants.findIndex((imp) => imp.cells.includes(m));
                      return (
                        <td key={m} className="border border-[var(--border-subtle)] p-1">
                          <button
                            type="button"
                            onClick={() => toggleCell(m)}
                            aria-label={`Minterm m${m} value ${val === 2 ? "X" : val}`}
                            className={cn(
                              "flex h-12 w-16 flex-col items-center justify-center rounded border",
                              groupHitIdx >= 0
                                ? GROUP_COLORS[groupHitIdx % GROUP_COLORS.length]
                                : "border-transparent bg-[var(--bg-paper)] hover:border-[var(--border-strong)]",
                            )}
                          >
                            <span className="text-sm font-bold text-[var(--text-primary)]">
                              {val === 2 ? "X" : val}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">m{m}</span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Minimal Result Readout */}
          <div className="rounded-xl border border-[var(--accent-forest)]/40 bg-[var(--bg-paper)] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Minimal SOP Expression</span>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                Σm({solved.minterms.join(", ") || "∅"})
                {solved.dontCares.length ? ` + d(${solved.dontCares.join(", ")})` : ""}
              </span>
            </div>
            <p className="font-mono text-lg font-bold text-[var(--accent-forest)]">
              F({VARS.slice(0, varCount).join(", ")}) = {solved.expression}
            </p>
            {solved.essentialImplicants.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1 text-xs">
                {solved.essentialImplicants.map((imp, idx) => (
                  <Badge key={`${imp.term}-${idx}`} tone={imp.essential ? "emerald" : "amber"}>
                    {imp.term} {imp.essential ? "(Essential)" : "(Cover)"} · [{imp.cells.map((c) => `m${c}`).join(",")}]
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={applySop} className="flex flex-wrap gap-2 text-xs">
            <input
              value={sopInput}
              onChange={(e) => setSopInput(e.target.value)}
              placeholder="Enter SOP expression e.g. A'B + AC"
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono"
            />
            <Button type="submit" variant="secondary" className="text-xs">
              Plot SOP onto K-Map
            </Button>
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">Logic Gate Evaluator</h3>
            <div className="flex flex-wrap gap-1">
              {GATES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGateName(g)}
                  className={cn(
                    "rounded border px-2 py-1 text-[11px] font-mono",
                    gateName === g
                      ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-paper)]",
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 font-mono text-xs">
              <div className="flex gap-2">
                <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => setGateA((v) => (v ? 0 : 1))}>
                  A = {gateA}
                </Button>
                {gateName !== "NOT" && (
                  <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => setGateB((v) => (v ? 0 : 1))}>
                    B = {gateB}
                  </Button>
                )}
              </div>
              <span className="font-bold text-[var(--accent-forest)]">
                OUT = {gateOutput}
              </span>
            </div>
          </Card>

          <Card className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">Truth Table</h3>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-center font-mono text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-1">#</th>
                    {VARS.slice(0, varCount).map((v) => (
                      <th key={v} className="py-1">{v}</th>
                    ))}
                    <th className="py-1">F</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {activeCells.map((val, m) => (
                    <tr
                      key={m}
                      onClick={() => toggleCell(m)}
                      className="cursor-pointer hover:bg-[var(--bg-subtle)]"
                    >
                      <td className="py-1 text-[var(--text-muted)]">{m}</td>
                      {Array.from({ length: varCount }, (_, b) => (
                        <td key={b} className="py-1">{(m >> (varCount - 1 - b)) & 1}</td>
                      ))}
                      <td className={cn("py-1 font-bold", val === 1 ? "text-[var(--accent-forest)]" : val === 2 ? "text-[var(--accent-ochre)]" : "text-[var(--text-muted)]")}>
                        {val === 2 ? "X" : val}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </aside>
      </div>
      <CombinationalCircuitLab />
      <SequentialTimingLab />
    </div>
  );
}
