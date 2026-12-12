export const DAY_MS = 86400000;
export const cn = (...classes) => classes.filter(Boolean).join(" ");
export const pct = (v) => `${Math.round((v ?? 0) * 100)}%`;
export const pctNum = (v) => Math.round((v ?? 0) * 100);
export const isoDay = (date) => new Date(date).toISOString().slice(0, 10);

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function relativeDay(date, now = new Date()) {
  if (!date) return "—";
  const diff = Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return diff > 1 ? `In ${diff} days` : `${-diff} days ago`;
}

export const shortDate = (date) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// Distinct editorial status tokens with non-colour symbols for accessibility (WCAG 2.2 AA).
export const STATUS = {
  not_started: {
    label: "Not assessed",
    symbol: "○",
    dot: "bg-[var(--border-strong)]",
    text: "text-[var(--text-muted)]",
    bg: "bg-[var(--bg-subtle)]",
    bar: "bg-[var(--border-strong)]",
    ring: "var(--border-strong)",
  },
  weak: {
    label: "Needs revision",
    symbol: "↻",
    dot: "bg-[var(--accent-crimson)]",
    text: "text-[var(--accent-crimson)]",
    bg: "bg-[var(--accent-crimson-soft)]",
    bar: "bg-[var(--accent-crimson)]",
    ring: "var(--accent-crimson)",
  },
  learning: {
    label: "Developing",
    symbol: "◐",
    dot: "bg-[var(--accent-ochre)]",
    text: "text-[var(--text-primary)]",
    bg: "bg-[var(--accent-ochre-soft)]",
    bar: "bg-[var(--accent-ochre)]",
    ring: "var(--accent-ochre)",
  },
  mastered: {
    label: "Strong",
    symbol: "✓",
    dot: "bg-[var(--accent-sage)]",
    text: "text-[var(--accent-forest)]",
    bg: "bg-[var(--accent-sage-soft)]",
    bar: "bg-[var(--accent-sage)]",
    ring: "var(--accent-sage)",
  },
};

export const DIFFICULTY_LABELS = { 1: "Easy", 2: "Medium", 3: "Hard", 4: "Advanced" };

export const ERROR_TYPES = {
  none: { label: "Correct", tone: "emerald", hint: "" },
  misconception: { label: "Misconception", tone: "rose", hint: "An incorrect mental model" },
  knowledge_gap: { label: "Knowledge gap", tone: "amber", hint: "The concept isn't known yet" },
  calculation_error: { label: "Calculation error", tone: "sky", hint: "Understood the concept, slipped on arithmetic or units" },
  careless_error: { label: "Careless error", tone: "slate", hint: "Likely an isolated slip" },
};

export const MISTAKE_CATEGORIES = {
  conceptual_misunderstanding: "Conceptual misunderstanding",
  calculation_error: "Calculation error",
  missing_prerequisite: "Missing prerequisite",
  incorrect_procedure: "Incorrect procedure",
  incomplete_answer: "Incomplete answer",
  possible_careless_error: "Possible careless error",
  unclassified: "Needs review",
};

export const TYPE_LABELS = {
  mcq: "Multiple choice",
  multiple_select: "Multiple select",
  true_false: "True / False",
  fill_blank: "Fill in the blank",
  matching: "Matching",
  ordering: "Ordering",
  code_tracing: "Code tracing",
  algorithm_analysis: "Algorithm analysis",
  conceptual: "Conceptual",
  numerical: "Numerical",
  application: "Application",
  assertion_reasoning: "Assertion–reasoning",
  short_answer: "Short answer",
};

export const TREND = {
  improving: { label: "Improving", icon: "↗", text: "text-[var(--accent-sage)]" },
  steady: { label: "Steady", icon: "→", text: "text-[var(--text-muted)]" },
  declining: { label: "Declining", icon: "↘", text: "text-[var(--accent-crimson)]" },
  new: { label: "Forming", icon: "·", text: "text-[var(--text-muted)]" },
};

export const RISK = {
  none: { label: "None", text: "text-[var(--accent-sage)]" },
  low: { label: "Low", text: "text-[var(--accent-sky)]" },
  medium: { label: "Medium", text: "text-[var(--accent-ochre)]" },
  high: { label: "High", text: "text-[var(--accent-crimson)]" },
};
