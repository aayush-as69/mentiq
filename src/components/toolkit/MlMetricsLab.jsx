"use client";

import { useMemo, useState } from "react";
import { Badge, Card } from "@/components/ui/primitives";
import { computeConfusionMetrics, fitGradientDescent } from "@/engine/mlLab";

const SAMPLE_DATA = [
  { x: 1, y: 3.1 },
  { x: 2, y: 4.9 },
  { x: 3, y: 7.2 },
  { x: 4, y: 8.8 },
  { x: 5, y: 11.1 },
];

export function MlMetricsLab() {
  const [lr, setLr] = useState(0.05);
  const [epochs, setEpochs] = useState(45);
  const [l2, setL2] = useState(0);

  const [tp, setTp] = useState(42);
  const [fp, setFp] = useState(8);
  const [fn, setFn] = useState(5);
  const [tn, setTn] = useState(45);

  const fit = useMemo(() => fitGradientDescent(SAMPLE_DATA, { lr, epochs, l2 }), [lr, epochs, l2]);
  const cm = useMemo(() => computeConfusionMetrics({ tp, fp, fn, tn }), [tp, fp, fn, tn]);

  const W = 440;
  const H = 165;
  const pad = 22;

  const lossPoly = useMemo(() => {
    const maxLoss = Math.max(1, ...fit.history.map((h) => h.mse));
    return fit.history
      .map((h, i) => {
        const x = pad + (i / Math.max(1, fit.history.length - 1)) * (W - pad * 2);
        const y = H - pad - (h.mse / maxLoss) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [fit]);

  const lineStartY = H - pad - ((fit.w * 0 + fit.b) / 13) * (H - pad * 2);
  const lineEndY = H - pad - ((fit.w * 6 + fit.b) / 13) * (H - pad * 2);

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Gradient Descent &amp; Ridge L₂ Regression Lab</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tune learning rate α, epochs, and L₂ regularization to inspect fitted model parameters and MSE convergence.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge tone="emerald">ŷ = {fit.w}x + {fit.b}</Badge>
            <Badge tone="amber">Final MSE: {fit.finalMse}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-2">
            Learning rate α:
            <input type="number" step="0.01" min="0.005" max="0.2" value={lr} onChange={(e) => setLr(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
          </label>
          <label className="flex items-center gap-2">
            Epochs:
            <input type="number" min="5" max="150" step="5" value={epochs} onChange={(e) => setEpochs(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
          </label>
          <label className="flex items-center gap-2">
            L₂ Penalty λ:
            <input type="number" min="0" max="2" step="0.1" value={l2} onChange={(e) => setL2(e.target.value)} className="w-20 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono" />
          </label>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
            <p className="mb-1 font-mono text-[11px] uppercase text-[var(--text-muted)]">Fitted Regression Line on Sample Points</p>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
              <line x1={pad} y1={lineStartY} x2={W - pad} y2={lineEndY} stroke="var(--accent-forest)" strokeWidth="2.5" />
              {SAMPLE_DATA.map((p, idx) => {
                const cx = pad + (p.x / 6) * (W - pad * 2);
                const cy = H - pad - (p.y / 13) * (H - pad * 2);
                return <circle key={idx} cx={cx} cy={cy} r="4.5" fill="var(--accent-ochre)" stroke="#161918" strokeWidth="1" />;
              })}
            </svg>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3">
            <p className="mb-1 font-mono text-[11px] uppercase text-[var(--text-muted)]">MSE Training Loss Curve</p>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
              <polyline fill="none" stroke="var(--accent-forest)" strokeWidth="2.5" points={lossPoly} />
            </svg>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Binary Classification Confusion Matrix &amp; Metrics</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Adjust True/False Positives and Negatives to compare Accuracy, Precision, Recall, Specificity, and F₁ score.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          {[
            ["True Positive (TP)", tp, setTp],
            ["False Positive (FP)", fp, setFp],
            ["False Negative (FN)", fn, setFn],
            ["True Negative (TN)", tn, setTn],
          ].map(([label, val, setter]) => (
            <label key={label} className="text-[var(--text-secondary)]">
              {label}
              <input type="number" min={0} value={val} onChange={(e) => setter(e.target.value)} className="mt-1 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono" />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="forest">Accuracy: {cm.accuracy}%</Badge>
          <Badge tone="sky">Precision: {cm.precision}%</Badge>
          <Badge tone="amber">Recall (TPR): {cm.recall}%</Badge>
          <Badge tone="neutral">Specificity (TNR): {cm.specificity}%</Badge>
          <Badge tone="emerald">F₁ Score: {cm.f1}%</Badge>
        </div>
      </Card>
    </div>
  );
}
