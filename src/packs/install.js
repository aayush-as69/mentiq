// Installing, updating, rolling back and removing study packs.
// Relative imports only: start-up (src/db) uses this module too.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import * as t from "../db/schema.js";
import { MAX_PACK_BYTES, estimateSeconds, parsePack } from "./schema.js";
import { buildMentiqArchive, cleanStagingDir, isZipMagic, unpackMentiqArchive } from "./archive.js";
import { verifyPackSignature } from "./signing.js";
import { ensureDataStructure } from "../lib/storage.js";
import { isOfflineMode, readSettings, requiresSignedPacks, writeSettings } from "../lib/settings.js";
import { SAMPLE_CLASS_PACK, sampleClassEnabled, seedSampleClass } from "../db/seed/index.js";

export const bundledDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "packs");

export class PackError extends Error {
  constructor(status, message, report = null) {
    super(message);
    this.name = "PackError";
    this.status = status;
    this.report = report;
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

export function readBundledPack(packId) {
  const entry = readBundledCatalog().packs.find((p) => p.id === packId);
  if (!entry) throw new PackError(404, "That pack doesn't come with this copy of Mentiq.");
  const file = path.join(bundledDir, path.basename(entry.file));
  const bytes = readFileSync(file);
  if (sha256(bytes) !== entry.sha256) {
    throw new PackError(500, `The bundled pack file ${entry.file} doesn't match its checksum. Run \`npm run packs\` after editing a pack.`);
  }
  return { pack: parsePack(JSON.parse(bytes.toString("utf8"))), checksum: entry.sha256 };
}

/**
 * Turns raw bytes from a download or an uploaded file (.json or .mentiqpack) into a validated pack.
 */
export async function packFromBytes(bytes, expectedSha) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buf.length > MAX_PACK_BYTES) {
    throw new PackError(413, `Pack files can be at most ${Math.round(MAX_PACK_BYTES / 1024 / 1024)} MB.`);
  }
  const actualSha = sha256(buf);
  if (expectedSha && actualSha !== expectedSha) {
    throw new PackError(422, "The downloaded pack doesn't match the catalogue's checksum, so it wasn't installed.");
  }

  if (isZipMagic(buf)) {
    let unpacked;
    try {
      unpacked = await unpackMentiqArchive(buf);
      cleanStagingDir(unpacked.stagingDir);
      return {
        pack: unpacked.pack,
        checksum: actualSha,
        format: 2,
        signature: unpacked.signatureVerification ?? null,
      };
    } catch (error) {
      throw new PackError(422, error.message);
    }
  }

  let json;
  try {
    json = JSON.parse(buf.toString("utf8"));
  } catch {
    throw new PackError(422, "That file isn't a Mentiq pack (it isn't valid JSON or a .mentiqpack archive).");
  }
  let sigStatus = { status: "unsigned", valid: null, trusted: false, keyId: null, message: "No signature attached." };
  if (json?.signature) {
    sigStatus = verifyPackSignature(
      {
        id: json.id,
        version: json.version,
        sha256: json.signature.payloadSha256 || json.sha256 || actualSha,
        reviewStatus: json.reviewStatus,
        author: json.author,
      },
      json.signature,
    );
    if (sigStatus.status === "invalid") {
      throw new PackError(422, sigStatus.message);
    }
  }
  try {
    return { pack: parsePack(json), checksum: actualSha, format: json.format ?? 1, signature: sigStatus };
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

function subjectFieldsFromPack(pack) {
  const a = pack.audience ?? {};
  return {
    ...pack.subject,
    grade: pack.subject.grade ?? null,
    academicLevel: a.level ?? null,
    universityOrBoard: a.university ?? a.board ?? null,
    programme: a.programme ?? a.course ?? null,
    branch: a.branch ?? null,
    semester: a.semester ?? null,
    reviewStatus: pack.reviewStatus ?? "official",
    provenance: pack.provenance ?? {},
  };
}

async function insertResources(tx, pack, subjectId, conceptBySlug) {
  const rows = [
    ...pack.notes.map((n, i) => ({
      subjectId,
      conceptId: n.concept && conceptBySlug[n.concept] ? conceptBySlug[n.concept].id : null,
      kind: "note",
      title: n.title,
      body: n.markdown,
      position: i,
    })),
    ...pack.links.map((l, i) => ({
      subjectId,
      conceptId: l.concept && conceptBySlug[l.concept] ? conceptBySlug[l.concept].id : null,
      kind: "link",
      title: l.title,
      url: l.url,
      position: i,
    })),
  ];
  if (rows.length) await chunked(tx, t.resources, rows);
}

async function insertPackFlashcards(tx, pack, subjectId, conceptBySlug, userId) {
  if (!userId || !pack.flashcards?.length) return;
  const rows = pack.flashcards.map((f, i) => ({
    userId,
    subjectId,
    conceptId: f.concept && conceptBySlug[f.concept] ? conceptBySlug[f.concept].id : null,
    sourceKind: "pack",
    sourceId: `${pack.id}:fc:${i}`,
    cardType: f.cardType ?? "basic",
    front: f.front,
    back: f.back,
    hint: f.hint ?? null,
    tags: [],
  }));
  await chunked(tx, t.flashcards, rows);
}

async function insertContent(tx, pack, localUserId = null) {
  const [subjectRow] = await tx.insert(t.subjects).values(subjectFieldsFromPack(pack)).returning();
  const chapterRows = await tx
    .insert(t.chapters)
    .values(
      pack.chapters.map((c, i) => ({
        slug: c.slug,
        name: c.name,
        description: c.description,
        examWeightage: c.examWeightage ?? null,
        estimatedMinutes: c.estimatedMinutes ?? 60,
        learningObjectives: c.learningObjectives ?? [],
        subjectId: subjectRow.id,
        position: i,
      })),
    )
    .returning();
  const chapterBySlug = Object.fromEntries(chapterRows.map((c) => [c.slug, c]));
  const conceptRows = await chunked(
    tx,
    t.concepts,
    pack.concepts.map((c, i) => ({
      chapterId: chapterBySlug[c.chapter].id,
      slug: c.slug,
      name: c.name,
      topic: c.topic ?? null,
      difficulty: c.d,
      position: i,
      summary: c.summary,
      keyIdeas: c.ideas,
      formulas: c.formulas,
      intuition: c.intuition ?? null,
      subconcepts: c.subs,
      keywords: c.kw,
      estimatedMinutes: c.estimatedMinutes ?? 30,
      learningObjectives: c.learningObjectives ?? [],
      workedExamples: c.workedExamples ?? [],
      codeExamples: c.codeExamples ?? [],
    })),
  );
  const conceptBySlug = Object.fromEntries(conceptRows.map((c) => [c.slug, c]));

  const deps = pack.concepts.flatMap((c) => [
    ...c.prereq.map((p) => ({ conceptId: conceptBySlug[c.slug].id, relatedConceptId: conceptBySlug[p].id, kind: "prerequisite" })),
    ...c.related.map((r) => ({ conceptId: conceptBySlug[c.slug].id, relatedConceptId: conceptBySlug[r].id, kind: "related" })),
  ]);
  if (deps.length) await tx.insert(t.conceptDependencies).values(deps).onConflictDoNothing();

  const staticBySlug = Object.fromEntries(pack.concepts.map((c) => [c.slug, c]));
  const questionRows = await chunked(
    tx,
    t.questions,
    pack.questions.map((q) => ({
      code: q.code,
      conceptId: conceptBySlug[q.concept].id,
      subconcept: q.sub ?? null,
      difficulty: q.d,
      type: q.type,
      prompt: q.prompt,
      options: q.options ?? null,
      correctAnswer: q.answer,
      tolerance: q.tol ?? null,
      unit: q.unit ?? null,
      keywords: q.keywords ?? null,
      explanation: q.explanation,
      hints: q.hints,
      prerequisiteSlugs: staticBySlug[q.concept].prereq,
      misconceptionCodes: q.mis,
      distractorMap: q.dm,
      wrongPatterns: q.wp,
      learningObjective: q.obj,
      estimatedSeconds: q.secs ?? estimateSeconds(q.type, q.d),
      marks: q.marks ?? 1,
      negativeMarks: q.negativeMarks ?? 0,
      rubric: q.rubric ?? null,
      provenance: q.provenance ?? pack.provenance?.sourceType ?? "curated",
      requiresReasoning: Boolean(q.reason),
      isDiagnostic: Boolean(q.diag),
    })),
  );

  const misconceptionRows = pack.misconceptions.length
    ? await chunked(
        tx,
        t.misconceptions,
        pack.misconceptions.map((m) => ({
          code: m.code,
          conceptId: conceptBySlug[m.concept].id,
          name: m.name,
          description: m.description,
          triggerPatterns: m.triggers,
          severity: m.severity,
          baseConfidence: m.base,
          correctModel: m.correct,
          intervention: m.steps,
          relatedQuestionCodes: m.related,
        })),
      )
    : [];

  await insertResources(tx, pack, subjectRow.id, conceptBySlug);
  await insertPackFlashcards(tx, pack, subjectRow.id, conceptBySlug, localUserId);
  await tx.insert(t.exams).values({
    title: pack.exam.title,
    subjectId: subjectRow.id,
    kind: "mock",
    durationMinutes: pack.exam.durationMinutes,
    questionCount: pack.exam.questionCount,
    distribution: pack.exam.distribution,
    negativeMarking: pack.exam.negativeMarking ?? 0,
    partialMarking: Boolean(pack.exam.partialMarking),
  });
  return { subjectRow, conceptRows, conceptBySlug, questionRows, misconceptionRows };
}

async function restoreRetainedProgress(tx, userId, packId, rows) {
  const [retained] = await tx
    .select()
    .from(t.packRetainedProgress)
    .where(and(eq(t.packRetainedProgress.userId, userId), eq(t.packRetainedProgress.packId, packId)))
    .limit(1);
  if (!retained?.snapshot) return false;
  const snap = retained.snapshot;
  const conceptBySlug = rows.conceptBySlug;
  for (const rec of snap.masteryRecords ?? []) {
    const c = conceptBySlug[rec.conceptSlug];
    if (!c) continue;
    await tx
      .insert(t.masteryRecords)
      .values({
        userId,
        conceptId: c.id,
        mastery: rec.mastery,
        confidence: rec.confidence,
        accuracy: rec.accuracy,
        attempts: rec.attempts,
        correct: rec.correct,
        avgTimeSeconds: rec.avgTimeSeconds,
        difficultyHandled: rec.difficultyHandled,
        recentResults: rec.recentResults,
        trend: rec.trend,
        hintRate: rec.hintRate,
        lastPracticedAt: rec.lastPracticedAt ? new Date(rec.lastPracticedAt) : null,
      })
      .onConflictDoNothing();
  }
  for (const sched of snap.reviewSchedules ?? []) {
    const c = conceptBySlug[sched.conceptSlug];
    if (!c) continue;
    await tx
      .insert(t.reviewSchedules)
      .values({
        userId,
        conceptId: c.id,
        dueAt: new Date(sched.dueAt),
        intervalDays: sched.intervalDays,
        ease: sched.ease,
        repetitions: sched.repetitions,
        lapses: sched.lapses,
        lastReviewedAt: sched.lastReviewedAt ? new Date(sched.lastReviewedAt) : null,
        lastResult: sched.lastResult,
      })
      .onConflictDoNothing();
  }
  if (snap.diagnosticCompletedAt) {
    await tx
      .insert(t.enrolments)
      .values({ userId, subjectId: rows.subjectRow.id, diagnosticCompletedAt: new Date(snap.diagnosticCompletedAt) })
      .onConflictDoUpdate({
        target: [t.enrolments.userId, t.enrolments.subjectId],
        set: { diagnosticCompletedAt: new Date(snap.diagnosticCompletedAt) },
      });
  }
  await tx.delete(t.packRetainedProgress).where(eq(t.packRetainedProgress.id, retained.id));
  return true;
}

function savePackFileToDisk(pack, format = 1) {
  try {
    const paths = ensureDataStructure();
    const outPath = path.join(paths.packsInstalled, `${pack.id}.json`);
    writeFileSync(outPath, JSON.stringify({ ...pack, format }, null, 2), "utf8");
  } catch {
    // non-fatal disk cache write
  }
}

const packRecord = (pack, subjectId, source, { format = 1, checksum = null } = {}) => ({
  packId: pack.id,
  version: pack.version,
  name: pack.name,
  subjectId,
  audience: pack.audience,
  author: pack.author,
  licence: pack.licence,
  source,
  format,
  reviewStatus: pack.reviewStatus ?? (source === "bundled" ? "official" : source === "studio" ? "personal" : "community"),
  checksum,
  manifest: { schemaVersion: pack.schemaVersion ?? "1.0.0", minAppVersion: pack.minAppVersion ?? "2.0.0", provenance: pack.provenance ?? {} },
  content: pack,
});

const packQueue = (globalThis.__mentiqPackQueue ??= { tail: Promise.resolve() });
const serial = (fn) => {
  const run = packQueue.tail.then(async () => {
    const out = await fn();
    if (globalThis.__mentiqSyllabus) globalThis.__mentiqSyllabus.cache = null;
    return out;
  }, fn);
  packQueue.tail = run.catch(() => {});
  return run;
};

/**
 * Installs a checked pack. If the same pack ID & version is already installed, returns a no-op.
 * If a different version is already installed, delegates to safe progress-preserving updatePack().
 */
export function installPack(pack, { source = "bundled", format = 1, checksum = null, allowUpdate = false } = {}) {
  return serial(async () => {
    const [existing] = await db.select().from(t.installedPacks).where(eq(t.installedPacks.packId, pack.id)).limit(1);
    if (existing) {
      if (existing.version === pack.version) return { subjectId: existing.subjectId, installed: false };
      if (!allowUpdate) {
        throw new PackError(
          409,
          `${existing.name} v${existing.version} is already installed. Use Update to upgrade to v${pack.version} while preserving your progress.`,
        );
      }
      return updatePackInternal(existing, pack, { source, format, checksum });
    }
    const result = await db.transaction(async (tx) => {
      await assertNoClash(tx, pack);
      const [local] = await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.isSample, false)).limit(1);
      const rows = await insertContent(tx, pack, local?.id ?? null);
      await tx.insert(t.installedPacks).values(packRecord(pack, rows.subjectRow.id, source, { format, checksum }));
      if (local) await restoreRetainedProgress(tx, local.id, pack.id, rows);
      if (pack.id === SAMPLE_CLASS_PACK && sampleClassEnabled()) {
        const [existingClass] = await tx.select({ id: t.classrooms.id }).from(t.classrooms).limit(1);
        if (local && !existingClass) await seedSampleClass(tx, pack, rows, local.id);
      }
      return { subjectId: rows.subjectRow.id, installed: true };
    });
    savePackFileToDisk(pack, format);
    return result;
  });
}

async function updatePackInternal(existing, newPack, { source = "file", format = 1, checksum = null } = {}) {
  const subjectId = existing.subjectId;
  const renamedConcepts = newPack.migrations?.renamedConcepts ?? {};
  const renamedQuestions = newPack.migrations?.renamedQuestions ?? {};

  const summary = await db.transaction(async (tx) => {
    await tx.update(t.subjects).set(subjectFieldsFromPack(newPack)).where(eq(t.subjects.id, subjectId));

    const existingChapters = await tx.select().from(t.chapters).where(eq(t.chapters.subjectId, subjectId));
    const chapterBySlug = Object.fromEntries(existingChapters.map((c) => [c.slug, c]));
    const newChapterSlugs = new Set(newPack.chapters.map((c) => c.slug));

    // Upsert chapters
    const updatedChapterBySlug = {};
    for (let i = 0; i < newPack.chapters.length; i += 1) {
      const c = newPack.chapters[i];
      const vals = {
        subjectId,
        slug: c.slug,
        name: c.name,
        position: i,
        description: c.description,
        examWeightage: c.examWeightage ?? null,
        estimatedMinutes: c.estimatedMinutes ?? 60,
        learningObjectives: c.learningObjectives ?? [],
      };
      if (chapterBySlug[c.slug]) {
        const [row] = await tx.update(t.chapters).set(vals).where(eq(t.chapters.id, chapterBySlug[c.slug].id)).returning();
        updatedChapterBySlug[c.slug] = row;
      } else {
        const [row] = await tx.insert(t.chapters).values(vals).returning();
        updatedChapterBySlug[c.slug] = row;
      }
    }

    const chapterIds = existingChapters.map((c) => c.id);
    const existingConcepts = chapterIds.length
      ? await tx.select().from(t.concepts).where(inArray(t.concepts.chapterId, chapterIds))
      : [];
    const conceptBySlug = Object.fromEntries(existingConcepts.map((c) => [c.slug, c]));

    // Apply explicit rename migrations first so stable IDs stay mapped
    for (const [oldSlug, newSlug] of Object.entries(renamedConcepts)) {
      if (conceptBySlug[oldSlug] && !conceptBySlug[newSlug]) {
        const [renamed] = await tx.update(t.concepts).set({ slug: newSlug }).where(eq(t.concepts.id, conceptBySlug[oldSlug].id)).returning();
        delete conceptBySlug[oldSlug];
        conceptBySlug[newSlug] = renamed;
      }
    }

    let addedConcepts = 0;
    let updatedConcepts = 0;
    const updatedConceptBySlug = {};
    for (let i = 0; i < newPack.concepts.length; i += 1) {
      const c = newPack.concepts[i];
      const vals = {
        chapterId: updatedChapterBySlug[c.chapter].id,
        slug: c.slug,
        name: c.name,
        topic: c.topic ?? null,
        difficulty: c.d,
        position: i,
        summary: c.summary,
        keyIdeas: c.ideas,
        formulas: c.formulas,
        intuition: c.intuition ?? null,
        subconcepts: c.subs,
        keywords: c.kw,
        estimatedMinutes: c.estimatedMinutes ?? 30,
        learningObjectives: c.learningObjectives ?? [],
        workedExamples: c.workedExamples ?? [],
        codeExamples: c.codeExamples ?? [],
      };
      if (conceptBySlug[c.slug]) {
        const [row] = await tx.update(t.concepts).set(vals).where(eq(t.concepts.id, conceptBySlug[c.slug].id)).returning();
        updatedConceptBySlug[c.slug] = row;
        updatedConcepts += 1;
      } else {
        const [row] = await tx.insert(t.concepts).values(vals).returning();
        updatedConceptBySlug[c.slug] = row;
        addedConcepts += 1;
      }
    }

    // Preserve historical mastery evidence before removing deleted concepts
    const newConceptSlugs = new Set(newPack.concepts.map((c) => c.slug));
    const removedConcepts = existingConcepts.filter((c) => !newConceptSlugs.has(c.slug));
    const [local] = await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.isSample, false)).limit(1);
    if (removedConcepts.length && local) {
      const removedIds = removedConcepts.map((c) => c.id);
      const removedMastery = await tx
        .select()
        .from(t.masteryRecords)
        .where(and(eq(t.masteryRecords.userId, local.id), inArray(t.masteryRecords.conceptId, removedIds)));
      if (removedMastery.length) {
        await tx
          .insert(t.packRetainedProgress)
          .values({
            userId: local.id,
            packId: `${existing.packId}:removed:${Date.now()}`,
            subjectSlug: newPack.subject.slug,
            snapshot: {
              fromVersion: existing.version,
              toVersion: newPack.version,
              archivedRemovedConcepts: removedMastery.map((r) => ({
                conceptSlug: removedConcepts.find((c) => c.id === r.conceptId)?.slug,
                mastery: r.mastery,
                attempts: r.attempts,
                correct: r.correct,
              })),
            },
          })
          .onConflictDoNothing();
      }
    }

    // Refresh concept dependencies cleanly
    const allNewConceptIds = Object.values(updatedConceptBySlug).map((c) => c.id);
    if (allNewConceptIds.length) {
      await tx.delete(t.conceptDependencies).where(inArray(t.conceptDependencies.conceptId, allNewConceptIds));
    }
    const deps = newPack.concepts.flatMap((c) => [
      ...c.prereq.map((p) => ({ conceptId: updatedConceptBySlug[c.slug].id, relatedConceptId: updatedConceptBySlug[p].id, kind: "prerequisite" })),
      ...c.related.map((r) => ({ conceptId: updatedConceptBySlug[c.slug].id, relatedConceptId: updatedConceptBySlug[r].id, kind: "related" })),
    ]);
    if (deps.length) await tx.insert(t.conceptDependencies).values(deps).onConflictDoNothing();

    // Upsert questions by code (preserving question IDs -> attempt history & mistake entries remain intact!)
    const existingConceptIds = existingConcepts.map((c) => c.id);
    const existingQuestions = existingConceptIds.length
      ? await tx.select().from(t.questions).where(inArray(t.questions.conceptId, existingConceptIds))
      : [];
    const qByCode = Object.fromEntries(existingQuestions.map((q) => [q.code, q]));
    for (const [oldCode, newCode] of Object.entries(renamedQuestions)) {
      if (qByCode[oldCode] && !qByCode[newCode]) {
        const [renamedQ] = await tx.update(t.questions).set({ code: newCode }).where(eq(t.questions.id, qByCode[oldCode].id)).returning();
        delete qByCode[oldCode];
        qByCode[newCode] = renamedQ;
      }
    }

    let addedQuestions = 0;
    let updatedQuestions = 0;
    const staticBySlug = Object.fromEntries(newPack.concepts.map((c) => [c.slug, c]));
    for (const q of newPack.questions) {
      const vals = {
        code: q.code,
        conceptId: updatedConceptBySlug[q.concept].id,
        subconcept: q.sub ?? null,
        difficulty: q.d,
        type: q.type,
        prompt: q.prompt,
        options: q.options ?? null,
        correctAnswer: q.answer,
        tolerance: q.tol ?? null,
        unit: q.unit ?? null,
        keywords: q.keywords ?? null,
        explanation: q.explanation,
        hints: q.hints,
        prerequisiteSlugs: staticBySlug[q.concept].prereq,
        misconceptionCodes: q.mis,
        distractorMap: q.dm,
        wrongPatterns: q.wp,
        learningObjective: q.obj,
        estimatedSeconds: q.secs ?? estimateSeconds(q.type, q.d),
        marks: q.marks ?? 1,
        negativeMarks: q.negativeMarks ?? 0,
        rubric: q.rubric ?? null,
        provenance: q.provenance ?? newPack.provenance?.sourceType ?? "curated",
        requiresReasoning: Boolean(q.reason),
        isDiagnostic: Boolean(q.diag),
      };
      if (qByCode[q.code]) {
        await tx.update(t.questions).set(vals).where(eq(t.questions.id, qByCode[q.code].id));
        updatedQuestions += 1;
      } else {
        await tx.insert(t.questions).values(vals);
        addedQuestions += 1;
      }
    }

    // Upsert misconceptions by code
    const existingMisc = existingConceptIds.length
      ? await tx.select().from(t.misconceptions).where(inArray(t.misconceptions.conceptId, existingConceptIds))
      : [];
    const mByCode = Object.fromEntries(existingMisc.map((m) => [m.code, m]));
    for (const m of newPack.misconceptions) {
      const vals = {
        code: m.code,
        conceptId: updatedConceptBySlug[m.concept].id,
        name: m.name,
        description: m.description,
        triggerPatterns: m.triggers,
        severity: m.severity,
        baseConfidence: m.base,
        correctModel: m.correct,
        intervention: m.steps,
        relatedQuestionCodes: m.related,
      };
      if (mByCode[m.code]) await tx.update(t.misconceptions).set(vals).where(eq(t.misconceptions.id, mByCode[m.code].id));
      else await tx.insert(t.misconceptions).values(vals);
    }

    // Delete removed concepts & chapters cleanly after migrating surviving ones
    if (removedConcepts.length) {
      await tx.delete(t.concepts).where(inArray(t.concepts.id, removedConcepts.map((c) => c.id)));
    }
    const removedChapters = existingChapters.filter((c) => !newChapterSlugs.has(c.slug));
    if (removedChapters.length) {
      await tx.delete(t.chapters).where(inArray(t.chapters.id, removedChapters.map((c) => c.id)));
    }

    // Replace pack notes/links cleanly (personal library_items stay untouched!)
    await tx.delete(t.resources).where(eq(t.resources.subjectId, subjectId));
    await insertResources(tx, newPack, subjectId, updatedConceptBySlug);

    // Update default exam definition
    await tx
      .update(t.exams)
      .set({
        title: newPack.exam.title,
        durationMinutes: newPack.exam.durationMinutes,
        questionCount: newPack.exam.questionCount,
        distribution: newPack.exam.distribution,
        negativeMarking: newPack.exam.negativeMarking ?? 0,
        partialMarking: Boolean(newPack.exam.partialMarking),
      })
      .where(and(eq(t.exams.subjectId, subjectId), eq(t.exams.kind, "mock")));

    const preservedRecords = local
      ? await tx
          .select({ id: t.masteryRecords.id })
          .from(t.masteryRecords)
          .where(and(eq(t.masteryRecords.userId, local.id), inArray(t.masteryRecords.conceptId, allNewConceptIds)))
      : [];

    await tx
      .update(t.installedPacks)
      .set({
        version: newPack.version,
        name: newPack.name,
        audience: newPack.audience,
        author: newPack.author,
        licence: newPack.licence,
        source,
        format,
        checksum,
        reviewStatus: newPack.reviewStatus ?? existing.reviewStatus,
        manifest: { schemaVersion: newPack.schemaVersion ?? "1.0.0", minAppVersion: newPack.minAppVersion ?? "2.0.0", provenance: newPack.provenance ?? {} },
        previousVersion: existing.version,
        previousContent: existing.content,
        content: newPack,
        installedAt: new Date(),
      })
      .where(eq(t.installedPacks.id, existing.id));

    return {
      fromVersion: existing.version,
      toVersion: newPack.version,
      addedConcepts,
      updatedConcepts,
      removedConcepts: removedConcepts.map((c) => c.slug),
      addedQuestions,
      updatedQuestions,
      preservedProgressCount: preservedRecords.length,
    };
  });

  savePackFileToDisk(newPack, format);
  return { subjectId, installed: false, updated: true, summary };
}

export function updatePack(packId, newPack, options = {}) {
  return serial(async () => {
    const [existing] = await db.select().from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
    if (!existing) throw new PackError(404, "That pack isn't installed.");
    return updatePackInternal(existing, newPack, options);
  });
}

export function rollbackPack(packId) {
  return serial(async () => {
    const [existing] = await db.select().from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
    if (!existing) throw new PackError(404, "That pack isn't installed.");
    if (!existing.previousContent) throw new PackError(409, "No previous version is stored to roll back to.");
    const prevPack = parsePack(existing.previousContent);
    return updatePackInternal(existing, prevPack, { source: existing.source, format: existing.format, checksum: null });
  });
}

/** Removes a pack, optionally retaining the learner's mastery, reviews, and diagnostic status. */
export function removePack(packId, { retainProgress = false, userId = null } = {}) {
  return serial(async () => {
    const [record] = await db.select().from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
    if (!record) throw new PackError(404, "That pack isn't installed.");
    await db.transaction(async (tx) => {
      if (retainProgress && userId) {
        const [subject] = await tx.select().from(t.subjects).where(eq(t.subjects.id, record.subjectId)).limit(1);
        const chapterRows = await tx.select({ id: t.chapters.id }).from(t.chapters).where(eq(t.chapters.subjectId, record.subjectId));
        const chapterIds = chapterRows.map((c) => c.id);
        const conceptRows = chapterIds.length
          ? await tx.select({ id: t.concepts.id, slug: t.concepts.slug }).from(t.concepts).where(inArray(t.concepts.chapterId, chapterIds))
          : [];
        const slugById = Object.fromEntries(conceptRows.map((c) => [c.id, c.slug]));
        const conceptIds = conceptRows.map((c) => c.id);
        const [mastery, reviews, [enrolment]] = await Promise.all([
          conceptIds.length
            ? tx.select().from(t.masteryRecords).where(and(eq(t.masteryRecords.userId, userId), inArray(t.masteryRecords.conceptId, conceptIds)))
            : Promise.resolve([]),
          conceptIds.length
            ? tx.select().from(t.reviewSchedules).where(and(eq(t.reviewSchedules.userId, userId), inArray(t.reviewSchedules.conceptId, conceptIds)))
            : Promise.resolve([]),
          tx.select().from(t.enrolments).where(and(eq(t.enrolments.userId, userId), eq(t.enrolments.subjectId, record.subjectId))).limit(1),
        ]);
        await tx
          .insert(t.packRetainedProgress)
          .values({
            userId,
            packId: record.packId,
            subjectSlug: subject?.slug ?? record.packId,
            snapshot: {
              diagnosticCompletedAt: enrolment?.diagnosticCompletedAt ?? null,
              masteryRecords: mastery.map((m) => ({ ...m, conceptSlug: slugById[m.conceptId] })),
              reviewSchedules: reviews.map((r) => ({ ...r, conceptSlug: slugById[r.conceptId] })),
            },
          })
          .onConflictDoUpdate({
            target: [t.packRetainedProgress.userId, t.packRetainedProgress.packId],
            set: {
              snapshot: {
                diagnosticCompletedAt: enrolment?.diagnosticCompletedAt ?? null,
                masteryRecords: mastery.map((m) => ({ ...m, conceptSlug: slugById[m.conceptId] })),
                reviewSchedules: reviews.map((r) => ({ ...r, conceptSlug: slugById[r.conceptId] })),
              },
              retainedAt: new Date(),
            },
          });
      }

      const classes = await tx.select({ id: t.classrooms.id }).from(t.classrooms).where(eq(t.classrooms.subjectId, record.subjectId));
      if (classes.length) {
        const ids = classes.map((c) => c.id);
        const members = await tx
          .select({ id: t.studentProfiles.userId })
          .from(t.studentProfiles)
          .innerJoin(t.users, eq(t.users.id, t.studentProfiles.userId))
          .where(and(inArray(t.studentProfiles.classroomId, ids), eq(t.users.isSample, true)));
        if (members.length) await tx.delete(t.users).where(inArray(t.users.id, members.map((m) => m.id)));
        await tx.delete(t.classrooms).where(inArray(t.classrooms.id, ids));
      }
      await tx.delete(t.subjects).where(eq(t.subjects.id, record.subjectId));
    });
    return { subjectId: record.subjectId, retained: Boolean(retainProgress) };
  });
}

export function adoptLegacySubjects() {
  return serial(async () => {
    const subjects = await db.select().from(t.subjects);
    if (!subjects.length) return;
    const packs = await db.select({ subjectId: t.installedPacks.subjectId }).from(t.installedPacks);
    const adopted = new Set(packs.map((p) => p.subjectId));
    for (const subject of subjects.filter((s) => !adopted.has(s.id))) {
      let loaded;
      try {
        loaded = readBundledPack(SAMPLE_CLASS_PACK);
      } catch {
        return;
      }
      if (loaded.pack.subject.slug !== subject.slug) continue;
      await db.transaction(async (tx) => {
        const concepts = await tx
          .select({ id: t.concepts.id, slug: t.concepts.slug })
          .from(t.concepts)
          .innerJoin(t.chapters, eq(t.chapters.id, t.concepts.chapterId))
          .where(eq(t.chapters.subjectId, subject.id));
        await insertResources(tx, loaded.pack, subject.id, Object.fromEntries(concepts.map((c) => [c.slug, c])));
        await tx.insert(t.installedPacks).values(packRecord(loaded.pack, subject.id, "bundled", { checksum: loaded.checksum }));
      });
    }
  });
}

export async function installBundledPack(packId) {
  const { pack, checksum } = readBundledPack(packId);
  return installPack(pack, { source: "bundled", format: pack.format ?? 1, checksum });
}

export async function exportPackAsArchive(pack) {
  return buildMentiqArchive(pack);
}

// ── Online & cached catalogue ───────────────────────────────────────────────────────────────────
const DEFAULT_CATALOG_URL = "https://raw.githubusercontent.com/aayush-as69/mentiq/main/packs/catalog.json";

export function catalogUrl() {
  if (isOfflineMode()) return null;
  const settingsUrl = readSettings().catalog?.url?.trim();
  const value = settingsUrl || process.env.MENTIQ_CATALOG_URL;
  if (value === undefined) return DEFAULT_CATALOG_URL;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "off") return null;
  return trimmed;
}

export function readCachedCatalog() {
  try {
    const paths = ensureDataStructure();
    const cachedPath = path.join(paths.catalogue, "catalog.json");
    if (existsSync(cachedPath)) {
      return JSON.parse(readFileSync(cachedPath, "utf8"));
    }
  } catch {}
  return readBundledCatalog();
}

async function downloadWithResume(url, limit, destFile = null) {
  const partFile = destFile ? `${destFile}.part` : null;
  const existingBytes = partFile && existsSync(partFile) ? statSync(partFile).size : 0;
  const headers = { accept: "application/json, application/zip" };
  if (existingBytes > 0 && existingBytes < limit) {
    headers.Range = `bytes=${existingBytes}-`;
  }

  let response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
    headers,
  });

  // Reset cleanly if server does not satisfy Range request
  if (response.status === 416 && partFile) {
    rmSync(partFile, { force: true });
    response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error", headers: { accept: "application/json, application/zip" } });
  }
  if (!response.ok && response.status !== 206) {
    throw new PackError(502, `The online catalogue answered with an error (${response.status}).`);
  }

  const resuming = response.status === 206 && partFile && existingBytes > 0;
  if (partFile && !resuming && existsSync(partFile)) {
    rmSync(partFile, { force: true });
  }

  const declared = Number(response.headers.get("content-length") ?? 0);
  if ((resuming ? existingBytes + declared : declared) > limit) {
    throw new PackError(413, "That download is larger than Mentiq allows.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let size = resuming ? existingBytes : 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      if (partFile) rmSync(partFile, { force: true });
      throw new PackError(413, "That download is larger than Mentiq allows.");
    }
    if (partFile) appendFileSync(partFile, Buffer.from(value));
    else chunks.push(value);
  }

  if (partFile && existsSync(/*turbopackIgnore: true*/ partFile)) {
    renameSync(partFile, destFile);
    return readFileSync(/*turbopackIgnore: true*/ destFile);
  }
  return Buffer.concat(chunks);
}

const download = (url, limit) => downloadWithResume(url, limit, null);

function onlineBase() {
  if (isOfflineMode()) {
    throw new PackError(403, "Offline Mode is enabled in Settings. Turn off Offline Mode to reach the online catalogue.");
  }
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
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}$/),
  version: z.string().max(20),
  name: z.string().max(120),
  description: z.string().max(1500).default(""),
  audience: z.record(z.string(), z.unknown()).default({}),
  author: z.string().max(120).default(""),
  licence: z.string().max(60).default(""),
  reviewStatus: z.enum(["official", "reviewed", "community", "personal"]).optional(),
  file: z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}\.(?:json|mentiqpack)$/),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  signature: z.record(z.string(), z.unknown()).optional(),
  bytes: z.number().int().min(1).max(MAX_PACK_BYTES),
  counts: z.record(z.string(), z.number()).default({}),
});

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
  try {
    const paths = ensureDataStructure();
    writeFileSync(path.join(paths.catalogue, "catalog.json"), JSON.stringify(data, null, 2), "utf8");
    writeSettings({ catalog: { lastSyncedAt: new Date().toISOString() } });
  } catch {}
  return parsed.data.packs;
}

export async function installFromCatalog(packId) {
  const entry = (await fetchOnlineCatalog()).find((p) => p.id === packId);
  if (!entry) throw new PackError(404, "That pack isn't in the online catalogue.");
  if (entry.signature) {
    const sigCheck = verifyPackSignature(
      {
        id: entry.id,
        version: entry.version,
        sha256: entry.sha256,
        reviewStatus: entry.reviewStatus,
        author: entry.author,
      },
      entry.signature,
    );
    if (sigCheck.status === "invalid") {
      throw new PackError(422, sigCheck.message);
    }
  }
  const url = new URL(entry.file, onlineBase());
  const paths = ensureDataStructure();
  const downloadTarget = path.join(paths.packsDownloads, path.basename(entry.file));
  let bytes;
  try {
    bytes = await downloadWithResume(url, MAX_PACK_BYTES, downloadTarget);
  } catch (error) {
    if (error instanceof PackError) throw error;
    throw new PackError(502, "Mentiq couldn't download that pack. Partial progress is saved — try again when online.");
  }
  try {
    const parsed = await packFromBytes(bytes, entry.sha256);
    if (requiresSignedPacks() && parsed.signature?.status !== "verified_trusted") {
      throw new PackError(403, "Strict Signature Policy requires external downloads to carry a pinned trusted Ed25519 signature.");
    }
    const res = await installPack(parsed.pack, { source: "catalogue", format: parsed.format, checksum: parsed.checksum });
    rmSync(downloadTarget, { force: true });
    return res;
  } catch (error) {
    rmSync(downloadTarget, { force: true });
    throw error;
  }
}
