import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getAuthorSigningKey, writeSecrets } from "@/lib/settings";
import { buildMentiqArchive } from "@/packs/archive";
import { installPack, readBundledPack } from "@/packs/install";
import { applyCurriculumOverlay } from "@/packs/overlays";
import { generateSigningKeyPair } from "@/packs/signing";
import { validatePackReport } from "@/packs/schema";

const slugify = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "pack";

function starterPackTemplate({ packId, title, subjectName, level = "university", author = "Student Author", licence = "CC-BY-4.0" }) {
  const cleanId = slugify(packId || title);
  const unitSlug = `${cleanId}-unit-1`;
  const conceptSlug = `${cleanId}-intro`;
  return {
    format: 2,
    id: cleanId,
    version: "0.1.0",
    schemaVersion: "2.0.0",
    minAppVersion: "2.0.0",
    reviewStatus: "personal",
    name: title,
    description: `Personal study pack for ${subjectName}.`,
    audience: {
      level,
      university: level === "university" ? "Custom University" : "",
      board: level === "school" ? "Custom Board" : "",
      programme: level === "university" ? "B.Tech" : "",
      branch: "",
      semester: "",
    },
    author,
    licence,
    provenance: {
      sourceType: "original",
      notes: "Created in mentiq Pack Studio.",
    },
    subject: {
      slug: cleanId,
      name: subjectName,
      curriculum: level === "university" ? "Custom University Syllabus" : "Custom Curriculum",
      description: `Organised units, concepts, notes, and practice bank for ${subjectName}.`,
    },
    chapters: [
      {
        slug: unitSlug,
        name: "Unit 1: Core Foundations",
        description: "Foundational concepts and vocabulary.",
        estimatedMinutes: 60,
        learningObjectives: [`Understand the core terminology of ${subjectName}.`],
      },
    ],
    concepts: [
      {
        slug: conceptSlug,
        chapter: unitSlug,
        topic: "Foundations",
        name: `${subjectName} Fundamentals`,
        d: 1,
        summary: `Core principles and definitions introducing ${subjectName}.`,
        ideas: ["Define key entities and relationships.", "Verify baseline intuition with a simple worked case."],
        formulas: [],
        intuition: "Connect new definitions directly to concrete examples.",
        prereq: [],
        related: [],
        subs: ["terminology"],
        kw: [cleanId, "fundamentals"],
        estimatedMinutes: 30,
        learningObjectives: [`Explain core definitions in ${subjectName}.`],
      },
    ],
    notes: [
      {
        concept: conceptSlug,
        title: `Introduction to ${subjectName}`,
        markdown: `## Overview\n\nWrite your structured Markdown and KaTeX notes here.\n\n- Use \`$E = mc^2$\` for inline math.`,
      },
    ],
    links: [],
    flashcards: [
      {
        concept: conceptSlug,
        cardType: "definition",
        front: `What is the central focus of ${subjectName} Fundamentals?`,
        back: `Core terminology and foundational reasoning in ${subjectName}.`,
      },
    ],
    questions: [
      {
        code: `${cleanId.toUpperCase().replace(/[^A-Z0-9]/g, "")}-Q1`,
        concept: conceptSlug,
        sub: "terminology",
        d: 1,
        type: "true_false",
        prompt: `True or False: Mastering fundamental definitions builds reliable prerequisites for advanced topics in ${subjectName}.`,
        answer: "true",
        explanation: "Foundational definitions support prerequisite transfer across subsequent units.",
        hints: ["Consider how concept dependencies stack across units."],
        mis: [],
        dm: {},
        wp: [],
        obj: "Verify baseline engagement with foundational concepts.",
        secs: 30,
        marks: 1,
        negativeMarks: 0,
        reason: false,
        diag: true,
      },
    ],
    misconceptions: [],
    exam: {
      title: `${subjectName} Checkup Paper`,
      durationMinutes: 20,
      questionCount: 1,
      distribution: { "1": 1, "2": 0, "3": 0, "4": 0 },
      negativeMarking: 0,
      partialMarking: true,
    },
  };
}

/** Forks a pack cleanly with unique prefixed identifiers so installing never clashes with the original. */
export function clonePackWithUniqueIds(sourcePack, newPackId, newTitle) {
  const cleanId = slugify(newPackId || `${sourcePack.id}-copy`);
  const prefix = `${cleanId.slice(0, 14)}-`;
  const codePrefix = `${cleanId.replace(/[^a-z0-9]/g, "").toUpperCase().slice(0, 8)}-`;

  const chMap = Object.fromEntries((sourcePack.chapters ?? []).map((c) => [c.slug, `${prefix}${c.slug}`.slice(0, 60)]));
  const cMap = Object.fromEntries((sourcePack.concepts ?? []).map((c) => [c.slug, `${prefix}${c.slug}`.slice(0, 60)]));
  const qMap = Object.fromEntries((sourcePack.questions ?? []).map((q, idx) => [q.code, `${codePrefix}Q${idx + 1}`.slice(0, 48)]));
  const misMap = Object.fromEntries((sourcePack.misconceptions ?? []).map((m, idx) => [m.code, `${codePrefix}M${idx + 1}`.slice(0, 40)]));

  return {
    ...structuredClone(sourcePack),
    format: 2,
    id: cleanId,
    version: "0.1.0",
    schemaVersion: "2.0.0",
    reviewStatus: "personal",
    name: newTitle || `${sourcePack.name} (Personal Copy)`,
    provenance: {
      sourceType: "adapted",
      basedOnPackId: sourcePack.id,
      basedOnVersion: sourcePack.version,
      originalAuthor: sourcePack.author,
      originalLicence: sourcePack.licence,
      notes: `Forked in Pack Studio from ${sourcePack.id} v${sourcePack.version} (${sourcePack.licence}).`,
    },
    subject: {
      ...sourcePack.subject,
      slug: cleanId,
      name: newTitle || `${sourcePack.subject.name} (Copy)`,
    },
    chapters: (sourcePack.chapters ?? []).map((ch) => ({ ...ch, slug: chMap[ch.slug] })),
    concepts: (sourcePack.concepts ?? []).map((c) => ({
      ...c,
      slug: cMap[c.slug],
      chapter: chMap[c.chapter] || c.chapter,
      prereq: (c.prereq ?? []).map((p) => cMap[p] || p),
      related: (c.related ?? []).map((r) => cMap[r] || r),
    })),
    notes: (sourcePack.notes ?? []).map((n) => ({
      ...n,
      concept: n.concept ? cMap[n.concept] || n.concept : undefined,
    })),
    links: (sourcePack.links ?? []).map((l) => ({
      ...l,
      concept: l.concept ? cMap[l.concept] || l.concept : undefined,
    })),
    flashcards: (sourcePack.flashcards ?? []).map((f) => ({
      ...f,
      concept: f.concept ? cMap[f.concept] || f.concept : undefined,
    })),
    questions: (sourcePack.questions ?? []).map((q) => ({
      ...q,
      code: qMap[q.code],
      concept: cMap[q.concept] || q.concept,
      mis: (q.mis ?? []).map((m) => misMap[m] || m),
      dm: q.dm ? Object.fromEntries(Object.entries(q.dm).map(([optId, mCode]) => [optId, misMap[mCode] || mCode])) : {},
      wp: Array.isArray(q.wp) ? q.wp.map((w) => ({ ...w, ...(w.m ? { m: misMap[w.m] || w.m } : {}) })) : [],
    })),
    misconceptions: (sourcePack.misconceptions ?? []).map((m) => ({
      ...m,
      code: misMap[m.code],
      concept: cMap[m.concept] || m.concept,
      related: (m.related ?? []).map((qCode) => qMap[qCode] || qCode),
    })),
  };
}

export async function listStudioPacks(userId) {
  return db
    .select()
    .from(t.studioPacks)
    .where(eq(t.studioPacks.userId, userId))
    .orderBy(desc(t.studioPacks.updatedAt));
}

export async function getStudioPack(userId, id) {
  const [row] = await db
    .select()
    .from(t.studioPacks)
    .where(and(eq(t.studioPacks.id, id), eq(t.studioPacks.userId, userId)))
    .limit(1);
  if (!row) throw new ApiError(404, "Studio project not found.");
  return row;
}

export async function createStudioPack(userId, { mode = "blank", packId, title, subjectName, level, author, sourcePackId }) {
  let content;
  let source = null;

  if (mode === "fork" && sourcePackId) {
    const [installed] = await db
      .select()
      .from(t.installedPacks)
      .where(eq(t.installedPacks.packId, sourcePackId))
      .limit(1);
    const basePack = installed?.content ?? readBundledPack(sourcePackId).pack;
    content = clonePackWithUniqueIds(basePack, packId || `${sourcePackId}-personal-${Date.now().toString().slice(-4)}`, title);
    source = sourcePackId;
  } else {
    content = starterPackTemplate({
      packId: packId || `${slugify(subjectName || title)}-${Date.now().toString().slice(-4)}`,
      title: title || subjectName || "New Study Pack",
      subjectName: subjectName || title || "Custom Subject",
      level,
      author,
    });
  }

  const report = validatePackReport(content);
  const [created] = await db
    .insert(t.studioPacks)
    .values({
      userId,
      packId: content.id,
      version: content.version,
      title: content.name,
      sourcePackId: source,
      content,
      validationReport: report,
      history: [{ version: content.version, savedAt: new Date().toISOString(), summary: source ? `Forked from ${source}` : "Created starter pack" }],
    })
    .returning();
  return created;
}

export async function saveStudioPack(userId, id, packData, note = "Saved changes") {
  const current = await getStudioPack(userId, id);
  const nextPack = { ...packData, format: packData.format || 2, reviewStatus: packData.reviewStatus || "personal" };
  const report = validatePackReport(nextPack);
  const nextHistory = [
    ...(Array.isArray(current.history) ? current.history : []).slice(-19),
    { version: nextPack.version || current.version, savedAt: new Date().toISOString(), summary: note },
  ];
  const [updated] = await db
    .update(t.studioPacks)
    .set({
      packId: nextPack.id || current.packId,
      version: nextPack.version || current.version,
      title: nextPack.name || current.title,
      content: nextPack,
      validationReport: report,
      history: nextHistory,
      updatedAt: new Date(),
    })
    .where(and(eq(t.studioPacks.id, id), eq(t.studioPacks.userId, userId)))
    .returning();
  return updated;
}

export async function bumpStudioPackVersion(userId, id, part = "patch") {
  const current = await getStudioPack(userId, id);
  const [maj = 0, min = 1, pat = 0] = String(current.version || "0.1.0")
    .split(".")
    .map((x) => parseInt(x, 10) || 0);
  const nextVersion = part === "minor" ? `${maj}.${min + 1}.0` : part === "major" ? `${maj + 1}.0.0` : `${maj}.${min}.${pat + 1}`;
  const updatedContent = { ...current.content, version: nextVersion };
  return saveStudioPack(userId, id, updatedContent, `Bumped version to v${nextVersion}`);
}

export async function applyOverlayToStudioPack(userId, id, overlay) {
  const current = await getStudioPack(userId, id);
  const nextContent = applyCurriculumOverlay(current.content, overlay);
  return saveStudioPack(userId, id, nextContent, `Applied overlay: ${overlay.name || overlay.id}`);
}

export async function installStudioPack(userId, id) {
  const current = await getStudioPack(userId, id);
  const report = validatePackReport(current.content);
  if (!report.valid) {
    throw new ApiError(422, `Cannot install pack with validation errors: ${report.errors.slice(0, 3).map((e) => e.message || e).join("; ")}`);
  }
  const personalContent = { ...current.content, reviewStatus: "personal" };
  return installPack(personalContent, { source: "studio", format: personalContent.format || 2, allowUpdate: true });
}

export function getPublicAuthorSigningInfo() {
  const existing = getAuthorSigningKey();
  if (!existing) return { configured: false, keyId: null, publicKey: null };
  return { configured: true, keyId: existing.keyId, publicKey: existing.publicKey };
}

export function generateAuthorSigningIdentity() {
  const kp = generateSigningKeyPair();
  writeSecrets({ authorSigningKey: kp });
  return { configured: true, keyId: kp.keyId, publicKey: kp.publicKey };
}

export async function exportStudioPack(userId, id, format = "mentiqpack", { signed = false } = {}) {
  const current = await getStudioPack(userId, id);
  const report = validatePackReport(current.content);
  if (!report.valid) {
    throw new ApiError(422, `Resolve pack validation errors before exporting: ${report.errors[0]?.message || report.errors[0]}`);
  }
  if (format === "json") {
    return {
      bytes: Buffer.from(JSON.stringify(current.content, null, 2), "utf8"),
      fileName: `${current.packId}-v${current.version}.json`,
      mime: "application/json",
    };
  }
  let signingKey = null;
  if (signed) {
    signingKey = getAuthorSigningKey();
    if (!signingKey?.privateKey) {
      throw new ApiError(400, "Generate an Ed25519 author signing keypair in Pack Studio before exporting a signed archive.");
    }
  }
  const zipBytes = await buildMentiqArchive(current.content, { signingKey });
  return {
    bytes: zipBytes,
    fileName: `${current.packId}-v${current.version}${signed ? "-signed" : ""}.mentiqpack`,
    mime: "application/zip",
  };
}

export async function deleteStudioPack(userId, id) {
  const [deleted] = await db
    .delete(t.studioPacks)
    .where(and(eq(t.studioPacks.id, id), eq(t.studioPacks.userId, userId)))
    .returning({ id: t.studioPacks.id });
  if (!deleted) throw new ApiError(404, "Studio project not found.");
  return deleted;
}
