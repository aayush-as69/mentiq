// Knowledge workspace: local notes, files, links, backlinks, collections, version history & trash.
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ilike, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db, dataDir } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { extractNoteLinks } from "@/lib/markdown";
import { classifyUploadFolder, extractDocumentText } from "@/lib/documents";
import { readSettings } from "@/lib/settings";
import { ensureDataStructure, getStoragePaths, safeJoin } from "@/lib/storage";
import { getSyllabus } from "@/services/syllabus";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const VIEWABLE = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp", "text/plain", "text/markdown"]);

const like = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function maxUploadBytes() {
  const mb = Number(readSettings().storage?.maxFileMb ?? 25);
  return Math.max(1, Math.min(100, mb)) * 1024 * 1024;
}

function cleanTags(tags) {
  const list = Array.isArray(tags) ? tags : String(tags ?? "").split(",");
  return [...new Set(list.map((x) => String(x).trim().toLowerCase().replace(/\s+/g, "-").slice(0, 30)).filter(Boolean))].slice(0, 12);
}

async function placement({ subjectId, conceptSlug }) {
  const syllabus = await getSyllabus();
  if (conceptSlug) {
    const concept = syllabus.conceptBySlug[conceptSlug];
    if (!concept) throw new ApiError(400, "That topic isn't in any installed pack.");
    return { subjectId: concept.subjectId, conceptId: concept.id };
  }
  if (subjectId) {
    if (!syllabus.subjects.some((s) => s.id === subjectId)) throw new ApiError(400, "That subject isn't installed.");
    return { subjectId, conceptId: null };
  }
  return { subjectId: null, conceptId: null };
}

function decorate(item, syllabus) {
  const concept = item.conceptId ? syllabus.conceptById[item.conceptId] : null;
  const subject = item.subjectId ? syllabus.subjects.find((s) => s.id === item.subjectId) : null;
  const { storedName: _stored, ...rest } = item;
  return {
    ...rest,
    conceptSlug: concept?.slug ?? null,
    conceptName: concept?.name ?? null,
    subjectName: subject?.name ?? null,
    viewable: VIEWABLE.has(item.mime),
    isPdf: item.mime === "application/pdf" || String(item.fileName ?? "").toLowerCase().endsWith(".pdf"),
  };
}

export async function listItems(userId, { q, subjectId, conceptId, kind, tag, collection, bookmarked, trashed = false } = {}) {
  const where = [eq(t.libraryItems.userId, userId), trashed ? isNotNull(t.libraryItems.deletedAt) : isNull(t.libraryItems.deletedAt)];
  if (q) {
    const pattern = like(q.trim());
    where.push(
      or(
        ilike(t.libraryItems.title, pattern),
        ilike(t.libraryItems.body, pattern),
        ilike(t.libraryItems.extractedText, pattern),
        ilike(t.libraryItems.fileName, pattern),
        ilike(t.libraryItems.url, pattern),
        sql`${t.libraryItems.tags}::text ilike ${pattern}`,
      ),
    );
  }
  if (subjectId) where.push(eq(t.libraryItems.subjectId, subjectId));
  if (conceptId) where.push(eq(t.libraryItems.conceptId, conceptId));
  if (kind) where.push(eq(t.libraryItems.kind, kind));
  if (collection) where.push(eq(t.libraryItems.collection, collection));
  if (bookmarked) where.push(eq(t.libraryItems.isBookmarked, true));
  if (tag) where.push(sql`${t.libraryItems.tags} @> ${JSON.stringify([tag])}::jsonb`);
  const [rows, syllabus] = await Promise.all([
    db.select().from(t.libraryItems).where(and(...where)).orderBy(desc(t.libraryItems.isBookmarked), desc(t.libraryItems.updatedAt), desc(t.libraryItems.id)).limit(300),
    getSyllabus(),
  ]);
  return rows.map((r) => decorate(r, syllabus));
}

export async function getItem(userId, id, { includeTrashed = false } = {}) {
  const conditions = [eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId)];
  if (!includeTrashed) conditions.push(isNull(t.libraryItems.deletedAt));
  const [row] = await db.select().from(t.libraryItems).where(and(...conditions)).limit(1);
  if (!row) throw new ApiError(404, "That item isn't in your notes.");
  return decorate(row, await getSyllabus());
}

export async function getNoteGraph(userId, item) {
  const all = await db
    .select({ id: t.libraryItems.id, title: t.libraryItems.title, links: t.libraryItems.links, kind: t.libraryItems.kind })
    .from(t.libraryItems)
    .where(and(eq(t.libraryItems.userId, userId), isNull(t.libraryItems.deletedAt)));
  const titleMap = Object.fromEntries(all.map((n) => [n.title.toLowerCase(), n.id]));
  const lowerTitle = item.title.toLowerCase();
  const backlinks = all.filter(
    (other) => other.id !== item.id && Array.isArray(other.links) && other.links.some((l) => String(l).toLowerCase() === lowerTitle),
  );
  const outgoing = (item.links ?? []).map((title) => ({ title, id: titleMap[String(title).toLowerCase()] ?? null }));
  return { titleMap, backlinks, outgoing };
}

export async function listTags(userId) {
  const rows = await db
    .select({ tags: t.libraryItems.tags, collection: t.libraryItems.collection })
    .from(t.libraryItems)
    .where(and(eq(t.libraryItems.userId, userId), isNull(t.libraryItems.deletedAt)));
  const counts = {};
  for (const r of rows) for (const tag of r.tags ?? []) counts[tag] = (counts[tag] ?? 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, n]) => ({ tag, n }));
}

export async function listCollections(userId) {
  const rows = await db
    .select({ collection: t.libraryItems.collection })
    .from(t.libraryItems)
    .where(and(eq(t.libraryItems.userId, userId), isNull(t.libraryItems.deletedAt), isNotNull(t.libraryItems.collection)));
  const counts = {};
  for (const r of rows) if (r.collection) counts[r.collection] = (counts[r.collection] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
}

export async function createItem(userId, input) {
  const where = await placement(input);
  const links = input.kind === "note" ? extractNoteLinks(input.body ?? "") : [];
  const base = {
    userId,
    kind: input.kind,
    title: input.title,
    tags: cleanTags(input.tags),
    collection: input.collection?.trim() || null,
    isBookmarked: Boolean(input.isBookmarked),
    links,
    ...where,
  };
  const values = input.kind === "link" ? { ...base, url: input.url, body: input.body ?? null } : { ...base, body: input.body ?? "" };
  const [row] = await db.insert(t.libraryItems).values(values).returning({ id: t.libraryItems.id });
  return row;
}

export async function createFileItem(userId, file, input) {
  if (!file || typeof file.arrayBuffer !== "function" || !file.size) throw new ApiError(400, "Choose a file to add.");
  const limit = maxUploadBytes();
  if (file.size > limit) throw new ApiError(413, `Files can be at most ${Math.round(limit / 1024 / 1024)} MB.`);

  const where = await placement(input);
  const fileName = path.basename(String(file.name || "file")).replace(/[\u0000-\u001f"\\/]/g, "_").slice(0, 200) || "file";
  const mime = String(file.type || "application/octet-stream").slice(0, 120);
  const buffer = Buffer.from(await file.arrayBuffer());
  const contentHash = createHash("sha256").update(buffer).digest("hex");

  const [duplicate] = await db
    .select({ id: t.libraryItems.id, title: t.libraryItems.title })
    .from(t.libraryItems)
    .where(and(eq(t.libraryItems.userId, userId), eq(t.libraryItems.contentHash, contentHash), isNull(t.libraryItems.deletedAt)))
    .limit(1);

  const folder = classifyUploadFolder(mime, fileName);
  const paths = ensureDataStructure(dataDir);
  const folderPath = folder === "images" ? paths.libraryImages : folder === "documents" ? paths.libraryDocuments : paths.libraryAttachments;
  const relStoredName = `${folder}/${randomBytes(16).toString("hex")}.bin`;
  const targetPath = safeJoin(paths.library, relStoredName);
  await mkdir(folderPath, { recursive: true });
  await writeFile(targetPath, buffer);

  const { extractedText, ocrRequired } = await extractDocumentText(buffer, mime, fileName);

  try {
    const [row] = await db
      .insert(t.libraryItems)
      .values({
        userId,
        kind: "file",
        title: input.title || fileName,
        body: input.body ?? null,
        fileName,
        storedName: relStoredName,
        mime,
        size: file.size,
        contentHash,
        extractedText,
        ocrRequired,
        collection: input.collection?.trim() || null,
        isBookmarked: Boolean(input.isBookmarked),
        tags: cleanTags(input.tags),
        ...where,
      })
      .returning({ id: t.libraryItems.id });
    return { ...row, ocrRequired, duplicateOf: duplicate ?? null };
  } catch (error) {
    await rm(targetPath, { force: true });
    throw error;
  }
}

export async function updateItem(userId, id, input) {
  const current = await getItem(userId, id);
  const values = { updatedAt: new Date() };
  if (input.title !== undefined) values.title = input.title;
  if (input.body !== undefined) {
    values.body = input.body;
    if (current.kind === "note") values.links = extractNoteLinks(input.body);
  }
  if (input.url !== undefined && current.kind === "link") values.url = input.url;
  if (input.tags !== undefined) values.tags = cleanTags(input.tags);
  if (input.collection !== undefined) values.collection = input.collection ? String(input.collection).trim().slice(0, 80) : null;
  if (input.isBookmarked !== undefined) values.isBookmarked = Boolean(input.isBookmarked);
  if (input.readingPosition !== undefined) values.readingPosition = input.readingPosition;
  if (input.conceptSlug !== undefined || input.subjectId !== undefined) Object.assign(values, await placement(input));

  // Save version snapshot for note edits when content changed substantially
  if (current.kind === "note" && (input.body !== undefined || input.title !== undefined) && (input.body !== current.body || input.title !== current.title)) {
    await db.insert(t.noteVersions).values({ itemId: id, userId, title: current.title, body: current.body ?? "" });
  }

  await db.update(t.libraryItems).set(values).where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId)));
  return { id, savedAt: values.updatedAt.toISOString() };
}

export async function listNoteVersions(userId, itemId) {
  return db
    .select()
    .from(t.noteVersions)
    .where(and(eq(t.noteVersions.itemId, itemId), eq(t.noteVersions.userId, userId)))
    .orderBy(desc(t.noteVersions.createdAt))
    .limit(20);
}

export async function restoreNoteVersion(userId, itemId, versionId) {
  const [ver] = await db
    .select()
    .from(t.noteVersions)
    .where(and(eq(t.noteVersions.id, versionId), eq(t.noteVersions.itemId, itemId), eq(t.noteVersions.userId, userId)))
    .limit(1);
  if (!ver) throw new ApiError(404, "Note version not found.");
  return updateItem(userId, itemId, { title: ver.title, body: ver.body ?? "" });
}

function resolveStoredFile(storedName) {
  const paths = getStoragePaths(dataDir);
  if (storedName.includes("/")) {
    return safeJoin(paths.library, storedName);
  }
  const legacy = safeJoin(paths.legacyFiles, path.basename(storedName));
  if (existsSync(legacy)) return legacy;
  return safeJoin(paths.libraryAttachments, path.basename(storedName));
}

export async function deleteItem(userId, id, { permanent = false } = {}) {
  if (permanent) {
    const [row] = await db
      .delete(t.libraryItems)
      .where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId)))
      .returning({ storedName: t.libraryItems.storedName });
    if (!row) throw new ApiError(404, "That item isn't in your notes.");
    if (row.storedName) await rm(resolveStoredFile(row.storedName), { force: true }).catch(() => {});
    return { id, permanent: true };
  }
  const [row] = await db
    .update(t.libraryItems)
    .set({ deletedAt: new Date() })
    .where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId), isNull(t.libraryItems.deletedAt)))
    .returning({ id: t.libraryItems.id });
  if (!row) throw new ApiError(404, "That item isn't in your notes.");
  return { id, trashed: true };
}

export async function restoreItem(userId, id) {
  const [row] = await db
    .update(t.libraryItems)
    .set({ deletedAt: null, updatedAt: new Date() })
    .where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId), isNotNull(t.libraryItems.deletedAt)))
    .returning({ id: t.libraryItems.id });
  if (!row) throw new ApiError(404, "Item not found in trash.");
  return { id, restored: true };
}

export async function readItemFile(userId, id) {
  const [row] = await db
    .select()
    .from(t.libraryItems)
    .where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId), eq(t.libraryItems.kind, "file"), isNull(t.libraryItems.deletedAt)))
    .limit(1);
  if (!row?.storedName) throw new ApiError(404, "That file isn't in your notes.");
  try {
    const bytes = await readFile(resolveStoredFile(row.storedName));
    return { bytes, fileName: row.fileName, mime: row.mime, viewable: VIEWABLE.has(row.mime) };
  } catch {
    throw new ApiError(404, "The file is missing from the data folder.");
  }
}

export async function listAnnotations(userId, itemId) {
  return db
    .select()
    .from(t.documentAnnotations)
    .where(and(eq(t.documentAnnotations.itemId, itemId), eq(t.documentAnnotations.userId, userId)))
    .orderBy(t.documentAnnotations.page, desc(t.documentAnnotations.createdAt));
}

export async function createAnnotation(userId, itemId, input) {
  await getItem(userId, itemId);
  const [row] = await db
    .insert(t.documentAnnotations)
    .values({
      itemId,
      userId,
      page: Math.max(1, Number(input.page) || 1),
      kind: input.kind || "note",
      quote: input.quote ? String(input.quote).slice(0, 2000) : null,
      note: input.note ? String(input.note).slice(0, 4000) : null,
      color: input.color || "ochre",
      linkedItemId: input.linkedItemId ?? null,
    })
    .returning();
  return row;
}

export async function deleteAnnotation(userId, itemId, annotationId) {
  const [row] = await db
    .delete(t.documentAnnotations)
    .where(and(eq(t.documentAnnotations.id, annotationId), eq(t.documentAnnotations.itemId, itemId), eq(t.documentAnnotations.userId, userId)))
    .returning({ id: t.documentAnnotations.id });
  if (!row) throw new ApiError(404, "Annotation not found.");
  return row;
}

export async function applyItemOcr(userId, itemId, { text = null, mode = "client", lang = "eng" } = {}) {
  const item = await getItem(userId, itemId);
  if (item.kind !== "file") {
    throw new ApiError(400, "OCR applies only to uploaded PDFs and image files.");
  }

  let resolvedText = typeof text === "string" ? text.replace(/\u0000/g, "").trim() : "";
  if (mode === "server" && !resolvedText) {
    if (!item.mime?.startsWith("image/")) {
      throw new ApiError(400, "Server OCR accepts image files directly; run client canvas OCR in the PDF viewer for scanned PDFs.");
    }
    const { bytes } = await readItemFile(userId, itemId);
    const { recognizeImageBuffer } = await import("@/lib/ocr");
    resolvedText = await recognizeImageBuffer(bytes, { lang });
  }

  const normalized = resolvedText.slice(0, 250_000);
  if (!normalized) {
    throw new ApiError(422, "No readable text was detected by local OCR.");
  }

  const nextExtracted = item.extractedText
    ? `${item.extractedText}\n\n[OCR]\n${normalized}`.slice(0, 250_000)
    : normalized;

  await db
    .update(t.libraryItems)
    .set({
      extractedText: nextExtracted,
      ocrRequired: false,
      updatedAt: new Date(),
    })
    .where(and(eq(t.libraryItems.id, itemId), eq(t.libraryItems.userId, userId)));

  return {
    ok: true,
    id: itemId,
    ocrRequired: false,
    characters: nextExtracted.length,
    extractedText: nextExtracted,
  };
}

export async function searchEverything(userId, q) {
  const text = String(q ?? "").trim().slice(0, 100);
  if (text.length < 2) return { mine: [], packNotes: [], topics: [] };
  const pattern = like(text);
  const [mine, packRows, syllabus] = await Promise.all([
    listItems(userId, { q: text }),
    db
      .select({ id: t.resources.id, subjectId: t.resources.subjectId, conceptId: t.resources.conceptId, kind: t.resources.kind, title: t.resources.title, url: t.resources.url })
      .from(t.resources)
      .where(or(ilike(t.resources.title, pattern), ilike(t.resources.body, pattern)))
      .limit(50),
    getSyllabus(),
  ]);
  const needle = text.toLowerCase();
  const topics = syllabus.concepts
    .filter((c) => c.name.toLowerCase().includes(needle) || (c.keywords ?? []).some((k) => k.toLowerCase().includes(needle)))
    .slice(0, 20)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      chapterName: c.chapterName,
      subjectName: syllabus.subjects.find((s) => s.id === c.subjectId)?.name,
    }));
  const packNotes = packRows.map((r) => ({
    ...r,
    conceptSlug: r.conceptId ? syllabus.conceptById[r.conceptId]?.slug : null,
    conceptName: r.conceptId ? syllabus.conceptById[r.conceptId]?.name : null,
    subjectName: syllabus.subjects.find((s) => s.id === r.subjectId)?.name,
  }));
  return { mine, packNotes, topics };
}
