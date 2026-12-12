"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { simulateCpuScheduling, simulatePageReplacement } from "@/engine/osSimulators";
import { cn } from "@/lib/format";

const DEFAULT_PROCS = [
  { pid: "P1", at: 0, bt: 7 },
  { pid: "P2", at: 2, bt: 4 },
  { pid: "P3", at: 4, bt: 1 },
  { pid: "P4", at: 5, bt: 4 },
];

const SLICE_TONES = {
  P1: "bg-[var(--accent-forest)] text-[var(--text-on-accent)]",
  P2: "bg-[var(--accent-ochre)] text-[#161918]",
  P3: "bg-[var(--accent-sage)] text-[#161918]",
  P4: "bg-[#3B6B82] text-[#F5F3ED]",
};

export function OsTimelineVisualizer() {
  const [policy, setPolicy] = useState("sjf");
  const [quantum, setQuantum] = useState(2);
  const [procs, setProcs] = useState(DEFAULT_PROCS);

  const [memPolicy, setMemPolicy] = useState("fifo");
  const [frames, setFrames] = useState(3);
  const [refInput, setRefInput] = useState("7 0 1 2 0 3 0 4 2 3");
  const [memStep, setMemStep] = useState(10);

  const cpuResult = useMemo(() => simulateCpuScheduling(procs, policy, quantum), [procs, policy, quantum]);
  const totalTime = cpuResult.gantt.length ? cpuResult.gantt[cpuResult.gantt.length - 1].end : 1;

  const memResult = useMemo(() => simulatePageReplacement(refInput, frames, memPolicy), [refInput, frames, memPolicy]);
  const clampedStep = Math.min(Math.max(1, memStep), Math.max(1, memResult.steps.length));

  const updateProc = (idx, field, val) => {
    setProcs((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [field]: Math.max(field === "bt" ? 1 : 0, Math.min(30, Number(val) || 0)) } : p)),
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. CPU Scheduling Gantt Timeline */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">CPU Scheduling &amp; Gantt Timeline</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Compare FCFS, SJF, preemptive SRTF, and Round Robin timings interactively.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ["fcfs", "FCFS"],
              ["sjf", "SJF"],
              ["srtf", "SRTF (Preemptive)"],
              ["rr", "Round Robin"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPolicy(id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium",
                  policy === id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                )}
              >
                {label}
              </button>
            ))}
            {policy === "rr" && (
              <label className="ml-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                q=
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={quantum}
                  onChange={(e) => setQuantum(Number(e.target.value) || 2)}
                  className="w-12 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-xs"
                />
              </label>
            )}
          </div>
        </div>

        {/* Visual Gantt Strip */}
        <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
          <div className="flex h-10 w-full overflow-hidden rounded-lg border border-[var(--border-strong)]">
            {cpuResult.gantt.map((s, idx) => {
              const span = Math.max(1, s.end - s.start);
              return (
                <div
                  key={`${s.pid}-${s.start}-${idx}`}
                  style={{ width: `${(span / Math.max(1, totalTime)) * 100}%` }}
                  title={`${s.pid}: t=${s.start}..${s.end}`}
                  className={cn("flex items-center justify-center border-r border-black/15 font-mono text-xs font-semibold last:border-r-0", SLICE_TONES[s.pid] || "bg-[var(--bg-subtle)]")}
                >
                  {s.pid}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
            <span>t = 0</span>
            <span>Avg TAT: <strong>{cpuResult.avgTat} ms</strong> · Avg WT: <strong>{cpuResult.avgWt} ms</strong> · Avg RT: <strong>{cpuResult.avgRt} ms</strong></span>
            <span>End = {totalTime}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="py-1.5 pr-3">Process</th>
                <th className="py-1.5 pr-3">Arrival (AT)</th>
                <th className="py-1.5 pr-3">Burst (BT)</th>
                <th className="py-1.5 pr-3">Completion (CT)</th>
                <th className="py-1.5 pr-3">Turnaround (TAT)</th>
                <th className="py-1.5 pr-3">Waiting (WT)</th>
                <th className="py-1.5">Response (RT)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
              {cpuResult.rows.map((r, i) => (
                <tr key={r.pid}>
                  <td className="py-1.5 pr-3 font-sans font-semibold">{r.pid}</td>
                  <td className="py-1.5 pr-3">
                    <input
                      type="number"
                      min={0}
                      max={30}
                      aria-label={`${r.pid} arrival time`}
                      value={procs[i].at}
                      onChange={(e) => updateProc(i, "at", e.target.value)}
                      className="w-14 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-1.5 py-0.5 text-xs"
                    />
                  </td>
                  <td className="py-1.5 pr-3">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      aria-label={`${r.pid} burst time`}
                      value={procs[i].bt}
                      onChange={(e) => updateProc(i, "bt", e.target.value)}
                      className="w-14 rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-1.5 py-0.5 text-xs"
                    />
                  </td>
                  <td className="py-1.5 pr-3">{r.ct}</td>
                  <td className="py-1.5 pr-3">{r.tat}</td>
                  <td className="py-1.5 pr-3 font-semibold text-[var(--accent-forest)]">{r.wt}</td>
                  <td className="py-1.5">{r.rt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 2. Page Replacement & Belady Animator */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Virtual Memory Page Replacement Timeline</h2>
            <p className="text-xs text-[var(--text-muted)]">Step through FIFO, LRU, and Optimal frame evictions.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ["fifo", "FIFO"],
              ["lru", "LRU"],
              ["opt", "Optimal (OPT)"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMemPolicy(id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium",
                  memPolicy === id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            aria-label="Page reference string"
            className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono"
          />
          <label className="flex items-center gap-1.5">
            Frames:
            <select
              value={frames}
              onChange={(e) => setFrames(Number(e.target.value))}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
            >
              {[2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="secondary"
            className="py-1 text-xs"
            onClick={() => {
              setRefInput("1 2 3 4 1 2 5 1 2 3 4 5");
              setMemStep(12);
            }}
          >
            Belady Anomaly Demo
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="py-1 text-xs" onClick={() => setMemStep((s) => Math.max(1, s - 1))}>
              ← Step back
            </Button>
            <Button type="button" variant="secondary" className="py-1 text-xs" onClick={() => setMemStep((s) => Math.min(memResult.steps.length, s + 1))}>
              Step forward →
            </Button>
            <Button type="button" variant="ghost" className="py-1 text-xs" onClick={() => setMemStep(memResult.steps.length)}>
              Show all
            </Button>
          </div>
          <div className="flex gap-2">
            <Badge tone="crimson">Page Faults: {memResult.totalFaults}</Badge>
            <Badge tone="emerald">Hits: {memResult.totalHits} ({memResult.hitRate}%)</Badge>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {memResult.steps.slice(0, clampedStep).map((st) => (
            <div key={st.step} className="min-w-[66px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2 text-center font-mono text-xs">
              <div className="font-bold text-[var(--text-primary)]">{st.page}</div>
              <div className={cn("mt-0.5 text-[10px] font-semibold uppercase", st.hit ? "text-[var(--accent-forest)]" : "text-[var(--accent-crimson)]")}>
                {st.hit ? "HIT" : "FAULT"}
              </div>
              <div className="mt-1.5 space-y-1 border-t border-[var(--border-subtle)] pt-1.5">
                {Array.from({ length: frames }, (_, slot) => (
                  <div key={slot} className="rounded bg-[var(--bg-surface)] py-0.5 text-[11px]">
                    {st.frames[slot] !== undefined ? st.frames[slot] : "·"}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
