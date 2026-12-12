"use client";

import { useMemo, useState } from "react";
import { Badge, Card } from "@/components/ui/primitives";
import { simulateSequentialWaveforms } from "@/engine/sequentialLogic";
import { cn } from "@/lib/format";

const MODES = [
  { id: "d-ff", label: "D Flip-Flop" },
  { id: "jk-ff", label: "JK Flip-Flop" },
  { id: "sr", label: "SR Latch" },
  { id: "ripple-4bit", label: "4-Bit Ripple Counter" },
];

export function SequentialTimingLab() {
  const [mode, setMode] = useState("d-ff");
  const [seqA, setSeqA] = useState([1, 0, 1, 1, 0, 0, 1, 0]);
  const [seqB, setSeqB] = useState([0, 1, 0, 1, 1, 0, 0, 1]);

  const sim = useMemo(() => simulateSequentialWaveforms(mode, seqA, seqB), [mode, seqA, seqB]);

  const toggle = (setter, idx) =>
    setter((prev) => prev.map((v, i) => (i === idx ? (v ? 0 : 1) : v)));

  const W = 520;
  const cycleW = 54;
  const startX = 68;

  const buildSquarePath = (vals, yHigh, yLow) => {
    let d = "";
    vals.forEach((v, i) => {
      const x1 = startX + i * cycleW;
      const x2 = x1 + cycleW;
      const y = v ? yHigh : yLow;
      if (i === 0) d += `M ${x1} ${y} H ${x2}`;
      else d += ` V ${y} H ${x2}`;
    });
    return d;
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Sequential Logic &amp; Clock Timing Diagram Lab
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Toggle rising-edge input sequences across 8 clock cycles and inspect Q / counter state transitions.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium",
                mode === m.id
                  ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {mode !== "ripple-4bit" && (
        <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-10 font-mono font-semibold text-[var(--text-secondary)]">
              {mode === "d-ff" ? "D:" : mode === "jk-ff" ? "J:" : "S:"}
            </span>
            {seqA.map((bit, i) => (
              <button
                key={i}
                type="button"
                onClick={() => toggle(setSeqA, i)}
                className={cn(
                  "h-7 w-7 rounded border font-mono font-bold",
                  bit
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
                )}
              >
                {bit}
              </button>
            ))}
          </div>
          {mode !== "d-ff" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-10 font-mono font-semibold text-[var(--text-secondary)]">
                {mode === "jk-ff" ? "K:" : "R:"}
              </span>
              {seqB.map((bit, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggle(setSeqB, i)}
                  className={cn(
                    "h-7 w-7 rounded border font-mono font-bold",
                    bit
                      ? "border-[var(--accent-ochre)] bg-[var(--accent-ochre)] text-[#161918]"
                      : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
                  )}
                >
                  {bit}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
        <svg viewBox={`0 0 ${W} 150`} className="w-full max-w-[680px]" role="img" aria-label={`${mode} clock timing diagram`}>
          {sim.cycles.map((c, i) => (
            <line
              key={c.cycle}
              x1={startX + i * cycleW}
              y1={10}
              x2={startX + i * cycleW}
              y2={140}
              stroke="var(--border-subtle)"
              strokeDasharray="3 3"
            />
          ))}

          {/* CLK waveform */}
          <text x={14} y={32} fontSize="10" fontFamily="monospace" fontWeight="700" fill="var(--text-secondary)">CLK</text>
          <path
            d={sim.cycles
              .map((_, i) => {
                const x = startX + i * cycleW;
                return `M ${x} 38 V 20 H ${x + cycleW / 2} V 38 H ${x + cycleW}`;
              })
              .join(" ")}
            fill="none"
            stroke="var(--text-muted)"
            strokeWidth="1.5"
          />

          {/* Primary Q waveform */}
          <text x={14} y={76} fontSize="10" fontFamily="monospace" fontWeight="700" fill="var(--accent-forest)">
            {mode === "ripple-4bit" ? "Q0" : "Q"}
          </text>
          <path
            d={buildSquarePath(sim.cycles.map((c) => c.q), 62, 84)}
            fill="none"
            stroke="var(--accent-forest)"
            strokeWidth="2.5"
          />

          {/* Secondary Q' or Q1 waveform */}
          <text x={14} y={118} fontSize="10" fontFamily="monospace" fontWeight="700" fill="var(--accent-ochre)">
            {mode === "ripple-4bit" ? "Q1" : "Q'"}
          </text>
          <path
            d={buildSquarePath(sim.cycles.map((c) => (mode === "ripple-4bit" ? c.q1 : c.qBar)), 104, 126)}
            fill="none"
            stroke="var(--accent-ochre)"
            strokeWidth="2"
          />
        </svg>
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {sim.cycles.map((c) => (
          <Badge key={c.cycle} tone={c.invalid ? "crimson" : c.q ? "forest" : "neutral"}>
            C{c.cycle}: {c.note}
          </Badge>
        ))}
      </div>
    </Card>
  );
}
