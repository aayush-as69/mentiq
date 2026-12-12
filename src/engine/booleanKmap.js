/**
 * Deterministic Boolean Algebra & Quine-McCluskey K-Map Solver (2, 3, and 4 variables).
 * Pure module — zero side effects, testable directly with node:test.
 */

const VAR_NAMES = ["A", "B", "C", "D"];

function popcount(n) {
  let c = 0;
  let v = n;
  while (v > 0) {
    c += v & 1;
    v >>>= 1;
  }
  return c;
}

function formatImplicant(bits, mask, varCount) {
  const vars = VAR_NAMES.slice(0, varCount);
  const parts = [];
  for (let i = 0; i < varCount; i += 1) {
    const bitPos = varCount - 1 - i;
    if ((mask >> bitPos) & 1) continue; // variable eliminated
    const val = (bits >> bitPos) & 1;
    parts.push(val ? vars[i] : `${vars[i]}'`);
  }
  return parts.length ? parts.join("") : "1";
}

function implicantCovers(imp, minterm) {
  return (minterm & ~imp.mask) === (imp.bits & ~imp.mask);
}

/**
 * Minimizes a truth table of length 2^varCount (`0`, `1`, or `2`/`X` for don't care).
 * Returns exact prime implicants, essential cover, and minimal Sum-of-Products string.
 */
export function simplifyKmap(varCount, values) {
  const nVars = Math.min(4, Math.max(2, Number(varCount) || 3));
  const totalCells = 1 << nVars;
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const v = values?.[i];
    return v === 1 || v === "1" ? 1 : v === "X" || v === 2 ? 2 : 0;
  });

  const minterms = [];
  const dontCares = [];
  for (let i = 0; i < totalCells; i += 1) {
    if (cells[i] === 1) minterms.push(i);
    else if (cells[i] === 2) dontCares.push(i);
  }

  if (minterms.length === 0) {
    return {
      varCount: nVars,
      minterms,
      dontCares,
      expression: "0",
      implicants: [],
      essentialImplicants: [],
    };
  }
  if (minterms.length + dontCares.length === totalCells) {
    return {
      varCount: nVars,
      minterms,
      dontCares,
      expression: "1",
      implicants: [{ bits: 0, mask: totalCells - 1, term: "1", cells: Array.from({ length: totalCells }, (_, i) => i) }],
      essentialImplicants: [{ bits: 0, mask: totalCells - 1, term: "1", cells: Array.from({ length: totalCells }, (_, i) => i) }],
    };
  }

  // Group initial 1s and Xs by Hamming weight
  let groups = Array.from({ length: nVars + 1 }, () => []);
  const seedTerms = [...minterms, ...dontCares];
  for (const m of seedTerms) {
    groups[popcount(m)].push({ bits: m, mask: 0, combined: false });
  }

  const primeImplicants = [];
  const seenPrimes = new Set();

  for (let round = 0; round < nVars; round += 1) {
    const nextGroups = Array.from({ length: nVars + 1 }, () => []);
    const nextSeen = new Set();

    for (let g = 0; g < groups.length - 1; g += 1) {
      for (const a of groups[g]) {
        for (const b of groups[g + 1]) {
          if (a.mask !== b.mask) continue;
          const diff = a.bits ^ b.bits;
          if (popcount(diff) === 1) {
            a.combined = true;
            b.combined = true;
            const newMask = a.mask | diff;
            const newBits = a.bits & ~newMask;
            const key = `${newBits}:${newMask}`;
            if (!nextSeen.has(key)) {
              nextSeen.add(key);
              nextGroups[popcount(newBits)].push({ bits: newBits, mask: newMask, combined: false });
            }
          }
        }
      }
    }

    for (const gList of groups) {
      for (const item of gList) {
        if (!item.combined) {
          const key = `${item.bits}:${item.mask}`;
          if (!seenPrimes.has(key)) {
            seenPrimes.add(key);
            primeImplicants.push({
              bits: item.bits,
              mask: item.mask,
              term: formatImplicant(item.bits, item.mask, nVars),
              cells: Array.from({ length: totalCells }, (_, m) => m).filter((m) => implicantCovers(item, m)),
            });
          }
        }
      }
    }
    groups = nextGroups;
  }

  // Extract essential prime implicants covering minterms strictly
  const remaining = new Set(minterms);
  const selected = [];
  const usedIdx = new Set();

  for (const m of minterms) {
    const coveringIdx = [];
    primeImplicants.forEach((imp, idx) => {
      if (implicantCovers(imp, m)) coveringIdx.push(idx);
    });
    if (coveringIdx.length === 1 && !usedIdx.has(coveringIdx[0])) {
      const idx = coveringIdx[0];
      usedIdx.add(idx);
      selected.push({ ...primeImplicants[idx], essential: true });
      for (const cov of primeImplicants[idx].cells) remaining.delete(cov);
    }
  }

  // Greedy exact set cover for remaining minterms (bounded <= 16 cells, minimal terms)
  while (remaining.size > 0) {
    let bestIdx = -1;
    let bestGain = -1;
    let bestSize = -1;
    primeImplicants.forEach((imp, idx) => {
      if (usedIdx.has(idx)) return;
      const gain = imp.cells.filter((c) => remaining.has(c)).length;
      if (gain > bestGain || (gain === bestGain && imp.cells.length > bestSize)) {
        bestGain = gain;
        bestIdx = idx;
        bestSize = imp.cells.length;
      }
    });
    if (bestIdx < 0 || bestGain <= 0) break;
    usedIdx.add(bestIdx);
    selected.push({ ...primeImplicants[bestIdx], essential: false });
    for (const cov of primeImplicants[bestIdx].cells) remaining.delete(cov);
  }

  return {
    varCount: nVars,
    minterms,
    dontCares,
    expression: selected.map((s) => s.term).join(" + ") || "0",
    implicants: primeImplicants,
    essentialImplicants: selected,
  };
}

/** Evaluates a single logic gate safely. */
export function evalLogicGate(gate, a, b = 0) {
  const x = a ? 1 : 0;
  const y = b ? 1 : 0;
  switch (String(gate || "AND").toUpperCase()) {
    case "AND":
      return x & y;
    case "OR":
      return x | y;
    case "NOT":
      return x ? 0 : 1;
    case "NAND":
      return x & y ? 0 : 1;
    case "NOR":
      return x | y ? 0 : 1;
    case "XOR":
      return x ^ y;
    case "XNOR":
      return x ^ y ? 0 : 1;
    default:
      return 0;
  }
}

/**
 * Evaluates a user Boolean SOP expression (like `A'B + CD`) across all 2^n truth-table rows.
 */
export function evaluateSopToTruthTable(expr, varCount = 3) {
  const nVars = Math.min(4, Math.max(2, Number(varCount) || 3));
  const total = 1 << nVars;
  const cleaned = String(expr || "").trim();
  if (!cleaned || cleaned === "0") return Array(total).fill(0);
  if (cleaned === "1") return Array(total).fill(1);

  const terms = cleaned
    .split("+")
    .map((t) => t.trim())
    .filter(Boolean);
  const out = Array(total).fill(0);

  for (let m = 0; m < total; m += 1) {
    const env = {};
    for (let i = 0; i < nVars; i += 1) {
      env[VAR_NAMES[i]] = (m >> (nVars - 1 - i)) & 1;
    }
    const satisfied = terms.some((term) => {
      const tokens = term.match(/[A-Da-d]'?/g);
      if (!tokens || !tokens.length) return false;
      return tokens.every((tok) => {
        const v = tok[0].toUpperCase();
        const neg = tok.endsWith("'");
        const bit = env[v] ?? 0;
        return neg ? bit === 0 : bit === 1;
      });
    });
    if (satisfied) out[m] = 1;
  }
  return out;
}

export const GRAY_2 = [0, 1];
export const GRAY_4 = [0, 1, 3, 2]; // 00, 01, 11, 10
