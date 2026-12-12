"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { bisectionMethod, newtonRaphson, sampleFunctionCurve, simpsonIntegral } from "@/engine/numericalMethods";

const PRESETS = [
  { label: "x^3 - x - 2", expr: "x^3 - x - 2", a: 1, b: 2, x0: 1.5 },
  { label: "cos(x) - x", expr: "cos(x) - x", a: 0, b: 1.5, x0: 0.7 },
  { label: "x^2 - 2", expr: "x^2 - 2", a: 1, b: 2, x0: 1.4 },
  { label: "sin(x) - 0.5*x", expr: "sin(x) - 0.5*x", a: 1, b: 2.5, x0: 2.0 },
];

export function NumericalPlotter() {
  const [expr, setExpr] = useState("x^3 - x - 2");
  const [method, setMethod] = useState("bisection");
  const [aBound, setABound] = useState(1);
  const [bBound, setBBound] = useState(2);
  const [x0, setX0] = useState(1.5);

  const output = useMemo(() => {
    try {
      const rootRun = method === "newton" ? newtonRaphson(expr, x0, 1e-5, 12) : bisectionMethod(expr, aBound, bBound, 1e-4, 16);
      const minX = Math.min(Number(aBound) || -2, (rootRun.root || 0) - 1.5);
      const maxX = Math.max(Number(bBound) || 3, (rootRun.root || 0) + 1.5);
      const points = sampleFunctionCurve(expr, minX, maxX, 80);
      const integral = simpsonIntegral(expr, Number(aBound) || 0, Number(bBound) || 1, 20);
      return { ok: true, rootRun, points, minX, maxX, integral };
    } catch (err) {
      return { ok: false, error: err.message, points: [], minX: -2, maxX: 4 };
    }
  }, [expr, method, aBound, bBound, x0]);

  const W = 520;
  const H = 220;
  const pad = 24;

  const svgData = useMemo(() => {
    const pts = output.points;
    if (!pts.length) return null;
    const ys = pts.map((p) => p.y).concat(0);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(0.001, output.maxX - output.minX);
    const spanY = Math.max(0.001, maxY - minY);
    const mapX = (x) => pad + ((x - output.minX) / spanX) * (W - pad * 2);
    const mapY = (y) => H - pad - ((y - minY) / spanY) * (H - pad * 2);
    const poly = pts.map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(" ");
    const zeroY = mapY(0);
    const rootX = output.ok && Number.isFinite(output.rootRun.root) ? mapX(output.rootRun.root) : null;
    return { poly, zeroY, rootX };
  }, [output]);

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Numerical Root Finding, Quadrature &amp; Curve Plotter</h2>
            <p className="text-xs text-[var(--text-muted)]">Safe symbolic math engine (supports +, -, *, /, ^, sin, cos, tan, exp, ln, sqrt, pi, e).</p>
          </div>
          <div className="flex gap-1.5 text-xs">
            {[
              ["bisection", "Bisection"],
              ["newton", "Newton-Raphson"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                className={`rounded border px-2.5 py-1 font-medium ${method === id ? "border-[var(--accent-forest)] bg-[var(--accent-forest)] text-[var(--text-on-accent)]" : "border-[var(--border-subtle)] bg-[var(--bg-paper)]"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setExpr(p.expr);
                setABound(p.a);
                setBBound(p.b);
                setX0(p.x0);
              }}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono hover:border-[var(--accent-forest)]"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          <label className="sm:col-span-2 text-[var(--text-secondary)]">
            f(x) =
            <input
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="text-[var(--text-secondary)]">
            {method === "newton" ? "Initial x0" : "Lower bracket a"}
            <input
              type="number"
              step="0.1"
              value={method === "newton" ? x0 : aBound}
              onChange={(e) => (method === "newton" ? setX0(e.target.value) : setABound(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="text-[var(--text-secondary)]">
            Upper bound b (for Bisection / Simpson ∫)
            <input
              type="number"
              step="0.1"
              value={bBound}
              onChange={(e) => setBBound(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-sm"
            />
          </label>
        </div>

        {!output.ok ? (
          <Notice tone="rose">{output.error}</Notice>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone="emerald">Root ≈ {output.rootRun.root.toFixed(6)}</Badge>
                <Badge tone="amber">Iterations: {output.rootRun.iterations.length}</Badge>
                <Badge tone="sky">Simpson ∫[{aBound}, {bBound}] ≈ {output.integral.toFixed(5)}</Badge>
              </div>
              {svgData && (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)]">
                  <line x1={pad} y1={svgData.zeroY} x2={W - pad} y2={svgData.zeroY} stroke="var(--border-strong)" strokeDasharray="4 4" />
                  <polyline fill="none" stroke="var(--accent-forest)" strokeWidth="2.5" points={svgData.poly} />
                  {svgData.rootX !== null && (
                    <circle cx={svgData.rootX} cy={svgData.zeroY} r="5" fill="var(--accent-ochre)" stroke="#161918" strokeWidth="1.5" />
                  )}
                </svg>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="border-b border-[var(--border-subtle)] font-sans text-[var(--text-muted)]">
                  <tr>
                    <th className="py-1 pr-2">k</th>
                    <th className="py-1 pr-2">x_k</th>
                    <th className="py-1 pr-2">f(x_k)</th>
                    <th className="py-1">error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {output.rootRun.iterations.map((row) => (
                    <tr key={row.iter}>
                      <td className="py-1 pr-2">{row.iter}</td>
                      <td className="py-1 pr-2 font-semibold text-[var(--text-primary)]">{row.root.toFixed(5)}</td>
                      <td className="py-1 pr-2">{row.fx.toExponential(1)}</td>
                      <td className="py-1">{row.error.toExponential(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
