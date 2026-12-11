// Installing and removing study packs. Relative imports only: start-up (src/db) uses this module too.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { eq, inArray, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import * as t from "../db/schema.js";
import { MAX_PACK_BYTES, estimateSeconds, parsePack } from "./schema.js";
import { SAMPLE_CLASS_PACK, sampleClassEnabled, seedSampleClass } from "../db/seed/index.js";

/** Packs that ship with Mentiq live in ./packs, listed in packs/catalog.json. */
export const bundledDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "packs");

export class PackError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "PackError";
    this.status = status;
  }
}

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function readBundledCatalog() {
  try {
    return JSON.parse(readFileSync(path.join(bundledDir, "catalog.json"), "utf8"));
  } catch {
    return { format: 1, packs: [] };
  }
}

/** Reads a bundled pack, checking it against the checksum in the bundled catalogue. */
export function readBundledPack(packId) {
  const entry = readBundledCatalog().packs.find((p) => p.id === packId);
  if (!entry) throw new PackError(404, "That pack doesn't come with this copy of Mentiq.");
  const file = path.join(bundledDir, path.basename(entry.file));
  const bytes = readFileSync(file);
  if (sha256(bytes) !== entry.sha256) throw new PackError(500, `The bundled pack file ${entry.file} doesn't match its checksum. Run \`npm run packs\` after editing a pack.`);
  return parsePack(JSON.parse(bytes.toString("utf8")));
}

/** Turns raw bytes from a download or an uploaded file into a checked pack. */
export function packFromBytes(bytes, expectedSha) {
  if (bytes.length > MAX_PACK_BYTES) throw new PackError(413, `Pack files can be at most ${MAX_PACK_BYTES / 1024 / 1024} MB.`);
  if (expectedSha && sha256(bytes) !== expectedSha) throw new PackError(422, "The downloaded pack doesn't match the catalogue's checksum, so it wasn't installed.");
  let json;
  try {
    json = JSON.parse(Buffer.from(bytes).toString("utf8"));
  } catch {
    throw new PackError(422, "That file isn't a Mentiq pack (it isn't valid JSON).");
  }
  try {
    return parsePack(json);
  } catch (error) {
    throw new PackError(422, error.message);
  }
}

async function assertNoClash(tx, pack) {
  const clash = async (table, column, values, label) => {
    if (!values.length) return;
    const rows = await tx.select({ v: column }).from(table).where(inArray(column, values)).limit(3);
    if (rows.length) throw new PackError(409, `This pack uses ${label} ${rows.map((r) => `"${r.v}"`).join(", ")} that another installed pack already uses.`);
  };
  await clash(t.subjects, t.subjects.slug, [pack.subject.slug], "the subject name");
  await clash(t.chapters, t.chapters.slug, pack.chapters.map((c) => c.slug), "chapter names");
  await clash(t.concepts, t.concepts.slug, pack.concepts.map((c) => c.slug), "concept names");
  await clash(t.questions, t.questions.code, pack.questions.map((q) => q.code), "question codes");
  await clash(t.misconceptions, t.misconceptions.code, pack.misconceptions.map((m) => m.code), "misconception codes");
}

const chunked = async (tx, table, rows, size = 300) => {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(...(await tx.insert(table).values(rows.slice(i, i + size)).returning()));
  return out;
};

/** Writes a pack's content into the database. Returns the rows the sample class needs. */
async function insertContent(tx, pack) {
  const [subjectRow] = await tx.insert(t.subjects).values({ ...pack.subject, grade: pack.subject.grade ?? null }).returning();
  const chapterRows = await tx.insert(t.chapters).values(pack.chapters.map((c, i) => ({ ...c, subjectId: subjectRow.id, position: i }))).returning();
  const chapterBySlug = Object.fromEntries(chapterRows.map((c) => [c.slug, c]));
  const conceptRows = await chunked(tx, t.concepts, pack.concepts.map((c, i) => ({
    chapterId: chapterBySlug[c.chapter].id, slug: c.slug, name: c.name, topic: c.topic ?? null, difficulty: c.d, position: i, summary: c.summary,
    keyIdeas: c.ideas, formulas: c.formulas, intuition: c.intuition ?? null, subconcepts: c.subs, keywords: c.kw,
  })));
  const conceptBySlug = Object.fromEntries(conceptRows.map((c) => [c.slug, c]));

  const deps = pack.concepts.flatMap((c) => [
    ...c.prereq.map((p) => ({ conceptId: conceptBySlug[c.slug].id, relatedConceptId: conceptBySlug[p].id, kind: "prerequisite" })),
    ...c.related.map((r) => ({ conceptId: conceptBySlug[c.slug].id, relatedConceptId: conceptBySlug[r].id, kind: "related" })),
  ]);
  if (deps.length) await tx.insert(t.conceptDependencies).values(deps).onConflictDoNothing();

  const staticBySlug = Object.fromEntries(pack.concepts.map((c) => [c.slug, c]));
  const questionRows = await chunked(tx, t.questions, pack.questions.map((q) => ({
    code: q.code, conceptId: conceptBySlug[q.concept].id, subconcept: q.sub ?? null, difficulty: q.d, type: q.type, prompt: q.prompt, options: q.options ?? null,
    correctAnswer: q.answer, tolerance: q.tol ?? null, unit: q.unit ?? null, keywords: q.keywords ?? null, explanation: q.explanation, hints: q.hints,
    prerequisiteSlugs: staticBySlug[q.concept].prereq, misconceptionCodes: q.mis, distractorMap: q.dm, wrongPatterns: q.wp,
    learningObjective: q.obj, estimatedSeconds: q.secs ?? estimateSeconds(q.type, q.d), requiresReasoning: Boolean(q.reason), isDiagnostic: Boolean(q.diag),
  })));

  const misconceptionRows = pack.misconceptions.length ? await chunked(tx, t.misconceptions, pack.misconceptions.map((m) => ({
    code: m.code, conceptId: conceptBySlug[m.concept].id, name: m.name, description: m.description, triggerPatterns: m.triggers, severity: m.severity,
    baseConfidence: m.base, correctModel: m.correct, intervention: m.steps, relatedQuestionCodes: m.related,
  }))) : [];

  await insertResources(tx, pack, subjectRow.id, conceptBySlug);
  await tx.insert(t.exams).values({ title: pack.exam.title, subjectId: subjectRow.id, durationMinutes: pack.exam.durationMinutes, questionCount: pack.exam.questionCount, distribution: pack.exam.distribution });
  return { subjectRow, conceptRows, conceptBySlug, questionRows, misconceptionRows };
}

async function insertResources(tx, pack, subjectId, conceptBySlug) {
  const rows = [
    ...pack.notes.map((n, i) => ({ subjectId, conceptId: n.concept ? conceptBySlug[n.concept].id : null, kind: "note", title: n.title, body: n.markdown, position: i })),
    ...pack.links.map((l, i) => ({ subjectId, conceptId: l.concept ? conceptBySlug[l.concept].id : null, kind: "link", title: l.title, url: l.url, position: i })),
  ];
  if (rows.length) await chunked(tx, t.resources, rows);
}

const packRecord = (pack, subjectId, source) => ({
  packId: pack.id, version: pack.version, name: pack.name, subjectId, audience: pack.audience, author: pack.author, licence: pack.licence, source, content: pack,
});

// One install or removal at a time, so two clicks can't race each other into the database. The queue is
// on globalThis so every copy of this module (route handlers and pages load their own) shares it.
const packQueue = (globalThis.__mentiqPackQueue ??= { tail: Promise.resolve() });
const serial = (fn) => {
  const run = packQueue.tail.then(fn, fn);
  packQueue.tail = run.catch(() => {});
  return run;
};

/**
 * Installs a checked pack. Installing a pack that is already there (same id) is a no-op when the version
 * matches; a different version has to be removed first, because updating while keeping progress isn't built yet.
 */
export function installPack(pack, { source = "bundled" } = {}) {
  return serial(async () => {
    const [existing] = await db.select().from(t.installedPacks).where(eq(t.installedPacks.packId, pack.id)).limit(1);
    if (existing) {
      if (existing.version === pack.version) return { subjectId: existing.subjectId, installed: false };
      throw new PackError(409, `${existing.name} ${existing.version} is already installed. Remove it first to install version ${pack.version} (your progress in it will be deleted).`);
    }
    const subjectId = await db.transaction(async (tx) => {
      await assertNoClash(tx, pack);
      const rows = await insertContent(tx, pack);
      await tx.insert(t.installedPacks).values(packRecord(pack, rows.subjectRow.id, source));
      if (pack.id === SAMPLE_CLASS_PACK && sampleClassEnabled()) {
        const [local] = await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.isSample, false)).limit(1);
        const [existingClass] = await tx.select({ id: t.classrooms.id }).from(t.classrooms).limit(1);
        if (local && !existingClass) await seedSampleClass(tx, pack, rows, local.id);
      }
      return rows.subjectRow.id;
    });
    return { subjectId, installed: true };
  });
}

/** Removes a pack and everything learnt in it. The learner's own notes and files stay. */
export function removePack(packId) {
  return serial(async () => {
    const [record] = await db.select().from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
    if (!record) throw new PackError(404, "That pack isn't installed.");
    await db.transaction(async (tx) => {
      // The sample class belongs to its pack, so its synthetic classmates go with it.
      const classes = await tx.select({ id: t.classrooms.id }).from(t.classrooms).where(eq(t.classrooms.subjectId, record.subjectId));
      if (classes.length) {
        const ids = classes.map((c) => c.id);
        const members = await tx.select({ id: t.studentProfiles.userId }).from(t.studentProfiles)
          .innerJoin(t.users, eq(t.users.id, t.studentProfiles.userId))
          .where(and(inArray(t.studentProfiles.classroomId, ids), eq(t.users.isSample, true)));
        if (members.length) await tx.delete(t.users).where(inArray(t.users.id, members.map((m) => m.id)));
        await tx.delete(t.classrooms).where(inArray(t.classrooms.id, ids));
      }
      await tx.delete(t.subjects).where(eq(t.subjects.id, record.subjectId));
    });
    return { subjectId: record.subjectId };
  });
}

/**
 * Databases created before packs existed hold Class 10 Physics with no pack record. Record it as the
 * bundled pack (adding the pack's notes and links), so it can be exported, removed and updated like any other.
 */
export function adoptLegacySubjects() {
  return serial(async () => {
    const subjects = await db.select().from(t.subjects);
    if (!subjects.length) return;
    const packs = await db.select({ subjectId: t.installedPacks.subjectId }).from(t.installedPacks);
    const adopted = new Set(packs.map((p) => p.subjectId));
    for (const subject of subjects.filter((s) => !adopted.has(s.id))) {
      let pack;
      try {
        pack = readBundledPack(SAMPLE_CLASS_PACK);
      } catch {
        return;
      }
      if (pack.subject.slug !== subject.slug) continue;
      await db.transaction(async (tx) => {
        const concepts = await tx.select({ id: t.concepts.id, slug: t.concepts.slug }).from(t.concepts)
          .innerJoin(t.chapters, eq(t.chapters.id, t.concepts.chapterId)).where(eq(t.chapters.subjectId, subject.id));
        await insertResources(tx, pack, subject.id, Object.fromEntries(concepts.map((c) => [c.slug, c])));
        await tx.insert(t.installedPacks).values(packRecord(pack, subject.id, "bundled"));
      });
    }
  });
}

/** Installs one of the packs that ship with this copy of Mentiq. */
export async function installBundledPack(packId) {
  return installPack(readBundledPack(packId), { source: "bundled" });
}

// ── Online catalogue ──────────────────────────────────────────────────────────────────────────────
// Optional. Mentiq never contacts it by itself: only when the learner presses "Check for packs online".
// MENTIQ_CATALOG_URL points at a catalog.json; set it to "off" (or empty) to stay fully offline.
const DEFAULT_CATALOG_URL = "https://raw.githubusercontent.com/aayush-as69/mentiq/main/packs/catalog.json";

export function catalogUrl() {
  const value = process.env.MENTIQ_CATALOG_URL;
  if (value === undefined) return DEFAULT_CATALOG_URL;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "off") return null;
  return trimmed;
}

async function download(url, limit) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error", headers: { accept: "application/json" } });
  if (!response.ok) throw new PackError(502, `The online catalogue answered with an error (${response.status}).`);
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > limit) throw new PackError(413, "That download is larger than Mentiq allows.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new PackError(413, "That download is larger than Mentiq allows.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function onlineBase() {
  const raw = catalogUrl();
  if (!raw) throw new PackError(403, "The online catalogue is turned off (MENTIQ_CATALOG_URL). You can still install packs from a file.");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new PackError(500, "MENTIQ_CATALOG_URL isn't a valid web address.");
  }
  if (url.protocol !== "https:") throw new PackError(500, "MENTIQ_CATALOG_URL must start with https://.");
  return url;
}

const catalogEntry = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/), version: z.string().max(20), name: z.string().max(120), description: z.string().max(1000).default(""),
  audience: z.record(z.string(), z.unknown()).default({}), author: z.string().max(120).default(""), licence: z.string().max(60).default(""),
  file: z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}\.json$/), sha256: z.string().regex(/^[0-9a-f]{64}$/), bytes: z.number().int().min(1).max(MAX_PACK_BYTES),
  counts: z.record(z.string(), z.number()).default({}),
});

/** Downloads the online catalogue (the list only; no pack is installed). */
export async function fetchOnlineCatalog() {
  const base = onlineBase();
  let data;
  try {
    data = JSON.parse((await download(base, 512 * 1024)).toString("utf8"));
  } catch (error) {
    if (error instanceof PackError) throw error;
    throw new PackError(502, "Mentiq couldn't reach the online catalogue. Check your internet connection, or install a pack from a file.");
  }
  const parsed = z.object({ packs: z.array(catalogEntry).max(500) }).safeParse(data);
  if (!parsed.success) throw new PackError(502, "The online catalogue isn't in a format this version of Mentiq understands.");
  return parsed.data.packs;
}

/** Downloads one pack named in the online catalogue, checks its checksum and installs it. */
export async function installFromCatalog(packId) {
  const entry = (await fetchOnlineCatalog()).find((p) => p.id === packId);
  if (!entry) throw new PackError(404, "That pack isn't in the online catalogue.");
  // Pack files live next to catalog.json; the name pattern above rules out other folders or sites.
  const url = new URL(entry.file, onlineBase());
  let bytes;
  try {
    bytes = await download(url, MAX_PACK_BYTES);
  } catch (error) {
    if (error instanceof PackError) throw error;
    throw new PackError(502, "Mentiq couldn't download that pack. Check your internet connection and try again.");
  }
  return installPack(packFromBytes(bytes, entry.sha256), { source: "catalogue" });
}
