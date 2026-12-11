// The study pack format. A pack is one JSON file that holds a whole subject: its chapters, concepts,
// questions, misconceptions, a mock exam, short notes and links to free outside material.
// Packs can come from anywhere (a file a friend shares, the online catalogue), so everything is
// checked here before any of it reaches the database. Plain imports only: scripts and tests use it too.
import { z } from "zod";

export const PACK_FORMAT = 1;
export const MAX_PACK_BYTES = 5 * 1024 * 1024;

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/, "use lowercase letters, digits and dashes (2 to 59 characters)");
const code = z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,38}$/, "use capital letters, digits and dashes (2 to 39 characters)");
const text = (max) => z.string().trim().min(1).max(max);
const list = (item, max) => z.array(item).max(max).default([]);
const difficulty = z.number().int().min(1).max(4);
const httpsUrl = z.string().max(500).url().refine((u) => u.startsWith("https://"), "links must start with https://");
// Trigger patterns run against what the learner writes, so keep them short and make sure they compile.
const pattern = z.string().min(1).max(200).refine((p) => {
  try {
    new RegExp(p, "i");
    return true;
  } catch {
    return false;
  }
}, "is not a valid regular expression");

const subject = z.object({
  slug,
  name: text(120),
  grade: z.number().int().min(1).max(20).nullable().optional(),
  curriculum: text(60),
  description: z.string().max(1000).optional(),
});

const chapter = z.object({ slug, name: text(120), description: z.string().max(1000).optional() });

const concept = z.object({
  slug, chapter: slug, name: text(120), topic: z.string().max(80).optional(), d: difficulty,
  summary: text(2000), ideas: list(text(400), 20), formulas: list(text(200), 20), intuition: z.string().max(1000).optional(),
  subs: list(text(120), 20), kw: list(text(80), 40), prereq: list(slug, 20), related: list(slug, 20),
});

const option = z.object({ id: z.string().regex(/^[A-H]$/), text: text(500) });

const question = z.object({
  code, concept: slug, d: difficulty,
  type: z.enum(["mcq", "numerical", "short_answer", "conceptual", "assertion_reasoning", "application"]),
  prompt: text(2000), options: z.array(option).min(2).max(8).optional(), answer: text(300),
  tol: z.number().min(0).max(1).optional(), unit: z.string().max(24).optional(),
  keywords: z.array(z.array(text(80)).min(1).max(20)).min(1).max(10).optional(),
  explanation: text(3000), hints: list(text(400), 3),
  mis: list(code, 10), dm: z.record(z.string().regex(/^[A-H]$/), code).default({}),
  wp: list(z.object({ v: z.number(), err: z.enum(["calculation", "misconception"]), m: code.optional(), note: z.string().max(300).optional() }), 10),
  sub: z.string().max(120).optional(), obj: text(300), secs: z.number().int().min(5).max(1800).optional(),
  diag: z.boolean().optional(), reason: z.boolean().optional(),
});

const misconception = z.object({
  code, concept: slug, name: text(200), description: text(1000), triggers: list(pattern, 20), severity: z.number().int().min(1).max(3),
  base: z.number().min(0).max(1).default(0.85), correct: text(1500), steps: list(text(300), 10), related: list(code, 20),
});

const exam = z.object({
  title: text(160), durationMinutes: z.number().int().min(5).max(300), questionCount: z.number().int().min(1).max(200),
  distribution: z.record(z.enum(["1", "2", "3", "4"]), z.number().min(0).max(1)),
});

const note = z.object({ concept: slug.nullable().optional(), title: text(160), markdown: text(20000) });
const link = z.object({ concept: slug.nullable().optional(), title: text(200), url: httpsUrl });

const audience = z.object({
  level: z.enum(["school", "college", "other"]),
  board: z.string().max(60).nullable().optional(),
  grade: z.number().int().min(1).max(20).nullable().optional(),
  course: z.string().max(60).nullable().optional(),
  branch: z.string().max(60).nullable().optional(),
  year: z.number().int().min(1).max(8).nullable().optional(),
});

export const packSchema = z.object({
  format: z.literal(PACK_FORMAT),
  id: slug,
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "use a version like 1.0.0"),
  name: text(120),
  description: text(1000),
  audience,
  author: text(120),
  licence: text(60),
  subject,
  chapters: z.array(chapter).min(1).max(100),
  concepts: z.array(concept).min(1).max(1000),
  questions: z.array(question).min(1).max(10000),
  misconceptions: list(misconception, 1000),
  exam,
  notes: list(note, 2000),
  links: list(link, 2000),
});

function dupes(values) {
  const seen = new Set();
  return [...new Set(values.filter((v) => (seen.has(v) ? true : (seen.add(v), false))))];
}

/** Checks that everything a pack refers to exists inside the same pack. Returns a list of problems. */
export function crossCheck(pack) {
  const problems = [];
  const add = (msg) => problems.length < 20 && problems.push(msg);
  const chapters = new Set(pack.chapters.map((c) => c.slug));
  const concepts = new Set(pack.concepts.map((c) => c.slug));
  const questions = new Set(pack.questions.map((q) => q.code));
  const misconceptions = new Set(pack.misconceptions.map((m) => m.code));

  for (const d of dupes(pack.chapters.map((c) => c.slug))) add(`chapter "${d}" appears twice`);
  for (const d of dupes(pack.concepts.map((c) => c.slug))) add(`concept "${d}" appears twice`);
  for (const d of dupes(pack.questions.map((q) => q.code))) add(`question "${d}" appears twice`);
  for (const d of dupes(pack.misconceptions.map((m) => m.code))) add(`misconception "${d}" appears twice`);
  if (chapters.has(pack.subject.slug) || concepts.has(pack.subject.slug)) add("the subject slug is also used for a chapter or concept");

  for (const c of pack.concepts) {
    if (!chapters.has(c.chapter)) add(`concept "${c.slug}" is in unknown chapter "${c.chapter}"`);
    for (const p of [...c.prereq, ...c.related]) if (!concepts.has(p)) add(`concept "${c.slug}" links to unknown concept "${p}"`);
  }
  for (const q of pack.questions) {
    if (!concepts.has(q.concept)) add(`question "${q.code}" is about unknown concept "${q.concept}"`);
    for (const m of [...q.mis, ...Object.values(q.dm), ...q.wp.map((w) => w.m).filter(Boolean)]) {
      if (!misconceptions.has(m)) add(`question "${q.code}" refers to unknown misconception "${m}"`);
    }
    if (q.options) {
      const ids = q.options.map((o) => o.id);
      if (dupes(ids).length) add(`question "${q.code}" repeats an option letter`);
      if (!ids.includes(q.answer)) add(`question "${q.code}" has answer "${q.answer}", which is not one of its options`);
      for (const id of Object.keys(q.dm)) if (!ids.includes(id)) add(`question "${q.code}" maps unknown option "${id}"`);
    } else if (!q.keywords && !Number.isFinite(Number(q.answer))) {
      add(`question "${q.code}" has no options or keywords, so its answer must be a number`);
    }
  }
  for (const m of pack.misconceptions) {
    if (!concepts.has(m.concept)) add(`misconception "${m.code}" is about unknown concept "${m.concept}"`);
    for (const r of m.related) if (!questions.has(r)) add(`misconception "${m.code}" refers to unknown question "${r}"`);
  }
  for (const item of [...pack.notes, ...pack.links]) {
    if (item.concept && !concepts.has(item.concept)) add(`"${item.title}" is attached to unknown concept "${item.concept}"`);
  }
  if (pack.exam.questionCount > pack.questions.length) add("the mock exam asks for more questions than the pack has");
  return problems;
}

/** Parses and checks a pack. Throws an Error with a readable message when something is wrong. */
export function parsePack(input) {
  const result = packSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`This isn't a valid Mentiq pack: ${issue.path.join(".") || "file"} ${issue.message}.`);
  }
  const problems = crossCheck(result.data);
  if (problems.length) throw new Error(`This pack has problems: ${problems.slice(0, 3).join("; ")}.`);
  return result.data;
}

/** Default expected solving time (seconds) per question type and difficulty, for questions without `secs`. */
export function estimateSeconds(type, d) {
  const base = { mcq: 40, conceptual: 60, assertion_reasoning: 75, short_answer: 70, numerical: 110, application: 150 }[type] ?? 60;
  return Math.round(base * (0.85 + d * 0.15));
}
