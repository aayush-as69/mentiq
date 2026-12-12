// Deterministic answer validation. Never depends on an LLM.
const NUMBER = String.raw`-?\d*\.?\d+`;
/** "20 or -20", "5 and 6", "±3": an answer that offers more than one value is not a single answer. */
const HEDGED = new RegExp(String.raw`${NUMBER}\s*(?:\bor\b|\band\b|\+\s*\/\s*-|±)\s*[-+]?\d*\.?\d+|±\s*\d`, "i");

export function isHedged(raw) {
  return HEDGED.test(String(raw ?? "").replace(/[\u2212\u2013]/g, "-"));
}

export function parseNumber(raw) {
  let s = String(raw ?? "").replace(/[\u2212\u2013]/g, "-").trim();
  // "1,5" is a decimal comma; "1,500" or "12,000" is a thousands separator.
  s = /^-?\d+,\d{1,2}(?!\d)/.test(s) && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, "");
  const frac = s.match(/(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2]);
  const sci = s.match(/(-?\d*\.?\d+)\s*(?:x|×|\*)\s*10\^?\s*(-?\d+)/i);
  if (sci) return Number(sci[1]) * 10 ** Number(sci[2]);
  const plain = s.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/i);
  return plain ? Number(plain[0]) : null;
}

const within = (a, b, tol) => Math.abs(a - b) <= Math.max(Math.abs(b) * tol, 1e-9);

function parseListAnswer(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) return arr.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      // fall through to delimiter split
    }
  }
  return trimmed
    .split(/[,;|]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function normalizeToken(s) {
  return String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\u2212\u2013]/g, "-")
    .replace(/\s+/g, " ");
}

function normalizeComplexity(s) {
  return String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/θ/g, "theta")
    .replace(/ω/g, "omega");
}

function parseJsonObject(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const obj = JSON.parse(trimmed);
    return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
}

export function gradeAnswer(question, answer) {
  const raw = String(answer ?? "").trim();
  const blank = raw === "";

  // Multiple select: expectedAnswer is JSON array or comma-separated IDs like "A,C"
  if (question.type === "multiple_select" && question.options?.length) {
    const expectedIds = [...new Set(parseListAnswer(question.correctAnswer).map((x) => x.toUpperCase()))].sort();
    const chosenIds = [...new Set(parseListAnswer(raw).map((x) => x.toUpperCase()))].filter((id) =>
      question.options.some((o) => o.id === id),
    );
    const sortedChosen = [...chosenIds].sort();
    const isExact = expectedIds.length > 0 && sortedChosen.length === expectedIds.length && sortedChosen.every((v, i) => v === expectedIds[i]);
    const hasWrong = chosenIds.some((id) => !expectedIds.includes(id));
    const hits = chosenIds.filter((id) => expectedIds.includes(id)).length;
    const partialCredit = isExact ? 1 : !hasWrong && expectedIds.length ? hits / expectedIds.length : 0;
    const expectedText = expectedIds
      .map((id) => {
        const opt = question.options.find((o) => o.id === id);
        return opt ? `${opt.id}. ${opt.text}` : id;
      })
      .join("; ");
    return {
      kind: "multiple_select",
      blank: blank || chosenIds.length === 0,
      rawAnswer: raw,
      chosen: sortedChosen,
      chosenText: sortedChosen.join(", "),
      isCorrect: isExact,
      partialCredit,
      expectedText,
      distractorCode: null,
      patternMatch: null,
    };
  }

  // Ordering: expectedAnswer is JSON array / comma-separated sequence in exact order
  if (question.type === "ordering") {
    const expectedOrder = parseListAnswer(question.correctAnswer);
    const chosenOrder = parseListAnswer(raw);
    const isExact =
      expectedOrder.length > 0 &&
      chosenOrder.length === expectedOrder.length &&
      chosenOrder.every((v, i) => normalizeToken(v) === normalizeToken(expectedOrder[i]));
    const matchingPositions = expectedOrder.filter((v, i) => normalizeToken(chosenOrder[i]) === normalizeToken(v)).length;
    return {
      kind: "ordering",
      blank: blank || chosenOrder.length === 0,
      rawAnswer: raw,
      chosen: chosenOrder,
      chosenText: chosenOrder.join(" → "),
      isCorrect: isExact,
      partialCredit: expectedOrder.length ? matchingPositions / expectedOrder.length : 0,
      expectedText: expectedOrder.join(" → "),
      distractorCode: null,
      patternMatch: null,
    };
  }

  // Matching: expectedAnswer is JSON object {"left": "right"}
  if (question.type === "matching") {
    const expectedMap = parseJsonObject(question.correctAnswer) ?? {};
    const chosenMap = parseJsonObject(raw) ?? {};
    const keys = Object.keys(expectedMap);
    const hits = keys.filter((k) => normalizeToken(chosenMap[k]) === normalizeToken(expectedMap[k])).length;
    const isExact = keys.length > 0 && hits === keys.length;
    return {
      kind: "matching",
      blank: blank || Object.keys(chosenMap).length === 0,
      rawAnswer: raw,
      chosen: chosenMap,
      chosenText: Object.entries(chosenMap)
        .map(([k, v]) => `${k} → ${v}`)
        .join("; "),
      isCorrect: isExact,
      partialCredit: keys.length ? hits / keys.length : 0,
      expectedText: keys.map((k) => `${k} → ${expectedMap[k]}`).join("; "),
      distractorCode: null,
      patternMatch: null,
    };
  }

  // True/False or Single-Choice MCQ / Conceptual / Assertion-Reasoning / Code Tracing / Algorithm Analysis with options
  if (question.options?.length) {
    const chosen = raw.toUpperCase();
    const option = question.options.find((o) => o.id === chosen);
    const expected = question.options.find((o) => o.id === question.correctAnswer);
    return {
      kind: "choice",
      blank: blank || !option,
      rawAnswer: raw,
      chosen: option?.id ?? null,
      chosenText: option?.text ?? null,
      isCorrect: chosen === question.correctAnswer,
      expectedText: expected ? `${expected.id}. ${expected.text}` : question.correctAnswer,
      distractorCode: question.distractorMap?.[chosen] ?? null,
      patternMatch: null,
    };
  }

  if (question.type === "true_false") {
    const norm = normalizeToken(raw);
    const exp = normalizeToken(question.correctAnswer);
    const asBool = (v) => (["true", "t", "yes", "1", "a"].includes(v) ? "true" : ["false", "f", "no", "0", "b"].includes(v) ? "false" : null);
    const cBool = asBool(norm);
    const eBool = asBool(exp);
    return {
      kind: "true_false",
      blank: blank || cBool === null,
      rawAnswer: raw,
      chosen: cBool,
      chosenText: cBool === "true" ? "True" : cBool === "false" ? "False" : raw,
      isCorrect: cBool !== null && eBool !== null && cBool === eBool,
      expectedText: eBool === "true" ? "True" : "False",
      distractorCode: null,
      patternMatch: null,
    };
  }

  // Fill in the blank / Exact code tracing / Algorithm complexity string
  if (question.type === "fill_blank" || question.type === "algorithm_analysis" || (question.type === "code_tracing" && !Number.isFinite(Number(question.correctAnswer)))) {
    const accepted = parseListAnswer(question.correctAnswer);
    const normFn = question.type === "algorithm_analysis" ? normalizeComplexity : normalizeToken;
    const isCorrect = !blank && accepted.some((acc) => normFn(raw) === normFn(acc));
    return {
      kind: "text_exact",
      blank,
      rawAnswer: raw,
      chosen: null,
      chosenText: raw,
      isCorrect,
      expectedText: accepted[0] ?? question.correctAnswer,
      distractorCode: null,
      patternMatch: null,
    };
  }

  // Short answer with rubric or keyword guidance (marked self-assessable when rubric is provided!)
  if (question.keywords?.length || question.rubric) {
    const text = raw.toLowerCase();
    const matched = question.keywords?.length
      ? question.keywords.filter((group) => group.some((k) => mentionsWithoutNegation(text, k.toLowerCase())))
      : [];
    const keywordPass = question.keywords?.length ? matched.length === question.keywords.length : false;
    return {
      kind: "text",
      blank,
      rawAnswer: raw,
      chosen: null,
      chosenText: raw,
      isCorrect: !blank && keywordPass,
      selfAssessable: Boolean(question.rubric),
      rubric: question.rubric ?? null,
      expectedText: question.correctAnswer,
      distractorCode: null,
      patternMatch: null,
    };
  }

  const hedged = isHedged(raw);
  const numeric = hedged ? null : parseNumber(raw);
  const expected = Number(question.correctAnswer);
  const tolerance = question.tolerance ?? 0.02;
  return {
    kind: "numeric",
    blank: blank || (numeric === null && !hedged),
    hedged,
    rawAnswer: raw,
    chosen: null,
    chosenText: raw,
    numeric,
    isCorrect: numeric !== null && within(numeric, expected, tolerance),
    expectedText: `${question.correctAnswer}${question.unit ? ` ${question.unit}` : ""}`,
    distractorCode: null,
    patternMatch: numeric === null ? null : (question.wrongPatterns ?? []).find((p) => within(numeric, p.v, 0.04)) ?? null,
  };
}

const NEGATION = /\b(?:not|no|never|neither|nor|cannot|without)\b|n't\b/;

/**
 * True when the keyword appears at least once without a negation in the few words before it,
 * so "it does not increase" doesn't count as saying "increase". A keyword that itself contains a
 * negation ("does not change") is matched as written.
 */
export function mentionsWithoutNegation(text, keyword) {
  if (NEGATION.test(keyword)) return text.includes(keyword);
  let from = 0;
  while (true) {
    const at = text.indexOf(keyword, from);
    if (at === -1) return false;
    const before = text.slice(Math.max(0, at - 30), at).split(/[.;!?]/).pop().trim().split(/\s+/).slice(-3).join(" ");
    if (!NEGATION.test(before)) return true;
    from = at + keyword.length;
  }
}

/** Three progressive hints; explicit hints win, otherwise they are derived from the concept. */
export function getHints(question, concept) {
  if (question.hints?.length) return question.hints.slice(0, 3);
  const idea = concept.keyIdeas?.[0];
  if (!question.options?.length && !question.keywords?.length && Number.isFinite(Number(question.correctAnswer))) {
    return [
      concept.formulas?.[0] ? `Recall the formula: ${concept.formulas[0]}.` : `Recall the key idea: ${idea}`,
      "What values do you know? List them with units and convert to a common unit.",
      "Substitute the values into the formula carefully, then check the sign and units of your answer.",
    ];
  }
  return [
    `Think about this key idea: ${idea}`,
    concept.keyIdeas?.[1] ? `Another useful fact: ${concept.keyIdeas[1]}` : "Underline what the question is really asking.",
    "Rule out the options that contradict these ideas.",
  ];
}

export const solutionText = (question, grade) => `Answer: ${grade?.expectedText ?? question.correctAnswer}. ${question.explanation}`;
