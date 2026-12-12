import { and, asc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { previewRatings, retrievability, scheduleCard } from "@/engine/fsrs";
import { DAY_MS } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { readSettings } from "@/lib/settings";
import { getSyllabus } from "@/services/syllabus";

/** Ensures installed pack formula/key-idea starter cards are available cleanly without duplicates. */
export async function syncSubjectCards(userId, subjectId) {
  if (!subjectId) return;
  const existing = await db
    .select({ sourceId: t.flashcards.sourceId })
    .from(t.flashcards)
    .where(and(eq(t.flashcards.userId, userId), eq(t.flashcards.subjectId, subjectId)));
  if (existing.length > 0) return;

  const syllabus = await getSyllabus(subjectId);
  const formulaCards = [];
  for (const c of syllabus.concepts) {
    for (let i = 0; i < (c.formulas ?? []).length; i += 1) {
      const f = c.formulas[i];
      formulaCards.push({
        userId,
        subjectId,
        conceptId: c.id,
        sourceKind: "pack",
        sourceId: `formula:${c.slug}:${i}`,
        cardType: "formula",
        front: `Formula / complexity for ${c.name}`,
        back: `${f}\n\n${c.summary}`,
        hint: c.chapterName,
        tags: ["formula"],
      });
    }
  }
  if (formulaCards.length) {
    await db.insert(t.flashcards).values(formulaCards.slice(0, 60));
  }
}

export async function getRevisionWorkspace(userId, subjectId, { filter = "due", now = new Date() } = {}) {
  if (!subjectId) {
    return {
      dueCards: [],
      newCards: [],
      allCards: [],
      forecast: [],
      todayReviewedCount: 0,
      todayNewCount: 0,
      limits: { dailyNewLimit: 15, dailyReviewLimit: 80 },
    };
  }
  await syncSubjectCards(userId, subjectId);

  const settings = readSettings();
  const dailyNewLimit = Math.max(1, Math.min(200, Number(settings.revision?.dailyNewLimit ?? 15)));
  const dailyReviewLimit = Math.max(1, Math.min(500, Number(settings.revision?.dailyReviewLimit ?? 80)));

  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);

  const [cards, todayReviews, syllabus] = await Promise.all([
    db
      .select()
      .from(t.flashcards)
      .where(and(eq(t.flashcards.userId, userId), eq(t.flashcards.subjectId, subjectId)))
      .orderBy(asc(t.flashcards.dueAt), asc(t.flashcards.id)),
    db
      .select({ cardId: t.flashcardReviews.cardId, rating: t.flashcardReviews.rating, intervalDays: t.flashcardReviews.intervalDays })
      .from(t.flashcardReviews)
      .innerJoin(t.flashcards, eq(t.flashcards.id, t.flashcardReviews.cardId))
      .where(and(eq(t.flashcardReviews.userId, userId), eq(t.flashcards.subjectId, subjectId), gte(t.flashcardReviews.reviewedAt, dayStart))),
    getSyllabus(subjectId),
  ]);

  const enriched = cards.map((c) => {
    const concept = c.conceptId ? syllabus.conceptById[c.conceptId] : null;
    const elapsedDays = c.lastReviewedAt ? Math.max(0, (now.getTime() - new Date(c.lastReviewedAt).getTime()) / DAY_MS) : 0;
    const estRetention = c.fsrsState === "new" ? null : retrievability(elapsedDays, c.stability);
    return {
      ...c,
      conceptSlug: concept?.slug ?? null,
      conceptName: concept?.name ?? null,
      estimatedRetention: estRetention,
      previews: previewRatings(c, now),
      isDue: c.fsrsState !== "new" && new Date(c.dueAt) <= now,
    };
  });

  const todayReviewedCount = todayReviews.length;
  const remainingReviews = Math.max(0, dailyReviewLimit - todayReviewedCount);
  const dueReviewCards = enriched.filter((c) => c.fsrsState !== "new" && new Date(c.dueAt) <= now).slice(0, remainingReviews);
  const newCardsPool = enriched.filter((c) => c.fsrsState === "new").slice(0, dailyNewLimit);
  const dueQueue = [...dueReviewCards, ...newCardsPool];

  // 7-day forecast
  const forecast = Array.from({ length: 7 }, (_, offset) => {
    const start = new Date(dayStart.getTime() + offset * DAY_MS);
    const end = new Date(start.getTime() + DAY_MS);
    const count = enriched.filter((c) => {
      const d = new Date(c.dueAt);
      if (offset === 0) return c.fsrsState === "new" || d < end;
      return c.fsrsState !== "new" && d >= start && d < end;
    }).length;
    return { day: start.toISOString().slice(0, 10), offset, count };
  });

  const visibleCards =
    filter === "due"
      ? dueQueue
      : filter === "new"
        ? enriched.filter((c) => c.fsrsState === "new")
        : enriched;

  return {
    dueQueue,
    dueCards: dueReviewCards,
    newCards: newCardsPool,
    allCards: visibleCards,
    totalCount: enriched.length,
    forecast,
    todayReviewedCount,
    limits: { dailyNewLimit, dailyReviewLimit },
  };
}

export async function reviewFlashcard(userId, cardId, rating, now = new Date()) {
  const [card] = await db
    .select()
    .from(t.flashcards)
    .where(and(eq(t.flashcards.id, cardId), eq(t.flashcards.userId, userId)))
    .limit(1);
  if (!card) throw new ApiError(404, "Flashcard not found.");

  const next = scheduleCard(card, rating, now);
  await db.transaction(async (tx) => {
    await tx.update(t.flashcards).set(next).where(eq(t.flashcards.id, cardId));
    await tx.insert(t.flashcardReviews).values({
      cardId,
      userId,
      rating: Math.max(1, Math.min(4, Number(rating) || 3)),
      stabilityBefore: card.stability,
      stabilityAfter: next.stability,
      intervalDays: next.scheduledDays,
      reviewedAt: now,
    });
  });

  return { cardId, ...next };
}

export async function postponeFlashcard(userId, cardId, days = 1) {
  const [card] = await db
    .select()
    .from(t.flashcards)
    .where(and(eq(t.flashcards.id, cardId), eq(t.flashcards.userId, userId)))
    .limit(1);
  if (!card) throw new ApiError(404, "Flashcard not found.");
  const d = Math.max(1, Math.min(30, Math.round(Number(days) || 1)));
  const dueAt = new Date(Math.max(Date.now(), new Date(card.dueAt).getTime()) + d * DAY_MS);
  await db.update(t.flashcards).set({ dueAt }).where(eq(t.flashcards.id, cardId));
  return { cardId, dueAt };
}

export async function createFlashcard(userId, { subjectId, conceptSlug, cardType = "basic", front, back, hint, tags = [], sourceKind = "manual", sourceId = null }) {
  if (!subjectId) throw new ApiError(400, "Select a subject first.");
  if (!String(front ?? "").trim() || !String(back ?? "").trim()) {
    throw new ApiError(400, "Both front and back of the flashcard are required.");
  }
  const syllabus = await getSyllabus(subjectId);
  const concept = conceptSlug ? syllabus.conceptBySlug[conceptSlug] : null;
  const cleanTags = Array.isArray(tags) ? tags.map((x) => String(x).trim()).filter(Boolean).slice(0, 8) : [];

  const [created] = await db
    .insert(t.flashcards)
    .values({
      userId,
      subjectId,
      conceptId: concept?.id ?? null,
      sourceKind,
      sourceId: sourceId ? String(sourceId) : null,
      cardType,
      front: String(front).trim().slice(0, 2000),
      back: String(back).trim().slice(0, 4000),
      hint: hint ? String(hint).trim().slice(0, 500) : null,
      tags: cleanTags,
    })
    .returning();
  return created;
}

export async function updateFlashcard(userId, cardId, { front, back, hint, cardType, tags }) {
  const [card] = await db
    .select()
    .from(t.flashcards)
    .where(and(eq(t.flashcards.id, cardId), eq(t.flashcards.userId, userId)))
    .limit(1);
  if (!card) throw new ApiError(404, "Flashcard not found.");
  const updates = {};
  if (front !== undefined) updates.front = String(front).trim().slice(0, 2000);
  if (back !== undefined) updates.back = String(back).trim().slice(0, 4000);
  if (hint !== undefined) updates.hint = hint ? String(hint).trim().slice(0, 500) : null;
  if (cardType !== undefined) updates.cardType = String(cardType).slice(0, 24);
  if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags.map((x) => String(x).trim()).filter(Boolean).slice(0, 8) : [];
  await db.update(t.flashcards).set(updates).where(eq(t.flashcards.id, cardId));
  return { id: cardId, ...updates };
}

export async function deleteFlashcard(userId, cardId) {
  const [deleted] = await db
    .delete(t.flashcards)
    .where(and(eq(t.flashcards.id, cardId), eq(t.flashcards.userId, userId)))
    .returning({ id: t.flashcards.id });
  if (!deleted) throw new ApiError(404, "Flashcard not found.");
  return deleted;
}

export async function exportAnkiTsv(userId, subjectId) {
  const conds = [eq(t.flashcards.userId, userId)];
  if (subjectId) conds.push(eq(t.flashcards.subjectId, subjectId));
  const cards = await db.select().from(t.flashcards).where(and(...conds)).orderBy(asc(t.flashcards.id));
  const cleanCell = (s) => String(s ?? "").replace(/\t/g, "  ").replace(/\r?\n/g, "<br>");
  const lines = ["#separator:tab", "#html:true", "#tags column:3"];
  for (const c of cards) {
    const tags = [...(Array.isArray(c.tags) ? c.tags : []), c.cardType].filter(Boolean).join(" ");
    lines.push(`${cleanCell(c.front)}\t${cleanCell(c.back)}\t${cleanCell(tags)}`);
  }
  return lines.join("\n");
}
