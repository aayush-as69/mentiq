"use client";

import { useMemo, useState } from "react";
import { BioMolecularLab } from "@/components/toolkit/BioMolecularLab";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { balanceChemicalEquation, computeMolarMass } from "@/engine/chemistryBalancer";
import { routhHurwitzTable, simulatePidLoop, simulateSecondOrderStep } from "@/engine/controlSystems";

const EQ_PRESETS = [
  "Fe + O2 -> Fe2O3",
  "C3H8 + O2 -> CO2 + H2O",
  "KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2",
  "Al + HCl -> AlCl3 + H2",
];

export function ControlChemistryLab() {
  const [wn, setWn] = useState(4);
  const [zeta, setZeta] = useState(0.35);
  const [coeffsInput, setCoeffsInput] = useState("1, 3, 2, 1");
  const [kp, setKp] = useState(1.8);
  const [ki, setKi] = useState(1.2);
  const [kd, setKd] = useState(0.25);

  const [eqInput, setEqInput] = useState("Fe + O2 -> Fe2O3");
  const [formulaInput, setFormulaInput] = useState("H2SO4");

  const stepSim = useMemo(() => simulateSecondOrderStep(wn, zeta, 5, 61), [wn, zeta]);
  const pidSim = useMemo(() => simulatePidLoop({ kp, ki, kd, wn, zeta }), [kp, ki, kd, wn, zeta]);
  const routh = useMemo(() => {
    try {
      return { ok: true, data: routhHurwitzTable(coeffsInput) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }, [coeffsInput]);

  const balanced = useMemo(() => {
    try {
      return { ok: true, data: balanceChemicalEquation(eqInput) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }, [eqInput]);

  const molar = useMemo(() => {
    try {
      return { ok: true, data: computeMolarMass(formulaInput) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }, [formulaInput]);

  const W = 500;
  const H = 180;
  const pad = 24;
  const stepPoly = useMemo(() => {
    const maxY = Math.max(1.3, ...stepSim.points.map((p) => p.y));
    return stepSim.points
      .map((p, idx) => {
        const x = pad + (idx / Math.max(1, stepSim.points.length - 1)) * (W - pad * 2);
        const y = H - pad - (p.y / maxY) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [stepSim]);

  const steadyY = (() => {
    const maxY = Math.max(1.3, ...stepSim.points.map((p) => p.y));
    return H - pad - (1 / maxY) * (H - pad * 2);
  })();

  return (
    <div className="space-y-6">
      {/* 1. Control Systems: 2nd-Order Step Response & Routh-Hurwitz */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">2nd-Order Step Response &amp; Routh-Hurwitz Stability</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Explore natural frequency ω_n, damping ratio ζ, overshoot, settling time, and characteristic polynomial stability.
            </p>
          </div>
          <Badge tone={stepSim.zeta < 1 ? "amber" : "forest"}>{stepSim.regime}</Badge>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2">
                ω_n (rad/s):
                <input type="number" step="0.5" min="0.5" max="20" value={wn} onChange={(e) => setWn(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
              </label>
              <label className="flex items-center gap-2">
                Damping ζ:
                <input type="number" step="0.05" min="0.05" max="2.5" value={zeta} onChange={(e) => setZeta(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
              </label>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone="sky">Overshoot: {stepSim.overshootPct}%</Badge>
              <Badge tone="neutral">Settling T_s (2%): {stepSim.settlingTime} s</Badge>
              {stepSim.peakTime !== null && <Badge tone="neutral">Peak T_p: {stepSim.peakTime} s</Badge>}
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
                <line x1={pad} y1={steadyY} x2={W - pad} y2={steadyY} stroke="var(--accent-ochre)" strokeDasharray="4 4" />
                <text x={W - pad - 4} y={steadyY - 4} textAnchor="end" fontSize="9" fontFamily="monospace" fill="var(--text-muted)">
                  y = 1.0
                </text>
                <polyline fill="none" stroke="var(--accent-forest)" strokeWidth="2.5" points={stepPoly} />
              </svg>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs text-[var(--text-secondary)]">
              Characteristic Polynomial Coefficients (highest power first, e.g. <code>1, 3, 2, 1</code> for s³+3s²+2s+1)
              <input value={coeffsInput} onChange={(e) => setCoeffsInput(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-sm" />
            </label>
            {!routh.ok ? (
              <Notice tone="rose">{routh.error}</Notice>
            ) : (
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">Routh Array</span>
                  <Badge tone={routh.data.signChanges === 0 ? "emerald" : "crimson"}>
                    {routh.data.status} ({routh.data.signChanges} RHP poles)
                  </Badge>
                </div>
                <table className="w-full text-left font-mono">
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {routh.data.rows.map((r) => (
                      <tr key={r.power}>
                        <td className="py-1 pr-3 font-semibold text-[var(--text-muted)]">s^{r.power}</td>
                        {r.values.map((v, j) => (
                          <td key={j} className="py-1 pr-3">{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Closed-Loop PID Tuner */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Closed-Loop PID Controller Tuner
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone={pidSim.steadyStateError < 0.02 ? "emerald" : "amber"}>
                Steady-State Error: {pidSim.steadyStateError}
              </Badge>
              <Badge tone="sky">PID Peak Overshoot: {pidSim.peakOvershootPct}%</Badge>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2">
              K_p:
              <input type="number" step="0.2" min="0" max="15" value={kp} onChange={(e) => setKp(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
            </label>
            <label className="flex items-center gap-2">
              K_i:
              <input type="number" step="0.2" min="0" max="15" value={ki} onChange={(e) => setKi(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
            </label>
            <label className="flex items-center gap-2">
              K_d:
              <input type="number" step="0.05" min="0" max="5" value={kd} onChange={(e) => setKd(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
            </label>
          </div>
        </div>
      </Card>

      {/* 2. Chemistry: Exact Equation Balancer & Molar Mass */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Stoichiometry: Chemical Equation Balancer &amp; Molar Mass</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Exact rational Gaussian-elimination balancer and formula molecular weight calculator.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {EQ_PRESETS.map((eq) => (
            <button key={eq} type="button" onClick={() => setEqInput(eq)} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono hover:border-[var(--accent-forest)]">
              {eq}
            </button>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-xs text-[var(--text-secondary)]">
              Unbalanced Equation
              <input value={eqInput} onChange={(e) => setEqInput(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-sm" />
            </label>
            {!balanced.ok ? (
              <Notice tone="rose">{balanced.error}</Notice>
            ) : (
              <div className="rounded-xl border border-[var(--accent-forest)]/30 bg-[var(--accent-sage-soft)] p-3 font-mono text-sm font-semibold text-[var(--text-primary)]">
                {balanced.data.balanced}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-[var(--text-secondary)]">
              Chemical Formula (for Molar Mass)
              <input value={formulaInput} onChange={(e) => setFormulaInput(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-sm" />
            </label>
            {!molar.ok ? (
              <Notice tone="rose">{molar.error}</Notice>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs">
                <span className="font-mono text-sm font-semibold text-[var(--accent-forest)]">
                  {molar.data.molarMass} g/mol
                </span>
                <span className="font-mono text-[var(--text-secondary)]">
                  {Object.entries(molar.data.counts).map(([el, c]) => `${el}:${c}`).join(" · ")}
                </span>
              </div>
            )}
          </div>
        </div>
      </Card>
      <BioMolecularLab />
    </div>
  );
}
