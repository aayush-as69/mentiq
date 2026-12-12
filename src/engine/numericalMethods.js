/**
 * Pure safe recursive-descent mathematical expression evaluator & numerical methods solver.
 * Zero `eval()` or `Function()` execution — completely safe against code injection.
 */

const FUNCS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  sqrt: Math.sqrt,
  abs: Math.abs,
};

function tokenize(expr) {
  const src = String(expr || "").replace(/\s+/g, "");
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/[0-9.]/.test(ch)) {
      let num = ch;
      i += 1;
      while (i < src.length && /[0-9.]/.test(src[i])) {
        num += src[i];
        i += 1;
      }
      const val = Number(num);
      if (!Number.isFinite(val)) throw new Error(`Invalid number "${num}".`);
      tokens.push({ type: "num", value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = ch;
      i += 1;
      while (i < src.length && /[a-zA-Z0-9]/.test(src[i])) {
        id += src[i];
        i += 1;
      }
      tokens.push({ type: "id", value: id.toLowerCase() });
      continue;
    }
    if ("+-*/^()".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported mathematical symbol "${ch}".`);
  }
  return tokens;
}

export function evaluateMathExpr(expr, xVal = 0) {
  const tokens = tokenize(expr);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression() {
    let val = parseTerm();
    while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      val = op === "+" ? val + right : val - right;
    }
    return val;
  }

  function parseTerm() {
    let val = parsePower();
    while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/")) {
      const op = consume().value;
      const right = parsePower();
      val = op === "*" ? val * right : val / right;
    }
    return val;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek()?.type === "op" && peek().value === "^") {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === "op" && peek().value === "-") {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === "op" && peek().value === "+") {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of mathematical expression.");
    if (tok.type === "num") {
      consume();
      // Implicit multiplication e.g. `2x` cleanly handled
      if (peek()?.type === "id" || (peek()?.type === "op" && peek().value === "(")) {
        return tok.value * parsePower();
      }
      return tok.value;
    }
    if (tok.type === "op" && tok.value === "(") {
      consume();
      const inner = parseExpression();
      if (consume()?.value !== ")") throw new Error("Missing closing parenthesis `)`.");
      return inner;
    }
    if (tok.type === "id") {
      consume();
      if (tok.value === "x") return xVal;
      if (tok.value === "pi") return Math.PI;
      if (tok.value === "e") return Math.E;
      if (FUNCS[tok.value]) {
        if (consume()?.value !== "(") throw new Error(`Expected "(" after ${tok.value}.`);
        const arg = parseExpression();
        if (consume()?.value !== ")") throw new Error(`Expected ")" after ${tok.value} argument.`);
        return FUNCS[tok.value](arg);
      }
      throw new Error(`Unknown identifier "${tok.value}". Use x, sin, cos, tan, exp, ln, log, sqrt, abs, pi, e.`);
    }
    throw new Error(`Unexpected token "${tok.value}".`);
  }

  const out = parseExpression();
  if (pos < tokens.length) throw new Error(`Unexpected trailing token "${tokens[pos].value}".`);
  return out;
}

export function bisectionMethod(expr, aInput, bInput, tol = 1e-4, maxIter = 20) {
  let a = Number(aInput);
  let b = Number(bInput);
  let fa = evaluateMathExpr(expr, a);
  const fb = evaluateMathExpr(expr, b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) throw new Error("Function must evaluate finitely at both bracket endpoints.");
  if (fa * fb > 0) throw new Error(`Bisection requires opposite signs at bounds: f(${a})=${fa.toFixed(3)}, f(${b})=${fb.toFixed(3)}.`);

  const rows = [];
  let mid = a;
  for (let i = 1; i <= maxIter; i += 1) {
    mid = (a + b) / 2;
    const fmid = evaluateMathExpr(expr, mid);
    const err = Math.abs(b - a) / 2;
    rows.push({ iter: i, a, b, root: mid, fx: fmid, error: err });
    if (Math.abs(fmid) <= tol || err <= tol) break;
    if (fa * fmid <= 0) {
      b = mid;
    } else {
      a = mid;
      fa = fmid;
    }
  }
  return { root: mid, iterations: rows };
}

export function newtonRaphson(expr, x0Input, tol = 1e-5, maxIter = 15) {
  let x = Number(x0Input);
  const rows = [];
  const h = 1e-6;
  for (let i = 1; i <= maxIter; i += 1) {
    const fx = evaluateMathExpr(expr, x);
    const dfx = (evaluateMathExpr(expr, x + h) - evaluateMathExpr(expr, x - h)) / (2 * h);
    if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-12) {
      throw new Error(`Derivative vanished cleanly near x = ${x.toFixed(4)}; pick another initial guess.`);
    }
    const nextX = x - fx / dfx;
    const err = Math.abs(nextX - x);
    rows.push({ iter: i, a: null, b: null, root: nextX, fx: evaluateMathExpr(expr, nextX), error: err });
    x = nextX;
    if (err <= tol) break;
  }
  return { root: x, iterations: rows };
}

export function sampleFunctionCurve(expr, minX = -5, maxX = 5, count = 80) {
  const pts = [];
  const span = Math.max(0.1, maxX - minX);
  for (let i = 0; i <= count; i += 1) {
    const x = minX + (span * i) / count;
    try {
      const y = evaluateMathExpr(expr, x);
      if (Number.isFinite(y) && Math.abs(y) < 1e6) pts.push({ x, y });
    } catch {}
  }
  return pts;
}

export function simpsonIntegral(expr, a, b, segments = 20) {
  const n = Math.max(2, segments % 2 === 0 ? segments : segments + 1);
  const h = (b - a) / n;
  let sum = evaluateMathExpr(expr, a) + evaluateMathExpr(expr, b);
  for (let i = 1; i < n; i += 1) {
    sum += (i % 2 === 0 ? 2 : 4) * evaluateMathExpr(expr, a + i * h);
  }
  return (h / 3) * sum;
}
