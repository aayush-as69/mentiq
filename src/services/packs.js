import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { fetchOnlineCatalog, installBundledPack, installFromCatalog, installPack, packFromBytes, readBundledCatalog, removePack } from "@/packs/install";
import { audienceFit, audienceLabel } from "@/packs/audience";
import { invalidateSyllabus } from "@/services/syllabus";
import { enrol, loadProfile } from "@/services/students";

export { audienceFit, audienceLabel };

/** Everything the Library page shows: installed packs and the ones that came with this copy. */
export async function getLibrary(userId) {
  const [profile, installed] = await Promise.all([
    loadProfile(userId),
    db.select({
      packId: t.installedPacks.packId, version: t.installedPacks.version, name: t.installedPacks.name, subjectId: t.installedPacks.subjectId,
      audience: t.installedPacks.audience, author: t.installedPacks.author, licence: t.installedPacks.licence, source: t.installedPacks.source,
      installedAt: t.installedPacks.installedAt, description: t.subjects.description, curriculum: t.subjects.curriculum,
    }).from(t.installedPacks).innerJoin(t.subjects, eq(t.subjects.id, t.installedPacks.subjectId)).orderBy(asc(t.installedPacks.installedAt)),
  ]);
  const installedIds = new Set(installed.map((p) => p.packId));
  const bundled = readBundledCatalog().packs
    .filter((p) => !installedIds.has(p.id))
    .map((p) => ({ ...p, fit: audienceFit(p.audience, profile), label: audienceLabel(p.audience) }))
    .sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name));
  return {
    profile,
    installed: installed.map((p) => ({ ...p, label: audienceLabel(p.audience), active: p.subjectId === profile?.subjectId })),
    bundled,
  };
}

async function afterInstall(userId, result) {
  invalidateSyllabus();
  const profile = await loadProfile(userId);
  if (profile) {
    await enrol(userId, result.subjectId);
    // The first subject someone adds becomes the open one.
    if (!profile.subjectId) await db.update(t.studentProfiles).set({ subjectId: result.subjectId }).where(eq(t.studentProfiles.userId, userId));
  }
  return result;
}

export async function addBundledPack(userId, packId) {
  return afterInstall(userId, await installBundledPack(packId));
}

export async function addCataloguePack(userId, packId) {
  return afterInstall(userId, await installFromCatalog(packId));
}

export async function addPackFromFile(userId, bytes) {
  return afterInstall(userId, await installPack(packFromBytes(bytes), { source: "file" }));
}

/** Removes a pack and the progress in it. Notes and files the learner added stay in My notes. */
export async function deletePack(userId, packId) {
  const result = await removePack(packId);
  invalidateSyllabus();
  const { refreshLearnerModel } = await import("@/services/learner");
  await refreshLearnerModel(userId);
  return result;
}

/** The pack file as it was installed, for sharing with a classmate or keeping a copy. */
export async function exportPack(packId) {
  const [row] = await db.select({ content: t.installedPacks.content }).from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
  return row?.content ?? null;
}

/** The online catalogue, marked with what is already installed. Only called when the learner asks. */
export async function getOnlineCatalog(userId) {
  const [packs, profile, installed] = await Promise.all([
    fetchOnlineCatalog(),
    loadProfile(userId),
    db.select({ packId: t.installedPacks.packId, version: t.installedPacks.version }).from(t.installedPacks),
  ]);
  const have = Object.fromEntries(installed.map((p) => [p.packId, p.version]));
  return packs.map((p) => ({
    id: p.id, version: p.version, name: p.name, description: p.description, label: audienceLabel(p.audience), author: p.author, licence: p.licence,
    counts: p.counts, bytes: p.bytes, installedVersion: have[p.id] ?? null, fit: audienceFit(p.audience, profile),
  })).sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name));
}

/** The pack notes and links of one subject, grouped by chapter, for the study notes page. */
export async function getPackResources(subjectId) {
  return db.select().from(t.resources).where(eq(t.resources.subjectId, subjectId)).orderBy(asc(t.resources.kind), asc(t.resources.position));
}
