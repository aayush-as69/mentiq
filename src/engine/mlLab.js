/**
 * Pure deterministic Machine Learning lab engine:
 * - 1D Linear / Ridge regression via batch gradient descent (MSE loss trace)
 * - Binary classification confusion-matrix metrics (Accuracy, Precision, Recall, F1, Specificity)
 */

export function fitGradientDescent(points = [], { lr = 0.05, epochs = 40, l2 = 0 } = {}) {
  const clean = (points ?? [])
    .map((p) => ({ x: Number(p.x), y: Number(p.y) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!clean.length) throw new Error("Provide at least one (x, y) data point.");

  const alpha = Math.max(0.001, Math.min(0.25, Number(lr) || 0.05));
  const steps = Math.max(1, Math.min(200, Math.floor(Number(epochs) || 40)));
  const reg = Math.max(0, Math.min(5, Number(l2) || 0));
  const n = clean.length;

  let w = 0;
  let b = 0;
  const history = [];

  for (let e = 1; e <= steps; e += 1) {
    let dw = 0;
    let db = 0;
    let sqErr = 0;
    for (const p of clean) {
      const pred = w * p.x + b;
      const err = pred - p.y;
      sqErr += err * err;
      dw += (2 / n) * err * p.x;
      db += (2 / n) * err;
    }
    dw += 2 * reg * w;
    w -= alpha * dw;
    b -= alpha * db;
    const mse = sqErr / n;
    history.push({
      epoch: e,
      w: Math.round(w * 10000) / 10000,
      b: Math.round(b * 10000) / 10000,
      mse: Math.round(mse * 10000) / 10000,
    });
  }

  return {
    w: Math.round(w * 10000) / 10000,
    b: Math.round(b * 10000) / 10000,
    finalMse: history[history.length - 1].mse,
    history,
  };
}

export function computeConfusionMetrics({ tp = 0, fp = 0, fn = 0, tn = 0 } = {}) {
  const TP = Math.max(0, Math.floor(Number(tp) || 0));
  const FP = Math.max(0, Math.floor(Number(fp) || 0));
  const FN = Math.max(0, Math.floor(Number(fn) || 0));
  const TN = Math.max(0, Math.floor(Number(tn) || 0));
  const total = TP + FP + FN + TN;

  const accuracy = total ? (TP + TN) / total : 0;
  const precision = TP + FP ? TP / (TP + FP) : 0;
  const recall = TP + FN ? TP / (TP + FN) : 0;
  const specificity = TN + FP ? TN / (TN + FP) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;

  const pct = (v) => Math.round(v * 1000) / 10;
  return {
    total,
    accuracy: pct(accuracy),
    precision: pct(precision),
    recall: pct(recall),
    specificity: pct(specificity),
    f1: pct(f1),
  };
}
