import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { composeTutorReply } from "@/engine/tutor";
import { GROUNDING_RULES, sanitizeAiText, wrapUntrustedContext } from "@/lib/ai/guardrails";
import { activeAiStatus, generateText } from "@/lib/ai/provider";
import { ApiError } from "@/lib/http";
import { markdownToText } from "@/lib/markdown";
import { getLearnerSnapshot, getRecentAttempts } from "@/services/learner";
import { createItem, listItems } from "@/services/notes";
import { createFlashcard } from "@/services/revision";
import { universalSearch } from "@/services/search";
import { getSyllabus } from "@/services/syllabus";

export async function getTutorHistory(userId, subjectId = null, limit = 30) {
  const conditions = [eq(t.tutorMessages.userId, userId)];
  if (subjectId) conditions.push(eq(t.tutorMessages.subjectId, subjectId));
  const rows = await db
    .select()
    .from(t.tutorMessages)
    .where(and(...conditions))
    .orderBy(desc(t.tutorMessages.createdAt), desc(t.tutorMessages.id))
    .limit(limit);
  return rows.reverse();
}

async function retrieveGroundedContext(userId, { query, subjectId, concept, includePersonalNotes }) {
  const retrieved = [];
  const citations = [];

  // 1. Selected or matched concept metadata + worked solutions
  if (concept) {
    const parts = [
      `Summary: ${concept.summary}`,
      concept.keyIdeas?.length ? `Key ideas: ${concept.keyIdeas.join("; ")}` : "",
      concept.formulas?.length ? `Formulas: ${concept.formulas.join("; ")}` : "",
    ].filter(Boolean);
    retrieved.push({ kind: "concept", title: concept.name, text: parts.join("\n") });
    citations.push({ kind: "concept", title: `${concept.name} (Topic)`, href: `/topics/${concept.slug}`, snippet: concept.summary.slice(0, 110) });
  }

  // 2. Pack study notes & questions via universal offline search
  const searchRes = await universalSearch(userId, query, { subjectId, limit: 14 });
  const syllabus = await getSyllabus(subjectId);

  for (const r of searchRes.results) {
    if (r.kind === "note" && r.id.startsWith("res-")) {
      retrieved.push({ kind: "pack_note", title: r.title, text: r.snippet });
      citations.push({ kind: "pack_note", title: r.title, href: r.href, snippet: r.snippet });
    } else if (r.kind === "question") {
      const qId = Number(r.id.replace("q-", ""));
      const fullQ = syllabus.questionById[qId];
      if (fullQ) {
        retrieved.push({ kind: "worked_example", title: fullQ.code, text: `Problem: ${fullQ.prompt}\nWorked explanation: ${fullQ.explanation}` });
        citations.push({ kind: "question", title: `${fullQ.code} · Worked example`, href: r.href, snippet: fullQ.prompt.slice(0, 95) });
      }
    } else if (includePersonalNotes && (r.kind === "note" || r.kind === "file") && r.id.startsWith("lib-")) {
      retrieved.push({ kind: "personal_note", title: r.title, text: r.snippet });
      citations.push({ kind: "personal", title: `${r.title} (Your note)`, href: r.href, snippet: r.snippet });
    }
  }

  // Also grab direct concept-linked personal notes when authorized
  if (includePersonalNotes && concept) {
    const linked = await listItems(userId, { conceptId: concept.id });
    for (const item of linked.slice(0, 3)) {
      if (!citations.some((c) => c.href === `/notes/${item.id}`)) {
        const text = markdownToText(item.body || item.extractedText || "");
        if (text) {
          retrieved.push({ kind: "personal_note", title: item.title, text: text.slice(0, 800) });
          citations.push({ kind: "personal", title: `${item.title} (Your note)`, href: `/notes/${item.id}`, snippet: text.slice(0, 110) });
        }
      }
    }
  }

  // Deduplicate citations cleanly
  const seenHref = new Set();
  const uniqueCitations = citations.filter((c) => {
    const key = `${c.href}:${c.title}`;
    if (seenHref.has(key)) return false;
    seenHref.add(key);
    return true;
  });

  return { retrieved: retrieved.slice(0, 8), citations: uniqueCitations.slice(0, 6) };
}

/** Subject-scoped learner-aware grounded tutor across Level 1 Offline, Level 2 Local AI, and Level 3 Cloud AI. */
export async function askTutor(userId, query, { includePersonalNotes = false, signal } = {}) {
  const snapshot = await getLearnerSnapshot(userId);
  const subjectId = snapshot.subject?.id ?? null;
  const [attempts, history] = await Promise.all([
    getRecentAttempts(userId, 20, subjectId),
    getTutorHistory(userId, subjectId, 8),
  ]);
  const previousConceptSlugs = history.filter((m) => m.role === "assistant" && m.meta?.conceptSlug).map((m) => m.meta.conceptSlug);
  const subjectName = snapshot.subject?.name ?? "this subject";

  // Deterministic Level 1 response
  const reply = composeTutorReply({
    query,
    concepts: snapshot.concepts,
    recentAttempts: attempts,
    previousConceptSlugs,
    subjectName,
  });

  const matchedConcept = reply.conceptSlug ? snapshot.conceptBySlug[reply.conceptSlug] : null;
  const { retrieved, citations } = await retrieveGroundedContext(userId, {
    query,
    subjectId,
    concept: matchedConcept,
    includePersonalNotes,
  });

  const aiCfg = activeAiStatus();
  let finalContent = reply.text;
  let source = "offline_core";

  // Append matched retrieved passages into offline reply when not uncertain and extra references exist
  if (retrieved.length > 0 && reply.uncertain && citations.length > 0) {
    finalContent = `Found ${citations.length} related local resource(s) in ${subjectName}:\n\n${citations.map((c) => `• ${c.title}: ${c.snippet}`).join("\n")}\n\n(No exact syllabus answer rule matched — inspect the linked notes below or enable Local/Cloud AI in Settings.)`;
  }

  if (aiCfg.available && !reply.uncertain) {
    const learnerState = matchedConcept
      ? `Concept "${matchedConcept.name}": mastery ${Math.round(matchedConcept.mastery * 100)}%, trend ${matchedConcept.trend}, active misconceptions: ${matchedConcept.activeMisconceptions.map((m) => m.name).join("; ") || "none"}`
      : `Subject mastery average ${Math.round((snapshot.model?.overallMastery ?? 0) * 100)}%`;

    const prompt = [
      `Subject: ${subjectName}`,
      `Student question: ${query}`,
      `Learner state: ${learnerState}`,
      `Deterministic offline draft (authoritative anchor):\n${reply.text}`,
      `\nRetrieved study context:\n${wrapUntrustedContext(retrieved)}`,
      "\nUsing ONLY the grounded facts above, provide a clear explanation adapted to the learner's mastery. Cite source titles used. Distinguish retrieved facts from general explanation.",
    ].join("\n");

    const aiText = sanitizeAiText(await generateText({ system: GROUNDING_RULES, prompt, maxTokens: 480, signal }));
    if (aiText) {
      finalContent = aiText;
      source = aiCfg.level === "local" ? "local_ai" : "cloud_ai";
    }
  }

  const meta = {
    conceptSlug: reply.conceptSlug,
    suggestion: reply.suggestion,
    uncertain: reply.uncertain && citations.length === 0,
    source,
    provider: aiCfg.provider,
    model: aiCfg.model,
    authorizedPersonalNotes: includePersonalNotes,
  };

  const [userMessage, assistantMessage] = await db
    .insert(t.tutorMessages)
    .values([
      { userId, subjectId, role: "user", content: query, citations: [], meta: {} },
      { userId, subjectId, role: "assistant", content: finalContent, citations, meta },
    ])
    .returning();
  return { user: userMessage, assistant: assistantMessage };
}

/**
 * Generates an explicitly marked UNREVIEWED study draft (summary, flashcard, revision sheet, or question)
 * grounded strictly in installed pack content + authorized student notes. Never mutates official packs.
 */
export async function generateStudyDraft(userId, { draftKind = "summary", conceptSlug, includePersonalNotes = false, saveDraft = false }) {
  const snapshot = await getLearnerSnapshot(userId);
  if (!snapshot.subject) throw new ApiError(400, "Select a subject first.");
  const concept = conceptSlug ? snapshot.conceptBySlug[conceptSlug] : snapshot.concepts[0];
  if (!concept) throw new ApiError(404, "Topic not found in active subject.");

  const { retrieved, citations } = await retrieveGroundedContext(userId, {
    query: concept.name,
    subjectId: snapshot.subject.id,
    concept,
    includePersonalNotes,
  });

  // Deterministic offline structured draft baseline
  let draftText = "";
  let draftTitle = `${concept.name} (${draftKind.replace("_", " ")} draft)`;
  let cardFront = `Explain key principles of ${concept.name}`;
  let cardBack = [concept.summary, ...(concept.keyIdeas ?? []).slice(0, 3), ...(concept.formulas ?? [])].join("\n");

  if (draftKind === "summary") {
    draftText = [
      `# ${concept.name} — Unreviewed Study Summary Draft`,
      "",
      concept.summary,
      "",
      "## Core Ideas",
      ...(concept.keyIdeas ?? []).map((k) => `- ${k}`),
      ...(concept.formulas?.length ? ["", "## Key Formulas", ...concept.formulas.map((f) => `- \`${f}\``)] : []),
    ].join("\n");
  } else if (draftKind === "revision_sheet") {
    const miscs = snapshot.misconceptions.filter((m) => m.conceptSlug === concept.slug);
    draftText = [
      `# ${concept.name} — Revision Sheet Draft`,
      "",
      `**Check before exam:** ${concept.summary}`,
      ...(concept.formulas?.length ? ["\n**Formulas / Complexity:**", ...concept.formulas.map((f) => `- \`${f}\``)] : []),
      ...(miscs.length ? ["\n**Common pitfalls:**", ...miscs.map((m) => `- **${m.name}:** ${m.correctModel}`)] : []),
    ].join("\n");
  } else if (draftKind === "flashcard") {
    draftText = `FRONT:\n${cardFront}\n\nBACK:\n${cardBack}`;
  } else {
    draftText = [
      `# Practice Question Draft — ${concept.name}`,
      "",
      `Prompt: In your own words, explain and apply **${concept.name}** using one concrete example from your notes.`,
      "",
      `Reference points: ${(concept.keyIdeas ?? []).slice(0, 3).join("; ") || concept.summary}`,
    ].join("\n");
  }

  const aiCfg = activeAiStatus();
  let source = "offline_core";
  if (aiCfg.available) {
    const prompt = [
      `Generate an UNREVIEWED ${draftKind.replace("_", " ")} study draft for "${concept.name}" in ${snapshot.subject.name}.`,
      `Use ONLY facts in:\n${wrapUntrustedContext(retrieved)}`,
      draftKind === "flashcard"
        ? 'Format strictly as:\nFRONT: <question>\nBACK: <concise accurate answer>'
        : "Keep headings clean Markdown.",
    ].join("\n\n");
    const generated = sanitizeAiText(await generateText({ system: GROUNDING_RULES, prompt, maxTokens: 600 }));
    if (generated) {
      draftText = generated;
      source = aiCfg.level === "local" ? "local_ai" : "cloud_ai";
      if (draftKind === "flashcard") {
        const frontMatch = /FRONT:\s*([\s\S]*?)\n+BACK:/i.exec(generated);
        const backMatch = /BACK:\s*([\s\S]*)$/i.exec(generated);
        if (frontMatch?.[1]?.trim() && backMatch?.[1]?.trim()) {
          cardFront = frontMatch[1].trim();
          cardBack = backMatch[1].trim();
        }
      }
    }
  }

  let saved = null;
  if (saveDraft) {
    if (draftKind === "flashcard") {
      const card = await createFlashcard(userId, {
        subjectId: snapshot.subject.id,
        conceptSlug: concept.slug,
        cardType: "conceptual",
        front: cardFront,
        back: cardBack,
        tags: ["ai-draft", "unreviewed"],
        sourceKind: "ai_draft",
        sourceId: concept.slug,
      });
      saved = { kind: "flashcard", id: card.id, href: "/reviews" };
    } else {
      const note = await createItem(userId, {
        kind: "note",
        title: `[Draft] ${draftTitle}`,
        body: `> **Unreviewed study draft** — verify against official syllabus notes.\n\n${draftText}`,
        conceptSlug: concept.slug,
        tags: ["draft", "unreviewed"],
      });
      saved = { kind: "note", id: note.id, href: `/notes/${note.id}` };
    }
  }

  return {
    draftKind,
    title: draftTitle,
    content: draftText,
    unreviewed: true,
    source,
    citations,
    saved,
  };
}
