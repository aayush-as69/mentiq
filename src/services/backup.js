import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import yauzl from "yauzl";
import yazl from "yazl";
import { dataDir, db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { readSettings, writeSettings } from "@/lib/settings";
import { ensureDataStructure, getStoragePaths, getStorageUsage, safeJoin } from "@/lib/storage";
import { installPack, readBundledPack } from "@/packs/install";
import { parsePack } from "@/packs/schema";
import { refreshLearnerModel } from "@/services/learner";
import { generateIcsCalendar } from "@/services/planner";
import { invalidateSyllabus } from "@/services/syllabus";

const MAX_BACKUP_ENTRIES = 4000;
const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function zipToBuffer(zip) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    zip.outputStream.on("data", (c) => chunks.push(c));
    zip.outputStream.on("error", reject);
    zip.outputStream.on("end", () => resolve(Buffer.concat(chunks)));
    zip.end();
  });
}

function readZipEntries(zipBuffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(zipBuffer, { lazyEntries: true }, (err, zipfile) => {
      if (err || !zipfile) return reject(err || new Error("Invalid backup ZIP archive."));
      const files = new Map();
      let totalSize = 0;
      let count = 0;
      let settled = false;
      const fail = (e) => {
        if (settled) return;
        settled = true;
        try {
          zipfile.close();
        } catch {}
        reject(e);
      };

      zipfile.readEntry();
      zipfile.on("entry", (entry) => {
        count += 1;
        if (count > MAX_BACKUP_ENTRIES) return fail(new ApiError(413, "Backup archive has too many entries."));
        const name = String(entry.fileName || "").replace(/\\/g, "/");
        if (name.startsWith("/") || name.includes("..")) {
          return fail(new ApiError(400, `Unsafe path in backup archive: ${name}`));
        }
        const mode = (entry.externalFileAttributes >>> 16) & 0o170000;
        if (mode === 0o120000) return fail(new ApiError(400, `Symlinks are forbidden in backups: ${name}`));
        if (name.endsWith("/")) {
          zipfile.readEntry();
          return;
        }
        totalSize += entry.uncompressedSize;
        if (totalSize > MAX_BACKUP_BYTES) return fail(new ApiError(413, "Backup exceeds maximum 128 MB extracted size."));

        zipfile.openReadStream(entry, (sErr, stream) => {
          if (sErr || !stream) return fail(sErr || new Error("Failed reading backup entry."));
          const chunks = [];
          stream.on("data", (c) => chunks.push(c));
          stream.on("error", fail);
          stream.on("end", () => {
            files.set(name, Buffer.concat(chunks));
            zipfile.readEntry();
          });
        });
      });
      zipfile.on("error", fail);
      zipfile.on("end", () => {
        if (!settled) {
          settled = true;
          resolve(files);
        }
      });
    });
  });
}

function resolveLibraryFilePath(paths, storedName) {
  if (!storedName) return null;
  if (storedName.includes("/")) return safeJoin(paths.library, storedName);
  const leg = safeJoin(paths.legacyFiles, path.basename(storedName));
  if (existsSync(/*turbopackIgnore: true*/ leg)) return leg;
  return safeJoin(paths.libraryAttachments, path.basename(storedName));
}

function pruneOldBackups(paths, retainCount) {
  try {
    const keep = Math.max(1, Math.min(30, Number(retainCount) || 5));
    const entries = readdirSync(paths.backups)
      .filter((f) => f.endsWith(".zip"))
      .map((f) => ({ name: f, full: path.join(paths.backups, f), mtime: statSync(path.join(paths.backups, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const stale of entries.slice(keep)) {
      rmSync(stale.full, { force: true });
    }
  } catch {}
}

/** Creates a complete portable ZIP snapshot excluding API secrets (.secrets.json). */
export async function createWorkspaceBackup(userId, { reason = "manual", root = dataDir } = {}) {
  const paths = ensureDataStructure(root);
  const settings = readSettings(root);

  const [
    [userRow],
    [profile],
    enrolmentRows,
    packRows,
    subjectRows,
    conceptRows,
    questionRows,
    misconceptionRows,
    libraryRows,
    versionRows,
    annotationRows,
    masteryRows,
    attemptRows,
    examAttemptRows,
    reviewRows,
    studentMiscRows,
    mistakeRows,
    flashcardRows,
    fcReviewRows,
    eventRows,
    focusRows,
    studioRows,
    tutorRows,
  ] = await Promise.all([
    db.select().from(t.users).where(eq(t.users.id, userId)).limit(1),
    db.select().from(t.studentProfiles).where(eq(t.studentProfiles.userId, userId)).limit(1),
    db.select().from(t.enrolments).where(eq(t.enrolments.userId, userId)),
    db.select().from(t.installedPacks),
    db.select().from(t.subjects),
    db.select().from(t.concepts),
    db.select().from(t.questions),
    db.select().from(t.misconceptions),
    db.select().from(t.libraryItems).where(eq(t.libraryItems.userId, userId)),
    db.select().from(t.noteVersions).where(eq(t.noteVersions.userId, userId)),
    db.select().from(t.documentAnnotations).where(eq(t.documentAnnotations.userId, userId)),
    db.select().from(t.masteryRecords).where(eq(t.masteryRecords.userId, userId)),
    db.select().from(t.questionAttempts).where(eq(t.questionAttempts.userId, userId)),
    db.select().from(t.examAttempts).where(eq(t.examAttempts.userId, userId)),
    db.select().from(t.reviewSchedules).where(eq(t.reviewSchedules.userId, userId)),
    db.select().from(t.studentMisconceptions).where(eq(t.studentMisconceptions.userId, userId)),
    db.select().from(t.mistakeEntries).where(eq(t.mistakeEntries.userId, userId)),
    db.select().from(t.flashcards).where(eq(t.flashcards.userId, userId)),
    db.select().from(t.flashcardReviews).where(eq(t.flashcardReviews.userId, userId)),
    db.select().from(t.academicEvents).where(eq(t.academicEvents.userId, userId)),
    db.select().from(t.focusSessions).where(eq(t.focusSessions.userId, userId)),
    db.select().from(t.studioPacks).where(eq(t.studioPacks.userId, userId)),
    db.select().from(t.tutorMessages).where(eq(t.tutorMessages.userId, userId)),
  ]);

  const subjectSlugById = Object.fromEntries(subjectRows.map((s) => [s.id, s.slug]));
  const conceptSlugById = Object.fromEntries(conceptRows.map((c) => [c.id, c.slug]));
  const questionCodeById = Object.fromEntries(questionRows.map((q) => [q.id, q.code]));
  const miscCodeById = Object.fromEntries(misconceptionRows.map((m) => [m.id, m.code]));

  const payload = {
    format: 1,
    exportedAt: new Date().toISOString(),
    reason,
    user: userRow ? { name: userRow.name } : null,
    profile: profile ? { ...profile, activeSubjectSlug: profile.subjectId ? subjectSlugById[profile.subjectId] ?? null : null } : null,
    enrolments: enrolmentRows.map((e) => ({
      subjectSlug: subjectSlugById[e.subjectId] ?? null,
      diagnosticCompletedAt: e.diagnosticCompletedAt,
      addedAt: e.addedAt,
    })),
    installedPacks: packRows.map((p) => ({
      packId: p.packId,
      version: p.version,
      source: p.source,
      format: p.format,
      reviewStatus: p.reviewStatus,
      checksum: p.checksum,
      subjectSlug: subjectSlugById[p.subjectId] ?? null,
      content: p.content,
    })),
    libraryItems: libraryRows.map((item) => ({
      ...item,
      subjectSlug: item.subjectId ? subjectSlugById[item.subjectId] ?? null : null,
      conceptSlug: item.conceptId ? conceptSlugById[item.conceptId] ?? null : null,
    })),
    noteVersions: versionRows,
    documentAnnotations: annotationRows,
    masteryRecords: masteryRows.map((r) => ({ ...r, conceptSlug: conceptSlugById[r.conceptId] ?? null })),
    questionAttempts: attemptRows.map((a) => ({
      ...a,
      questionCode: questionCodeById[a.questionId] ?? null,
      conceptSlug: conceptSlugById[a.conceptId] ?? null,
    })),
    examAttempts: examAttemptRows.map((e) => ({
      ...e,
      subjectSlug: e.subjectId ? subjectSlugById[e.subjectId] ?? null : null,
      questionCodes: (e.questionIds ?? []).map((id) => questionCodeById[id]).filter(Boolean),
    })),
    reviewSchedules: reviewRows.map((s) => ({ ...s, conceptSlug: conceptSlugById[s.conceptId] ?? null })),
    studentMisconceptions: studentMiscRows.map((sm) => ({ ...sm, misconceptionCode: miscCodeById[sm.misconceptionId] ?? null })),
    mistakeEntries: mistakeRows.map((m) => ({
      ...m,
      subjectSlug: subjectSlugById[m.subjectId] ?? null,
      conceptSlug: conceptSlugById[m.conceptId] ?? null,
      questionCode: questionCodeById[m.questionId] ?? null,
      misconceptionCode: m.misconceptionId ? miscCodeById[m.misconceptionId] ?? null : null,
    })),
    flashcards: flashcardRows.map((fc) => ({
      ...fc,
      subjectSlug: subjectSlugById[fc.subjectId] ?? null,
      conceptSlug: fc.conceptId ? conceptSlugById[fc.conceptId] ?? null : null,
    })),
    flashcardReviews: fcReviewRows,
    academicEvents: eventRows.map((ev) => ({
      ...ev,
      subjectSlug: ev.subjectId ? subjectSlugById[ev.subjectId] ?? null : null,
    })),
    focusSessions: focusRows.map((f) => ({
      ...f,
      subjectSlug: f.subjectId ? subjectSlugById[f.subjectId] ?? null : null,
      conceptSlug: f.conceptId ? conceptSlugById[f.conceptId] ?? null : null,
    })),
    studioPacks: studioRows,
    tutorMessages: tutorRows.map((tm) => ({
      ...tm,
      subjectSlug: tm.subjectId ? subjectSlugById[tm.subjectId] ?? null : null,
    })),
    settings,
  };

  const workspaceBuf = Buffer.from(JSON.stringify(payload, null, 2), "utf8");
  const manifest = {
    app: "mentiq",
    format: 1,
    createdAt: payload.exportedAt,
    reason,
    excludesSecrets: true,
    workspaceSha256: sha256(workspaceBuf),
    counts: {
      packs: packRows.length,
      notesAndFiles: libraryRows.length,
      masteryRecords: masteryRows.length,
      attempts: attemptRows.length,
      mistakes: mistakeRows.length,
      flashcards: flashcardRows.length,
      plannerEvents: eventRows.length,
      focusSessions: focusRows.length,
      studioPacks: studioRows.length,
    },
  };

  const zip = new yazl.ZipFile();
  zip.addBuffer(Buffer.from(JSON.stringify(manifest, null, 2), "utf8"), "manifest.json");
  zip.addBuffer(workspaceBuf, "workspace.json");

  for (const item of libraryRows) {
    if (item.kind === "file" && item.storedName) {
      const diskPath = resolveLibraryFilePath(paths, item.storedName);
      if (diskPath && existsSync(/*turbopackIgnore: true*/ diskPath)) {
        const entryName = item.storedName.includes("/") ? `files/${item.storedName}` : `files/attachments/${path.basename(item.storedName)}`;
        zip.addBuffer(readFileSync(/*turbopackIgnore: true*/ diskPath), entryName);
      }
    }
  }

  const archiveBytes = await zipToBuffer(zip);
  const stamp = payload.exportedAt.replace(/[:.]/g, "-");
  const fileName = `mentiq-backup-${stamp}.zip`;
  const target = path.join(paths.backups, fileName);
  writeFileSync(target, archiveBytes);
  pruneOldBackups(paths, settings.storage?.backupRetention ?? 5);

  return { fileName, sizeBytes: archiveBytes.length, createdAt: payload.exportedAt, manifest, bytes: archiveBytes };
}

export async function listBackups(root = dataDir) {
  const paths = ensureDataStructure(root);
  const files = readdirSync(paths.backups)
    .filter((f) => f.endsWith(".zip"))
    .map((f) => {
      const full = path.join(paths.backups, f);
      const st = statSync(full);
      return { fileName: f, sizeBytes: st.size, createdAt: new Date(st.mtimeMs).toISOString() };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const item of files) {
    try {
      const entries = await readZipEntries(readFileSync(path.join(paths.backups, item.fileName)));
      const mf = JSON.parse(entries.get("manifest.json")?.toString("utf8") || "{}");
      const ws = entries.get("workspace.json");
      item.verified = Boolean(ws && mf.workspaceSha256 && sha256(ws) === mf.workspaceSha256);
      item.counts = mf.counts ?? null;
    } catch {
      item.verified = false;
    }
  }
  return files;
}

export async function previewBackupArchive(zipBuffer) {
  const entries = await readZipEntries(Buffer.from(zipBuffer));
  const mfRaw = entries.get("manifest.json");
  const wsRaw = entries.get("workspace.json");
  if (!mfRaw || !wsRaw) throw new ApiError(422, "Invalid mentiq backup archive (missing manifest or workspace.json).");

  const manifest = JSON.parse(mfRaw.toString("utf8"));
  if (!manifest.workspaceSha256 || sha256(wsRaw) !== manifest.workspaceSha256) {
    throw new ApiError(422, "Backup checksum mismatch — archive may be corrupted or modified.");
  }
  const workspace = JSON.parse(wsRaw.toString("utf8"));
  return {
    manifest,
    workspaceSummary: {
      exportedAt: workspace.exportedAt,
      userName: workspace.user?.name ?? "Student",
      packs: (workspace.installedPacks ?? []).map((p) => ({ packId: p.packId, version: p.version })),
      notesCount: (workspace.libraryItems ?? []).length,
      masteryCount: (workspace.masteryRecords ?? []).length,
      attemptsCount: (workspace.questionAttempts ?? []).length,
      mistakesCount: (workspace.mistakeEntries ?? []).length,
      flashcardsCount: (workspace.flashcards ?? []).length,
      eventsCount: (workspace.academicEvents ?? []).length,
      studioCount: (workspace.studioPacks ?? []).length,
    },
  };
}

/**
 * Full verified restoration of packs, student progress, notes, binary attachments,
 * mistakes, flashcards, planner milestones, and studio projects (preserves host secrets).
 */
export async function restoreWorkspaceBackup(userId, zipBuffer, { root = dataDir } = {}) {
  const entries = await readZipEntries(Buffer.from(zipBuffer));
  const mfRaw = entries.get("manifest.json");
  const wsRaw = entries.get("workspace.json");
  if (!mfRaw || !wsRaw) throw new ApiError(422, "Invalid backup archive.");
  const manifest = JSON.parse(mfRaw.toString("utf8"));
  if (sha256(wsRaw) !== manifest.workspaceSha256) {
    throw new ApiError(422, "Backup checksum verification failed — aborting restore.");
  }
  const ws = JSON.parse(wsRaw.toString("utf8"));

  // 1. Ensure packs from backup exist locally cleanly
  for (const p of ws.installedPacks ?? []) {
    const [already] = await db.select({ id: t.installedPacks.id }).from(t.installedPacks).where(eq(t.installedPacks.packId, p.packId)).limit(1);
    if (!already) {
      if (p.content) {
        await installPack(parsePack(p.content), { source: p.source === "studio" ? "studio" : "file", format: p.format || 1, checksum: p.checksum ?? null });
      } else {
        const bundled = readBundledPack(p.packId);
        await installPack(bundled.pack, { source: "bundled", checksum: bundled.checksum });
      }
    }
  }
  invalidateSyllabus();

  const [subjectRows, conceptRows, questionRows, miscRows] = await Promise.all([
    db.select().from(t.subjects),
    db.select().from(t.concepts),
    db.select().from(t.questions),
    db.select().from(t.misconceptions),
  ]);
  const subjectBySlug = Object.fromEntries(subjectRows.map((s) => [s.slug, s]));
  const conceptBySlug = Object.fromEntries(conceptRows.map((c) => [c.slug, c]));
  const questionByCode = Object.fromEntries(questionRows.map((q) => [q.code, q]));
  const miscByCode = Object.fromEntries(miscRows.map((m) => [m.code, m]));

  const paths = ensureDataStructure(root);

  await db.transaction(async (tx) => {
    if (ws.user?.name) {
      await tx.update(t.users).set({ name: ws.user.name }).where(eq(t.users.id, userId));
    }

    // Replace user-scoped learning state cleanly
    await tx.delete(t.flashcardReviews).where(eq(t.flashcardReviews.userId, userId));
    await tx.delete(t.flashcards).where(eq(t.flashcards.userId, userId));
    await tx.delete(t.mistakeEntries).where(eq(t.mistakeEntries.userId, userId));
    await tx.delete(t.studentMisconceptions).where(eq(t.studentMisconceptions.userId, userId));
    await tx.delete(t.reviewSchedules).where(eq(t.reviewSchedules.userId, userId));
    await tx.delete(t.masteryRecords).where(eq(t.masteryRecords.userId, userId));
    await tx.delete(t.questionAttempts).where(eq(t.questionAttempts.userId, userId));
    await tx.delete(t.examAttempts).where(eq(t.examAttempts.userId, userId));
    await tx.delete(t.academicEvents).where(eq(t.academicEvents.userId, userId));
    await tx.delete(t.focusSessions).where(eq(t.focusSessions.userId, userId));
    await tx.delete(t.documentAnnotations).where(eq(t.documentAnnotations.userId, userId));
    await tx.delete(t.noteVersions).where(eq(t.noteVersions.userId, userId));
    await tx.delete(t.libraryItems).where(eq(t.libraryItems.userId, userId));
    await tx.delete(t.tutorMessages).where(eq(t.tutorMessages.userId, userId));
    await tx.delete(t.enrolments).where(eq(t.enrolments.userId, userId));
    await tx.delete(t.studioPacks).where(eq(t.studioPacks.userId, userId));

    if (ws.profile) {
      const p = ws.profile;
      const subjId = p.activeSubjectSlug ? subjectBySlug[p.activeSubjectSlug]?.id ?? null : null;
      await tx
        .update(t.studentProfiles)
        .set({
          subjectId: subjId,
          studyLevel: p.studyLevel || "school",
          board: p.board ?? null,
          university: p.university ?? null,
          grade: p.grade ?? null,
          course: p.course ?? null,
          programme: p.programme ?? null,
          branch: p.branch ?? null,
          year: p.year ?? null,
          semester: p.semester ?? null,
          exam: p.exam ?? null,
          upcomingExams: p.upcomingExams ?? [],
          dailyMinutes: p.dailyMinutes ?? 45,
          targetScore: p.targetScore ?? null,
          weeklyGoal: p.weeklyGoal ?? 30,
          skippedOnboarding: Boolean(p.skippedOnboarding),
          onboardedAt: p.onboardedAt ? new Date(p.onboardedAt) : new Date(),
        })
        .where(eq(t.studentProfiles.userId, userId));
    }

    for (const en of ws.enrolments ?? []) {
      const s = en.subjectSlug ? subjectBySlug[en.subjectSlug] : null;
      if (!s) continue;
      await tx
        .insert(t.enrolments)
        .values({
          userId,
          subjectId: s.id,
          diagnosticCompletedAt: en.diagnosticCompletedAt ? new Date(en.diagnosticCompletedAt) : null,
          addedAt: en.addedAt ? new Date(en.addedAt) : new Date(),
        })
        .onConflictDoNothing();
    }

    const oldLibToNewLib = {};
    for (const item of ws.libraryItems ?? []) {
      const subj = item.subjectSlug ? subjectBySlug[item.subjectSlug] : null;
      const conc = item.conceptSlug ? conceptBySlug[item.conceptSlug] : null;
      let restoredStoredName = item.storedName ?? null;
      if (item.kind === "file" && restoredStoredName) {
        const archiveKey = restoredStoredName.includes("/") ? `files/${restoredStoredName}` : `files/attachments/${path.basename(restoredStoredName)}`;
        const buf = entries.get(archiveKey);
        if (buf) {
          restoredStoredName = restoredStoredName.includes("/") ? restoredStoredName : `attachments/${path.basename(restoredStoredName)}`;
          const dest = safeJoin(paths.library, restoredStoredName);
          mkdirSync(path.dirname(dest), { recursive: true });
          writeFileSync(dest, buf);
        }
      }
      const [inserted] = await tx
        .insert(t.libraryItems)
        .values({
          userId,
          subjectId: subj?.id ?? null,
          conceptId: conc?.id ?? null,
          kind: item.kind,
          title: item.title,
          body: item.body ?? null,
          url: item.url ?? null,
          fileName: item.fileName ?? null,
          storedName: restoredStoredName,
          mime: item.mime ?? null,
          size: item.size ?? null,
          contentHash: item.contentHash ?? null,
          extractedText: item.extractedText ?? null,
          ocrRequired: Boolean(item.ocrRequired),
          collection: item.collection ?? null,
          isBookmarked: Boolean(item.isBookmarked),
          links: item.links ?? [],
          readingPosition: item.readingPosition ?? {},
          tags: item.tags ?? [],
          deletedAt: item.deletedAt ? new Date(item.deletedAt) : null,
          createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
          updatedAt: item.updatedAt ? new Date(item.updatedAt) : new Date(),
        })
        .returning({ id: t.libraryItems.id });
      oldLibToNewLib[item.id] = inserted.id;
    }

    for (const ver of ws.noteVersions ?? []) {
      const newId = oldLibToNewLib[ver.itemId];
      if (!newId) continue;
      await tx.insert(t.noteVersions).values({ itemId: newId, userId, title: ver.title, body: ver.body, createdAt: ver.createdAt ? new Date(ver.createdAt) : new Date() });
    }

    for (const ann of ws.documentAnnotations ?? []) {
      const newId = oldLibToNewLib[ann.itemId];
      if (!newId) continue;
      await tx.insert(t.documentAnnotations).values({
        itemId: newId,
        userId,
        page: ann.page || 1,
        kind: ann.kind || "note",
        quote: ann.quote ?? null,
        note: ann.note ?? null,
        color: ann.color || "ochre",
        createdAt: ann.createdAt ? new Date(ann.createdAt) : new Date(),
      });
    }

    for (const r of ws.masteryRecords ?? []) {
      const c = r.conceptSlug ? conceptBySlug[r.conceptSlug] : null;
      if (!c) continue;
      await tx.insert(t.masteryRecords).values({
        userId,
        conceptId: c.id,
        mastery: r.mastery,
        confidence: r.confidence,
        accuracy: r.accuracy,
        attempts: r.attempts,
        correct: r.correct,
        avgTimeSeconds: r.avgTimeSeconds,
        difficultyHandled: r.difficultyHandled,
        recentResults: r.recentResults ?? [],
        trend: r.trend || "steady",
        hintRate: r.hintRate ?? 0,
        lastPracticedAt: r.lastPracticedAt ? new Date(r.lastPracticedAt) : null,
        updatedAt: r.updatedAt ? new Date(r.updatedAt) : new Date(),
      });
    }

    for (const rs of ws.reviewSchedules ?? []) {
      const c = rs.conceptSlug ? conceptBySlug[rs.conceptSlug] : null;
      if (!c) continue;
      await tx.insert(t.reviewSchedules).values({
        userId,
        conceptId: c.id,
        dueAt: new Date(rs.dueAt),
        intervalDays: rs.intervalDays,
        ease: rs.ease,
        repetitions: rs.repetitions,
        lapses: rs.lapses,
        lastReviewedAt: rs.lastReviewedAt ? new Date(rs.lastReviewedAt) : null,
        lastResult: rs.lastResult ?? null,
      });
    }

    for (const sm of ws.studentMisconceptions ?? []) {
      const m = sm.misconceptionCode ? miscByCode[sm.misconceptionCode] : null;
      if (!m) continue;
      await tx.insert(t.studentMisconceptions).values({
        userId,
        misconceptionId: m.id,
        occurrences: sm.occurrences,
        correctAfter: sm.correctAfter,
        status: sm.status,
        lastConfidence: sm.lastConfidence,
        firstDetectedAt: sm.firstDetectedAt ? new Date(sm.firstDetectedAt) : new Date(),
        lastDetectedAt: sm.lastDetectedAt ? new Date(sm.lastDetectedAt) : new Date(),
        resolvedAt: sm.resolvedAt ? new Date(sm.resolvedAt) : null,
      });
    }

    for (const a of ws.questionAttempts ?? []) {
      const q = a.questionCode ? questionByCode[a.questionCode] : null;
      const c = a.conceptSlug ? conceptBySlug[a.conceptSlug] : null;
      if (!q || !c) continue;
      await tx.insert(t.questionAttempts).values({
        userId,
        questionId: q.id,
        conceptId: c.id,
        answer: a.answer,
        reasoning: a.reasoning ?? null,
        isCorrect: Boolean(a.isCorrect),
        selfConfidence: a.selfConfidence ?? 0.6,
        timeSeconds: a.timeSeconds ?? 0,
        hintsUsed: a.hintsUsed ?? 0,
        errorType: a.errorType || "none",
        misconceptionCode: a.misconceptionCode ?? null,
        context: a.context || "practice",
        createdAt: a.createdAt ? new Date(a.createdAt) : new Date(),
      });
    }

    for (const m of ws.mistakeEntries ?? []) {
      const subj = m.subjectSlug ? subjectBySlug[m.subjectSlug] : null;
      const conc = m.conceptSlug ? conceptBySlug[m.conceptSlug] : null;
      const q = m.questionCode ? questionByCode[m.questionCode] : null;
      if (!subj || !conc || !q) continue;
      const misc = m.misconceptionCode ? miscByCode[m.misconceptionCode] : null;
      await tx.insert(t.mistakeEntries).values({
        userId,
        subjectId: subj.id,
        questionId: q.id,
        conceptId: conc.id,
        studentAnswer: m.studentAnswer ?? null,
        expectedAnswer: m.expectedAnswer ?? null,
        errorCategory: m.errorCategory || "unclassified",
        confidence: m.confidence ?? 0.6,
        reasoning: m.reasoning ?? null,
        misconceptionId: misc?.id ?? null,
        personalNote: m.personalNote ?? null,
        isBookmarked: Boolean(m.isBookmarked),
        status: m.status || "open",
        reattemptCount: m.reattemptCount ?? 0,
        lastReattemptedAt: m.lastReattemptedAt ? new Date(m.lastReattemptedAt) : null,
        resolvedAt: m.resolvedAt ? new Date(m.resolvedAt) : null,
        createdAt: m.createdAt ? new Date(m.createdAt) : new Date(),
      });
    }

    for (const fc of ws.flashcards ?? []) {
      const subj = fc.subjectSlug ? subjectBySlug[fc.subjectSlug] : null;
      if (!subj) continue;
      const conc = fc.conceptSlug ? conceptBySlug[fc.conceptSlug] : null;
      await tx.insert(t.flashcards).values({
        userId,
        subjectId: subj.id,
        conceptId: conc?.id ?? null,
        sourceKind: fc.sourceKind || "manual",
        sourceId: fc.sourceId ?? null,
        cardType: fc.cardType || "basic",
        front: fc.front,
        back: fc.back,
        hint: fc.hint ?? null,
        tags: fc.tags ?? [],
        fsrsState: fc.fsrsState || "new",
        stability: fc.stability ?? 0,
        difficulty: fc.difficulty ?? 5,
        elapsedDays: fc.elapsedDays ?? 0,
        scheduledDays: fc.scheduledDays ?? 0,
        reps: fc.reps ?? 0,
        lapses: fc.lapses ?? 0,
        dueAt: fc.dueAt ? new Date(fc.dueAt) : new Date(),
        lastReviewedAt: fc.lastReviewedAt ? new Date(fc.lastReviewedAt) : null,
        createdAt: fc.createdAt ? new Date(fc.createdAt) : new Date(),
      });
    }

    for (const ev of ws.academicEvents ?? []) {
      const subj = ev.subjectSlug ? subjectBySlug[ev.subjectSlug] : null;
      await tx.insert(t.academicEvents).values({
        userId,
        subjectId: subj?.id ?? null,
        kind: ev.kind || "task",
        title: ev.title,
        description: ev.description ?? null,
        dueAt: new Date(ev.dueAt),
        estimatedMinutes: ev.estimatedMinutes ?? 30,
        priority: ev.priority ?? 2,
        recurrence: ev.recurrence || "none",
        status: ev.status || "pending",
        completedAt: ev.completedAt ? new Date(ev.completedAt) : null,
        createdAt: ev.createdAt ? new Date(ev.createdAt) : new Date(),
      });
    }

    for (const f of ws.focusSessions ?? []) {
      const subj = f.subjectSlug ? subjectBySlug[f.subjectSlug] : null;
      const conc = f.conceptSlug ? conceptBySlug[f.conceptSlug] : null;
      await tx.insert(t.focusSessions).values({
        userId,
        subjectId: subj?.id ?? null,
        conceptId: conc?.id ?? null,
        goal: f.goal,
        plannedMinutes: f.plannedMinutes ?? 25,
        actualSeconds: f.actualSeconds ?? 0,
        notes: f.notes ?? null,
        status: f.status || "completed",
        startedAt: f.startedAt ? new Date(f.startedAt) : new Date(),
        endedAt: f.endedAt ? new Date(f.endedAt) : null,
      });
    }

    for (const st of ws.studioPacks ?? []) {
      await tx.insert(t.studioPacks).values({
        userId,
        packId: st.packId,
        version: st.version,
        title: st.title,
        sourcePackId: st.sourcePackId ?? null,
        content: st.content,
        validationReport: st.validationReport ?? {},
        history: st.history ?? [],
      });
    }

    for (const tm of ws.tutorMessages ?? []) {
      const subj = tm.subjectSlug ? subjectBySlug[tm.subjectSlug] : null;
      await tx.insert(t.tutorMessages).values({
        userId,
        subjectId: subj?.id ?? null,
        role: tm.role,
        content: tm.content,
        citations: tm.citations ?? [],
        meta: tm.meta ?? {},
        createdAt: tm.createdAt ? new Date(tm.createdAt) : new Date(),
      });
    }
  });

  if (ws.settings && typeof ws.settings === "object") {
    writeSettings(ws.settings, root);
  }
  await refreshLearnerModel(userId);
  return { restored: true, manifest };
}

/** Exports clean human-portable notes (.md), calendar (.ics), history (.json), and uploaded documents in a ZIP. */
export async function exportPortableStudentData(userId, { root = dataDir } = {}) {
  const paths = getStoragePaths(root);
  const [notes, mistakes, flashcards, attempts, ics] = await Promise.all([
    db.select().from(t.libraryItems).where(eq(t.libraryItems.userId, userId)),
    db.select().from(t.mistakeEntries).where(eq(t.mistakeEntries.userId, userId)),
    db.select().from(t.flashcards).where(eq(t.flashcards.userId, userId)),
    db.select().from(t.questionAttempts).where(eq(t.questionAttempts.userId, userId)),
    generateIcsCalendar(userId, null),
  ]);

  const zip = new yazl.ZipFile();
  zip.addBuffer(Buffer.from(ics, "utf8"), "academic-plan.ics");
  zip.addBuffer(Buffer.from(JSON.stringify({ exportedAt: new Date().toISOString(), mistakes, flashcards, attempts }, null, 2), "utf8"), "learning-history.json");

  for (const item of notes) {
    const safeName = `${item.id}-${String(item.title || "note").replace(/[^a-z0-9-_]+/gi, "-").slice(0, 50)}`;
    if (item.kind === "note") {
      const fm = `---\ntitle: "${String(item.title).replace(/"/g, "'")}"\ntags: ${JSON.stringify(item.tags ?? [])}\ncollection: ${JSON.stringify(item.collection ?? "")}\n---\n\n`;
      zip.addBuffer(Buffer.from(fm + (item.body ?? ""), "utf8"), `notes/${safeName}.md`);
    } else if (item.kind === "file" && item.storedName) {
      const diskPath = resolveLibraryFilePath(paths, item.storedName);
      if (diskPath && existsSync(/*turbopackIgnore: true*/ diskPath)) {
        zip.addBuffer(readFileSync(/*turbopackIgnore: true*/ diskPath), `documents/${item.fileName || safeName}`);
      }
    }
  }

  const bytes = await zipToBuffer(zip);
  return { fileName: `mentiq-portable-export-${new Date().toISOString().slice(0, 10)}.zip`, bytes };
}

/** Verifies DB connectivity, storage folders, installed packs, and missing binary file references. */
export async function runIntegrityCheck(userId, { root = dataDir } = {}) {
  const paths = ensureDataStructure(root);
  const usage = getStorageUsage(root);
  const issues = [];

  await db.execute(sql`select 1`);
  const [packRows, libFiles] = await Promise.all([
    db.select({ packId: t.installedPacks.packId, version: t.installedPacks.version }).from(t.installedPacks),
    db.select({ id: t.libraryItems.id, title: t.libraryItems.title, storedName: t.libraryItems.storedName }).from(t.libraryItems).where(and(eq(t.libraryItems.userId, userId), eq(t.libraryItems.kind, "file"))),
  ]);

  for (const f of libFiles) {
    if (f.storedName) {
      const diskPath = resolveLibraryFilePath(paths, f.storedName);
      if (!diskPath || !existsSync(/*turbopackIgnore: true*/ diskPath)) {
        issues.push(`Missing file on disk for document #${f.id} ("${f.title}").`);
      }
    }
  }

  return {
    ok: issues.length === 0,
    checkedAt: new Date().toISOString(),
    installedPacksCount: packRows.length,
    uploadedFilesChecked: libFiles.length,
    issues,
    usage,
  };
}
