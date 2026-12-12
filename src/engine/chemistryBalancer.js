/**
 * Pure deterministic Stoichiometry & Exact Chemical Equation Balancer (Rational Gaussian Elimination).
 */

export const ATOMIC_MASSES = {
  H: 1.008, He: 4.003, Li: 6.94, Be: 9.012, B: 10.81, C: 12.011, N: 14.007, O: 15.999,
  F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06,
  Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Cr: 51.996, Mn: 54.938, Fe: 55.845,
  Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Br: 79.904, Ag: 107.868, I: 126.904, Ba: 137.327, Pb: 207.2,
};

export function parseFormulaCounts(formula) {
  const s = String(formula || "").trim().replace(/\s+/g, "");
  if (!s) throw new Error("Empty chemical formula.");
  const stack = [{}];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (ch === "(" || ch === "[") {
      stack.push({});
      i += 1;
    } else if (ch === ")" || ch === "]") {
      if (stack.length < 2) throw new Error(`Unmatched closing bracket in "${formula}".`);
      i += 1;
      let multStr = "";
      while (i < s.length && /\d/.test(s[i])) multStr += s[i++];
      const mult = multStr ? Number(multStr) : 1;
      const top = stack.pop();
      const parent = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        parent[el] = (parent[el] || 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let el = ch;
      i += 1;
      while (i < s.length && /[a-z]/.test(s[i])) el += s[i++];
      let numStr = "";
      while (i < s.length && /\d/.test(s[i])) numStr += s[i++];
      const cnt = numStr ? Number(numStr) : 1;
      const top = stack[stack.length - 1];
      top[el] = (top[el] || 0) + cnt;
    } else {
      throw new Error(`Invalid character "${ch}" in formula "${formula}".`);
    }
  }
  if (stack.length !== 1) throw new Error(`Unclosed bracket in "${formula}".`);
  return stack[0];
}

export function computeMolarMass(formula) {
  const counts = parseFormulaCounts(formula);
  let total = 0;
  for (const [el, cnt] of Object.entries(counts)) {
    const m = ATOMIC_MASSES[el];
    if (!m) throw new Error(`Unsupported element "${el}" in molar mass table.`);
    total += m * cnt;
  }
  return {
    formula: String(formula).trim(),
    counts,
    molarMass: Math.round(total * 100) / 100,
  };
}

const gcd = (a, b) => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
const lcm = (a, b) => (a === 0n || b === 0n ? 0n : (a / gcd(a, b)) * b < 0n ? -((a / gcd(a, b)) * b) : (a / gcd(a, b)) * b);

function normFrac(n, d) {
  if (d === 0n) throw new Error("Division by zero during matrix reduction.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return [n / g, d / g];
}

export function balanceChemicalEquation(input) {
  const parts = String(input || "").split(/->|=/);
  if (parts.length !== 2) throw new Error("Use `->` or `=` between reactants and products (e.g. Fe + O2 -> Fe2O3).");
  const reactants = parts[0].split("+").map((s) => s.trim().replace(/^\d+\s*/, "")).filter(Boolean);
  const products = parts[1].split("+").map((s) => s.trim().replace(/^\d+\s*/, "")).filter(Boolean);
  if (!reactants.length || !products.length) throw new Error("Provide at least one reactant and one product.");

  const species = [...reactants, ...products];
  const parsed = species.map((sp) => parseFormulaCounts(sp));
  const elements = [...new Set(parsed.flatMap((c) => Object.keys(c)))];

  // Build element conservation matrix over BigInt fractions [num, den]
  const cols = species.length;
  const mat = elements.map((el) =>
    parsed.map((c, j) => {
      const v = BigInt(c[el] || 0);
      return [j < reactants.length ? v : -v, 1n];
    }),
  );

  // RREF
  let pivotRow = 0;
  const pivotCols = [];
  for (let col = 0; col < cols && pivotRow < mat.length; col += 1) {
    let sel = -1;
    for (let r = pivotRow; r < mat.length; r += 1) {
      if (mat[r][col][0] !== 0n) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;
    [mat[pivotRow], mat[sel]] = [mat[sel], mat[pivotRow]];
    const pv = mat[pivotRow][col];
    for (let j = col; j < cols; j += 1) {
      mat[pivotRow][j] = normFrac(mat[pivotRow][j][0] * pv[1], mat[pivotRow][j][1] * pv[0]);
    }
    for (let r = 0; r < mat.length; r += 1) {
      if (r === pivotRow || mat[r][col][0] === 0n) continue;
      const factor = mat[r][col];
      for (let j = col; j < cols; j += 1) {
        const subN = factor[0] * mat[pivotRow][j][0];
        const subD = factor[1] * mat[pivotRow][j][1];
        const [aN, aD] = mat[r][j];
        mat[r][j] = normFrac(aN * subD - subN * aD, aD * subD);
      }
    }
    pivotCols.push(col);
    pivotRow += 1;
  }

  const freeCols = [];
  for (let c = 0; c < cols; c += 1) {
    if (!pivotCols.includes(c)) freeCols.push(c);
  }
  if (freeCols.length !== 1) {
    throw new Error("Equation cannot be uniquely balanced (check formulas on both sides).");
  }

  const freeCol = freeCols[0];
  const vec = Array.from({ length: cols }, () => [0n, 1n]);
  vec[freeCol] = [1n, 1n];
  pivotCols.forEach((pCol, rIdx) => {
    const val = mat[rIdx][freeCol];
    vec[pCol] = [-val[0], val[1]];
  });

  let mult = 1n;
  for (const [, d] of vec) mult = lcm(mult, d);
  let ints = vec.map(([n, d]) => (n * mult) / d);
  if (ints[0] < 0n) ints = ints.map((x) => -x);
  if (ints.some((x) => x <= 0n)) {
    throw new Error("Equation yields non-positive stoichiometric coefficients; verify reactants and products.");
  }
  const coeffs = ints.map(Number);
  const fmtSide = (list, offset) =>
    list.map((sp, i) => `${coeffs[offset + i] === 1 ? "" : `${coeffs[offset + i]} `}${sp}`).join(" + ");

  return {
    reactants,
    products,
    coeffs,
    balanced: `${fmtSide(reactants, 0)} -> ${fmtSide(products, reactants.length)}`,
  };
}
