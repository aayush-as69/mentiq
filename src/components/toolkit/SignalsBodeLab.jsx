"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import {
  computeDftSpectrum,
  computeFirstOrderBode,
  computeSecondOrderBode,
  sampleCompositeSignal,
} from "@/engine/signalProcessing";
import { cn } from "@/lib/format";

export function SignalsBodeLab() {
  const [f1, setF1] = useState(3);
  const [a1, setA1] = useState(1.0);
  const [f2, setF2] = useState(7);
  const [a2, setA2] = useState(0.6);
  const [fs, setFs] = useState(32);

  const [filterOrder, setFilterOrder] = useState("first");
  const [fc, setFc] = useState(100);
  const [zeta, setZeta] = useState(0.25);

  const signal = useMemo(
    () =>
      sampleCompositeSignal(
        [
          { amp: Number(a1) || 0, freq: Number(f1) || 0 },
          { amp: Number(a2) || 0, freq: Number(f2) || 0 },
        ],
        Number(fs) || 32,
        32,
      ),
    [a1, f1, a2, f2, fs],
  );

  const spectrum = useMemo(() => computeDftSpectrum(signal.samples, signal.fs), [signal]);
  const nyquist = signal.fs / 2;
  const aliasingRisk = Number(f1) >= nyquist || Number(f2) >= nyquist;

  const bodePoints = useMemo(
    () =>
      filterOrder === "second"
        ? computeSecondOrderBode(Number(fc) || 100, Number(zeta) || 0.25)
        : computeFirstOrderBode(Number(fc) || 100),
    [filterOrder, fc, zeta],
  );

  const W = 460;
  const H = 160;
  const pad = 20;

  const wavePoly = useMemo(() => {
    const ys = signal.samples.map((s) => s.y);
    const maxAbs = Math.max(0.5, ...ys.map((v) => Math.abs(v)));
    return signal.samples
      .map((s, idx) => {
        const x = pad + (idx / Math.max(1, signal.samples.length - 1)) * (W - pad * 2);
        const y = H / 2 - (s.y / maxAbs) * (H / 2 - pad);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [signal]);

  const magPoly = useMemo(() => {
    const minDb = -40;
    const maxDb = 15;
    return bodePoints
      .map((p, idx) => {
        const x = pad + (idx / Math.max(1, bodePoints.length - 1)) * (W - pad * 2);
        const clamped = Math.max(minDb, Math.min(maxDb, p.magDb));
        const y = H - pad - ((clamped - minDb) / (maxDb - minDb)) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [bodePoints]);

  const minus3Y = H - pad - ((-3 - -40) / 55) * (H - pad * 2);

  return (
    <div className="space-y-6">
      {/* 1. Multi-Tone DFT Spectrum Analyzer */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Multi-Tone Waveform &amp; DFT Spectrum Analyzer</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Synthesize two sinusoidal tones, inspect Nyquist sampling limits (f_s / 2 = {nyquist} Hz), and view single-sided DFT bins.
            </p>
          </div>
          <Badge tone={aliasingRisk ? "crimson" : "forest"}>
            {aliasingRisk ? "Aliasing Active (f ≥ fs/2)" : `Nyquist Safe (fs/2 = ${nyquist} Hz)`}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-5 text-xs">
          <label className="text-[var(--text-secondary)]">
            f₁ (Hz)
            <input type="number" min={0} max={64} value={f1} onChange={(e) => setF1(e.target.value)} className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono" />
          </label>
          <label className="text-[var(--text-secondary)]">
            A₁
            <input type="number" step="0.1" min={0} max={3} value={a1} onChange={(e) => setA1(e.target.value)} className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono" />
          </label>
          <label className="text-[var(--text-secondary)]">
            f₂ (Hz)
            <input type="number" min={0} max={64} value={f2} onChange={(e) => setF2(e.target.value)} className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono" />
          </label>
          <label className="text-[var(--text-secondary)]">
            A₂
            <input type="number" step="0.1" min={0} max={3} value={a2} onChange={(e) => setA2(e.target.value)} className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono" />
          </label>
          <label className="text-[var(--text-secondary)]">
            Sample Rate f_s (Hz)
            <input type="number" min={8} max={128} step={4} value={fs} onChange={(e) => setFs(e.target.value)} className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono" />
          </label>
        </div>

        {aliasingRisk && (
          <Notice tone="amber">
            One or more input frequencies meet or exceed the Nyquist frequency ({nyquist} Hz) and fold back into lower DFT bins.
          </Notice>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
            <p className="mb-1 font-mono text-[11px] uppercase text-[var(--text-muted)]">Time-Domain Composite Signal x[n]</p>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
              <line x1={pad} y1={H / 2} x2={W - pad} y2={H / 2} stroke="var(--border-strong)" strokeDasharray="3 3" />
              <polyline fill="none" stroke="var(--accent-forest)" strokeWidth="2" points={wavePoly} />
            </svg>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
            <p className="mb-1 font-mono text-[11px] uppercase text-[var(--text-muted)]">Single-Sided DFT Magnitude |X[k]|</p>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
              <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="var(--border-strong)" />
              {spectrum.map((b, idx) => {
                const maxAmp = Math.max(1, ...spectrum.map((x) => x.amplitude));
                const x = pad + (idx / Math.max(1, spectrum.length - 1)) * (W - pad * 2);
                const barH = (b.amplitude / maxAmp) * (H - pad * 2);
                return (
                  <g key={b.bin}>
                    <line x1={x} y1={H - pad} x2={x} y2={H - pad - barH} stroke="var(--accent-ochre)" strokeWidth="4" />
                    <circle cx={x} cy={H - pad - barH} r="3" fill="var(--accent-forest)" />
                    {idx % 2 === 0 && (
                      <text x={x} y={H - 5} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="var(--text-muted)">
                        {Math.round(b.freqHz)}Hz
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </Card>

      {/* 2. Bode Magnitude & Phase Plotter */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Bode Magnitude &amp; Cutoff Frequency Plotter</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Log-frequency transfer function response from 1 Hz to 10 kHz with -3 dB reference line.
            </p>
          </div>
          <div className="flex gap-1.5 text-xs">
            {[
              ["first", "1st-Order RC Low-Pass"],
              ["second", "2nd-Order RLC Resonant"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterOrder(id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 font-medium",
                  filterOrder === id
                    ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--text-secondary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2">
            Cutoff / Natural f_c (Hz):
            <input type="number" min={5} max={5000} value={fc} onChange={(e) => setFc(e.target.value)} className="w-24 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
          </label>
          {filterOrder === "second" && (
            <label className="flex items-center gap-2">
              Damping Ratio ζ:
              <input type="number" min={0.05} max={2} step={0.05} value={zeta} onChange={(e) => setZeta(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
            </label>
          )}
          <Badge tone="sky">Slope: {filterOrder === "second" ? "-40 dB/decade" : "-20 dB/decade"}</Badge>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[740px]">
            <line x1={pad} y1={minus3Y} x2={W - pad} y2={minus3Y} stroke="var(--accent-ochre)" strokeDasharray="4 4" />
            <text x={W - pad - 4} y={minus3Y - 4} textAnchor="end" fontSize="9" fontFamily="monospace" fill="var(--text-muted)">
              -3 dB
            </text>
            <polyline fill="none" stroke="var(--accent-forest)" strokeWidth="2.5" points={magPoly} />
          </svg>
        </div>
      </Card>
    </div>
  );
}
