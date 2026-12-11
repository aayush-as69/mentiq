import { db } from "@/db";
import * as t from "@/db/schema";

const TTL_MS = 60_000;
// Kept on globalThis: route handlers and pages load separate copies of this module, and an install in one
// must clear the cache that the other reads.
const shared = (globalThis.__mentiqSyllabus ??= { cache: null, cachedAt: 0 });

/** Call after admin edits so the next read reloads the syllabus. */
export function invalidateSyllabus() {
  shared.cache = null;
}

async function load() {
  const [subjects, chapters, concepts, deps, questions, misconceptions, packs] = await Promise.all([
    db.select().from(t.subjects).orderBy(t.subjects.id),
    db.select().from(t.chapters),
    db.select().from(t.concepts),
    db.select().from(t.conceptDependencies),
    db.select().from(t.questions),
    db.select().from(t.misconceptions),
    db.select({ packId: t.installedPacks.packId, version: t.installedPacks.version, subjectId: t.installedPacks.subjectId, audience: t.installedPacks.audience }).from(t.installedPacks),
  ]);

  const chapterById = Object.fromEntries(chapters.map((c) => [c.id, c]));
  const idToSlug = Object.fromEntries(concepts.map((c) => [c.id, c.slug]));
  const packBySubject = Object.fromEntries(packs.map((p) => [p.subjectId, p]));

  const enriched = concepts
    .map((c) => ({
      ...c,
      subjectId: chapterById[c.chapterId]?.subjectId,
      chapterSlug: chapterById[c.chapterId]?.slug,
      chapterName: chapterById[c.chapterId]?.name,
      chapterPosition: chapterById[c.chapterId]?.position ?? 0,
      prerequisites: deps.filter((d) => d.conceptId === c.id && d.kind === "prerequisite").map((d) => idToSlug[d.relatedConceptId]),
      dependents: deps.filter((d) => d.relatedConceptId === c.id && d.kind === "prerequisite").map((d) => idToSlug[d.conceptId]),
      related: deps.filter((d) => d.conceptId === c.id && d.kind === "related").map((d) => idToSlug[d.relatedConceptId]),
    }))
    .sort((a, b) => a.chapterPosition - b.chapterPosition || a.position - b.position);

  const conceptBySlug = Object.fromEntries(enriched.map((c) => [c.slug, c]));
  const conceptById = Object.fromEntries(enriched.map((c) => [c.id, c]));
  const libs = misconceptions.map((m) => ({ ...m, subjectId: conceptById[m.conceptId]?.subjectId, conceptSlug: idToSlug[m.conceptId], conceptName: conceptById[m.conceptId]?.name }));
  const qs = questions.map((q) => ({ ...q, subjectId: conceptById[q.conceptId]?.subjectId, conceptSlug: idToSlug[q.conceptId], conceptName: conceptById[q.conceptId]?.name }));
  for (const c of enriched) c.misconceptionCodes = libs.filter((m) => m.conceptId === c.id).map((m) => m.code);
  const sortedChapters = chapters.sort((a, b) => a.position - b.position).map((ch) => ({ ...ch, concepts: enriched.filter((c) => c.chapterId === ch.id) }));

  // Lookups by id, slug or code work across every installed subject (they are unique across packs);
  // the lists are per subject, so practice, exams and pages only ever see the subject that is open.
  const maps = {
    subjects: subjects.map((s) => ({ ...s, pack: packBySubject[s.id] ?? null })),
    conceptBySlug, conceptById,
    questionById: Object.fromEntries(qs.map((q) => [q.id, q])),
    misconceptionByCode: Object.fromEntries(libs.map((m) => [m.code, m])),
    misconceptionById: Object.fromEntries(libs.map((m) => [m.id, m])),
  };
  const views = new Map();
  const view = (subjectId) => {
    const key = subjectId ?? "all";
    if (!views.has(key)) {
      const keep = (x) => subjectId == null || x.subjectId === subjectId;
      views.set(key, {
        ...maps,
        subject: maps.subjects.find((s) => s.id === subjectId) ?? null,
        chapters: sortedChapters.filter(keep),
        concepts: enriched.filter(keep),
        questions: qs.filter(keep),
        misconceptions: libs.filter(keep),
      });
    }
    return views.get(key);
  };
  return view;
}

/**
 * Cached syllabus (content changes rarely, so we avoid re-querying on every request). With a subject id,
 * the lists hold only that subject; without one they hold everything. Lookup maps always cover everything.
 */
export async function getSyllabus(subjectId = null) {
  if (!shared.cache || Date.now() - shared.cachedAt >= TTL_MS) {
    shared.cache = await load();
    shared.cachedAt = Date.now();
  }
  return shared.cache(subjectId);
}

/** Short label for a subject, such as "Physics · Class 10" or "Data Structures · B.Tech CSE, year 2". */
export function subjectLabel(subject) {
  if (!subject) return "";
  const a = subject.pack?.audience ?? {};
  if (a.course) return `${subject.name} · ${[a.course, a.branch].filter(Boolean).join(" ")}${a.year ? `, year ${a.year}` : ""}`;
  return subject.grade ? `${subject.name} · Class ${subject.grade}` : subject.name;
}

/** Strips answers/explanations — safe to send to the browser before an answer is submitted. */
export function toClientQuestion(q) {
  return {
    id: q.id, code: q.code, conceptSlug: q.conceptSlug, conceptName: q.conceptName, subconcept: q.subconcept,
    difficulty: q.difficulty, type: q.type, prompt: q.prompt, options: q.options ?? null, unit: q.unit,
    requiresReasoning: q.requiresReasoning, estimatedSeconds: q.estimatedSeconds, objective: q.learningObjective,
    answerKind: q.options?.length ? "choice" : q.keywords?.length ? "text" : "number",
  };
}
