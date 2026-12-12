import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import {
  PackError,
  exportPackAsArchive,
  fetchOnlineCatalog,
  installBundledPack,
  installFromCatalog,
  installPack,
  packFromBytes,
  readBundledCatalog,
  readCachedCatalog,
  removePack,
  rollbackPack,
  updatePack,
} from "@/packs/install";
import { audienceFit, audienceLabel } from "@/packs/audience";
import { requiresSignedPacks } from "@/lib/settings";
import { invalidateSyllabus } from "@/services/syllabus";
import { enrol, loadProfile } from "@/services/students";

export { audienceFit, audienceLabel };

export async function getLibrary(userId) {
  const [profile, installed] = await Promise.all([
    loadProfile(userId),
    db
      .select({
        packId: t.installedPacks.packId,
        version: t.installedPacks.version,
        previousVersion: t.installedPacks.previousVersion,
        name: t.installedPacks.name,
        subjectId: t.installedPacks.subjectId,
        audience: t.installedPacks.audience,
        author: t.installedPacks.author,
        licence: t.installedPacks.licence,
        source: t.installedPacks.source,
        reviewStatus: t.installedPacks.reviewStatus,
        format: t.installedPacks.format,
        checksum: t.installedPacks.checksum,
        installedAt: t.installedPacks.installedAt,
        description: t.subjects.description,
        curriculum: t.subjects.curriculum,
      })
      .from(t.installedPacks)
      .innerJoin(t.subjects, eq(t.subjects.id, t.installedPacks.subjectId))
      .orderBy(asc(t.installedPacks.installedAt)),
  ]);

  const installedMap = Object.fromEntries(installed.map((p) => [p.packId, p]));
  const bundledCatalog = readBundledCatalog().packs;
  const cachedCatalog = readCachedCatalog().packs;

  const bundled = bundledCatalog
    .filter((p) => !installedMap[p.id])
    .map((p) => ({
      ...p,
      reviewStatus: p.reviewStatus ?? "official",
      fit: audienceFit(p.audience, profile),
      label: audienceLabel(p.audience),
    }))
    .sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name));

  const updatesAvailable = bundledCatalog
    .filter((p) => installedMap[p.id] && installedMap[p.id].version !== p.version)
    .map((p) => ({
      ...p,
      installedVersion: installedMap[p.id].version,
      label: audienceLabel(p.audience),
    }));

  const cached = cachedCatalog
    .filter((p) => !installedMap[p.id] && !bundledCatalog.some((b) => b.id === p.id))
    .map((p) => ({
      ...p,
      reviewStatus: p.reviewStatus ?? "community",
      fit: audienceFit(p.audience, profile),
      label: audienceLabel(p.audience),
    }));

  return {
    profile,
    installed: installed.map((p) => ({
      ...p,
      label: audienceLabel(p.audience),
      active: p.subjectId === profile?.subjectId,
      canRollback: Boolean(p.previousVersion),
    })),
    bundled,
    updatesAvailable,
    cached,
  };
}

async function afterInstall(userId, result) {
  invalidateSyllabus();
  const profile = await loadProfile(userId);
  if (profile) {
    await enrol(userId, result.subjectId);
    if (!profile.subjectId) {
      await db.update(t.studentProfiles).set({ subjectId: result.subjectId }).where(eq(t.studentProfiles.userId, userId));
    }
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
  const parsed = await packFromBytes(bytes);
  if (requiresSignedPacks() && parsed.signature?.status !== "verified_trusted") {
    throw new PackError(403, "Strict Signature Policy is active in Settings: imported packs must carry a trusted Ed25519 signature.");
  }
  const res = await afterInstall(userId, await installPack(parsed.pack, { source: "file", format: parsed.format, checksum: parsed.checksum }));
  return { ...res, signature: parsed.signature ?? null };
}

export async function upgradePackFromFile(userId, packId, bytes) {
  const parsed = await packFromBytes(bytes);
  if (requiresSignedPacks() && parsed.signature?.status !== "verified_trusted") {
    throw new PackError(403, "Strict Signature Policy is active in Settings: pack updates must carry a trusted Ed25519 signature.");
  }
  const res = await updatePack(packId, parsed.pack, { source: "file", format: parsed.format, checksum: parsed.checksum });
  invalidateSyllabus();
  return { ...res, signature: parsed.signature ?? null };
}

export async function revertPack(packId) {
  const res = await rollbackPack(packId);
  invalidateSyllabus();
  return res;
}

export async function deletePack(userId, packId, { retainProgress = false } = {}) {
  const result = await removePack(packId, { retainProgress, userId });
  invalidateSyllabus();
  const { refreshLearnerModel } = await import("@/services/learner");
  await refreshLearnerModel(userId);
  return result;
}

export async function exportPack(packId, format = "json") {
  const [row] = await db.select({ content: t.installedPacks.content }).from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
  if (!row?.content) return null;
  if (format === "mentiqpack" || format === "zip") {
    return exportPackAsArchive(row.content);
  }
  return row.content;
}

export async function getOnlineCatalog(userId) {
  const [packs, profile, installed] = await Promise.all([
    fetchOnlineCatalog(),
    loadProfile(userId),
    db.select({ packId: t.installedPacks.packId, version: t.installedPacks.version }).from(t.installedPacks),
  ]);
  const have = Object.fromEntries(installed.map((p) => [p.packId, p.version]));
  return packs
    .map((p) => ({
      id: p.id,
      version: p.version,
      name: p.name,
      description: p.description,
      label: audienceLabel(p.audience),
      author: p.author,
      licence: p.licence,
      reviewStatus: p.reviewStatus ?? "community",
      counts: p.counts,
      bytes: p.bytes,
      signed: Boolean(p.signature),
      installedVersion: have[p.id] ?? null,
      fit: audienceFit(p.audience, profile),
    }))
    .sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name));
}

export async function getPackResources(subjectId) {
  return db.select().from(t.resources).where(eq(t.resources.subjectId, subjectId)).orderBy(asc(t.resources.kind), asc(t.resources.position));
}
