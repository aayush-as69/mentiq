// My notes: the learner's own notes, files and links, organised by subject, topic and tags.
// Files are stored in the data folder under a random name; the database keeps the original name.
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, dataDir } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getSyllabus } from "@/services/syllabus";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const filesDir = path.join(dataDir, "files");
// Shown in the browser; anything else (HTML, SVG, scripts, archives) is always downloaded instead.
const VIEWABLE = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp", "text/plain"]);

const like = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function cleanTags(tags) {
  const list = Array.isArray(tags) ? tags : String(tags ?? "").split(",");
  return [...new Set(list.map((x) => String(x).trim().toLowerCase().replace(/\s+/g, "-").slice(0, 30)).filter(Boolean))].slice(0, 12);
}

/** Checks the subject and topic an item is filed under; the topic decides the subject. */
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
  return { ...rest, conceptSlug: concept?.slug ?? null, conceptName: concept?.name ?? null, subjectName: subject?.name ?? null, viewable: VIEWABLE.has(item.mime) };
}

/** The learner's items, newest first, with optional search text and filters. */
export async function listItems(userId, { q, subjectId, conceptId, kind, tag } = {}) {
  const where = [eq(t.libraryItems.userId, userId)];
  if (q) {
    const pattern = like(q.trim());
    where.push(or(ilike(t.libraryItems.title, pattern), ilike(t.libraryItems.body, pattern), ilike(t.libraryItems.fileName, pattern), ilike(t.libraryItems.url, pattern),
      sql`${t.libraryItems.tags}::text ilike ${pattern}`));
  }
  if (subjectId) where.push(eq(t.libraryItems.subjectId, subjectId));
  if (conceptId) where.push(eq(t.libraryItems.conceptId, conceptId));
  if (kind) where.push(eq(t.libraryItems.kind, kind));
  if (tag) where.push(sql`${t.libraryItems.tags} @> ${JSON.stringify([tag])}::jsonb`);
  const [rows, syllabus] = await Promise.all([
    db.select().from(t.libraryItems).where(and(...where)).orderBy(desc(t.libraryItems.updatedAt), desc(t.libraryItems.id)).limit(300),
    getSyllabus(),
  ]);
  return rows.map((r) => decorate(r, syllabus));
}

export async function getItem(userId, id) {
  const [row] = await db.select().from(t.libraryItems).where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId))).limit(1);
  if (!row) throw new ApiError(404, "That item isn't in your notes.");
  return decorate(row, await getSyllabus());
}

/** Every tag the learner has used, most used first. */
export async function listTags(userId) {
  const rows = await db.select({ tags: t.libraryItems.tags }).from(t.libraryItems).where(eq(t.libraryItems.userId, userId));
  const counts = {};
  for (const r of rows) for (const tag of r.tags ?? []) counts[tag] = (counts[tag] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, n]) => ({ tag, n }));
}

export async function createItem(userId, input) {
  const where = await placement(input);
  const base = { userId, kind: input.kind, title: input.title, tags: cleanTags(input.tags), ...where };
  const values = input.kind === "link" ? { ...base, url: input.url, body: input.body ?? null } : { ...base, body: input.body ?? "" };
  const [row] = await db.insert(t.libraryItems).values(values).returning({ id: t.libraryItems.id });
  return row;
}

/** Saves an uploaded file into the data folder and records it. */
export async function createFileItem(userId, file, input) {
  if (!file || typeof file.arrayBuffer !== "function" || !file.size) throw new ApiError(400, "Choose a file to add.");
  if (file.size > MAX_FILE_BYTES) throw new ApiError(413, `Files can be at most ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
  const where = await placement(input);
  const fileName = path.basename(String(file.name || "file")).replace(/[\u0000-\u001f"\\/]/g, "_").slice(0, 200) || "file";
  const mime = String(file.type || "application/octet-stream").slice(0, 120);
  const storedName = `${randomBytes(16).toString("hex")}.bin`;
  await mkdir(filesDir, { recursive: true });
  await writeFile(path.join(filesDir, storedName), Buffer.from(await file.arrayBuffer()));
  try {
    const [row] = await db.insert(t.libraryItems).values({
      userId, kind: "file", title: input.title || fileName, body: input.body ?? null, fileName, storedName, mime, size: file.size, tags: cleanTags(input.tags), ...where,
    }).returning({ id: t.libraryItems.id });
    return row;
  } catch (error) {
    await rm(path.join(filesDir, storedName), { force: true });
    throw error;
  }
}

export async function updateItem(userId, id, input) {
  const current = await getItem(userId, id);
  const values = { updatedAt: new Date() };
  if (input.title !== undefined) values.title = input.title;
  if (input.body !== undefined) values.body = input.body;
  if (input.url !== undefined && current.kind === "link") values.url = input.url;
  if (input.tags !== undefined) values.tags = cleanTags(input.tags);
  if (input.conceptSlug !== undefined || input.subjectId !== undefined) Object.assign(values, await placement(input));
  await db.update(t.libraryItems).set(values).where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId)));
  return { id };
}

export async function deleteItem(userId, id) {
  const [row] = await db.delete(t.libraryItems).where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId))).returning({ storedName: t.libraryItems.storedName });
  if (!row) throw new ApiError(404, "That item isn't in your notes.");
  if (row.storedName) await rm(path.join(filesDir, path.basename(row.storedName)), { force: true });
  return { id };
}

/** Reads a stored file back, for viewing or downloading. */
export async function readItemFile(userId, id) {
  const [row] = await db.select().from(t.libraryItems).where(and(eq(t.libraryItems.id, id), eq(t.libraryItems.userId, userId), eq(t.libraryItems.kind, "file"))).limit(1);
  if (!row?.storedName) throw new ApiError(404, "That file isn't in your notes.");
  try {
    const bytes = await readFile(path.join(filesDir, path.basename(row.storedName)));
    return { bytes, fileName: row.fileName, mime: row.mime, viewable: VIEWABLE.has(row.mime) };
  } catch {
    throw new ApiError(404, "The file is missing from the data folder.");
  }
}

/** One search across your own notes, the notes that came with your packs, and topic names. */
export async function searchEverything(userId, q) {
  const text = String(q ?? "").trim().slice(0, 100);
  if (text.length < 2) return { mine: [], packNotes: [], topics: [] };
  const pattern = like(text);
  const [mine, packRows, syllabus] = await Promise.all([
    listItems(userId, { q: text }),
    db.select({ id: t.resources.id, subjectId: t.resources.subjectId, conceptId: t.resources.conceptId, kind: t.resources.kind, title: t.resources.title, url: t.resources.url })
      .from(t.resources).where(or(ilike(t.resources.title, pattern), ilike(t.resources.body, pattern))).limit(50),
    getSyllabus(),
  ]);
  const needle = text.toLowerCase();
  const topics = syllabus.concepts.filter((c) => c.name.toLowerCase().includes(needle) || (c.keywords ?? []).some((k) => k.toLowerCase().includes(needle))).slice(0, 20)
    .map((c) => ({ slug: c.slug, name: c.name, chapterName: c.chapterName, subjectName: syllabus.subjects.find((s) => s.id === c.subjectId)?.name }));
  const packNotes = packRows.map((r) => ({ ...r, conceptSlug: r.conceptId ? syllabus.conceptById[r.conceptId]?.slug : null, conceptName: r.conceptId ? syllabus.conceptById[r.conceptId]?.name : null, subjectName: syllabus.subjects.find((s) => s.id === r.subjectId)?.name }));
  return { mine, packNotes, topics };
}
