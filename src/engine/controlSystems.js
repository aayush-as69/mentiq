/**
 * Pure deterministic Control Systems analysis engine:
 * - Analytical 2nd-order unit step response (underdamped, critically damped, overdamped)
 * - Routh-Hurwitz stability array & right-half-plane root counter
 */

export function simulateSecondOrderStep(wnInput = 4, zetaInput = 0.35, duration = 5, count = 61) {
  const wn = Math.max(0.2, Math.min(50, Number(wnInput) || 4));
  const zeta = Math.max(0.02, Math.min(3, Number(zetaInput) || 0.35));
  const T = Math.max(1, Math.min(30, Number(duration) || 5));
  const N = Math.max(16, Math.min(200, Math.floor(Number(count) || 61)));

  const points = [];
  for (let i = 0; i < N; i += 1) {
    const t = (T * i) / (N - 1);
    let y = 1;
    if (zeta < 0.999) {
      const sq = Math.sqrt(1 - zeta * zeta);
      const wd = wn * sq;
      y = 1 - Math.exp(-zeta * wn * t) * (Math.cos(wd * t) + (zeta / sq) * Math.sin(wd * t));
    } else if (Math.abs(zeta - 1) <= 0.001) {
      y = 1 - Math.exp(-wn * t) * (1 + wn * t);
    } else {
      const sq = Math.sqrt(zeta * zeta - 1);
      const s1 = wn * (-zeta + sq);
      const s2 = wn * (-zeta - sq);
      y = 1 + (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s1 - s2);
    }
    points.push({ t: Math.round(t * 1000) / 1000, y: Math.round(y * 10000) / 10000 });
  }

  const overshootPct =
    zeta < 1 ? Math.round(Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)) * 10000) / 100 : 0;
  const peakTime = zeta < 1 ? Math.round((Math.PI / (wn * Math.sqrt(1 - zeta * zeta))) * 1000) / 1000 : null;
  const settlingTime = Math.round((4 / (zeta * wn)) * 1000) / 1000;
  const regime = zeta < 0.999 ? "Underdamped" : Math.abs(zeta - 1) <= 0.001 ? "Critically Damped" : "Overdamped";

  return { wn, zeta, regime, overshootPct, peakTime, settlingTime, points };
}

export function routhHurwitzTable(coeffsInput = [1, 3, 2, 1]) {
  const coeffs = (Array.isArray(coeffsInput) ? coeffsInput : String(coeffsInput).split(/[\s,;]+/).map(Number))
    .filter((x) => Number.isFinite(x));
  if (coeffs.length < 2) {
    throw new Error("Provide at least 2 polynomial coefficients (e.g. 1, 3, 2, 1).");
  }
  const n = coeffs.length - 1;
  const cols = Math.ceil(coeffs.length / 2);
  const rows = [];

  const r0 = Array.from({ length: cols }, (_, j) => coeffs[j * 2] ?? 0);
  const r1 = Array.from({ length: cols }, (_, j) => coeffs[j * 2 + 1] ?? 0);
  rows.push(r0, r1);

  for (let i = 2; i <= n; i += 1) {
    const prev2 = rows[i - 2];
    const prev1 = rows[i - 1];
    let pivot = prev1[0];
    if (Math.abs(pivot) < 1e-9) pivot = 1e-6; // epsilon shift for marginal zero pivot
    const row = [];
    for (let j = 0; j < cols - 1; j += 1) {
      row.push((pivot * (prev2[j + 1] ?? 0) - (prev2[0] ?? 0) * (prev1[j + 1] ?? 0)) / pivot);
    }
    row.push(0);
    rows.push(row);
  }

  const firstCol = rows.map((r) => Math.round(r[0] * 10000) / 10000);
  let signChanges = 0;
  for (let i = 1; i < firstCol.length; i += 1) {
    if (firstCol[i - 1] * firstCol[i] < 0) signChanges += 1;
  }

  const hasZeroOrNeg = firstCol.some((v) => v <= 0);
  const status = signChanges > 0 ? "Unstable" : hasZeroOrNeg ? "Marginally Stable / Boundary" : "Asymptotically Stable";

  return {
    degree: n,
    firstCol,
    signChanges,
    status,
    rows: rows.map((r, i) => ({ power: n - i, values: r.map((v) => Math.round(v * 1000) / 1000) })),
  };
}
