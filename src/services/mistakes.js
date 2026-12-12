import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { ApiError } from "@/lib/http";
import { MISTAKE_CATEGORIES } from "@/lib/format";
import { getSyllabus } from "@/services/syllabus";

export async function listMistakes(userId, { subjectId, status = "all", category = "all", conceptSlug = "", bookmarked = false } = {}) {
  const conds = [eq(t.mistakeEntries.userId, userId)];
  if (subjectId) conds.push(eq(t.mistakeEntries.subjectId, subjectId));
  if (status && status !== "all") conds.push(eq(t.mistakeEntries.status, status));
  if (category && category !== "all") conds.push(eq(t.mistakeEntries.errorCategory, category));
  if (bookmarked) conds.push(eq(t.mistakeEntries.isBookmarked, true));

  const [rows, syllabus] = await Promise.all([
    db
      .select()
      .from(t.mistakeEntries)
      .where(and(...conds))
      .orderBy(desc(t.mistakeEntries.isBookmarked), desc(t.mistakeEntries.createdAt))
      .limit(200),
    getSyllabus(subjectId || null),
  ]);

  return rows
    .map((row) => {
      const question = syllabus.questionById[row.questionId];
      const concept = syllabus.conceptById[row.conceptId];
      const misconception = row.misconceptionId ? syllabus.misconceptionById[row.misconceptionId] : null;
      return {
        ...row,
        questionCode: question?.code ?? `Q${row.questionId}`,
        prompt: question?.prompt ?? "Question no longer installed",
        difficulty: question?.difficulty ?? 1,
        explanation: question?.explanation ?? "",
        conceptSlug: concept?.slug ?? null,
        conceptName: concept?.name ?? "Unknown concept",
        chapterName: concept?.chapterName ?? "",
        misconceptionName: misconception?.name ?? null,
        misconceptionCorrectModel: misconception?.correctModel ?? null,
        categoryLabel: MISTAKE_CATEGORIES[row.errorCategory] ?? "Needs review",
      };
    })
    .filter((entry) => !conceptSlug || entry.conceptSlug === conceptSlug);
}

export async function getMistakeCounts(userId, subjectId) {
  const conds = [eq(t.mistakeEntries.userId, userId)];
  if (subjectId) conds.push(eq(t.mistakeEntries.subjectId, subjectId));
  const rows = await db
    .select({ status: t.mistakeEntries.status, isBookmarked: t.mistakeEntries.isBookmarked })
    .from(t.mistakeEntries)
    .where(and(...conds));
  return {
    total: rows.length,
    open: rows.filter((r) => r.status !== "resolved").length,
    resolved: rows.filter((r) => r.status === "resolved").length,
    bookmarked: rows.filter((r) => r.isBookmarked).length,
  };
}

export async function updateMistake(userId, id, { personalNote, errorCategory, isBookmarked, markReassessing }) {
  const [existing] = await db
    .select()
    .from(t.mistakeEntries)
    .where(and(eq(t.mistakeEntries.id, id), eq(t.mistakeEntries.userId, userId)))
    .limit(1);
  if (!existing) throw new ApiError(404, "Mistake entry not found.");

  const updates = {};
  if (personalNote !== undefined) updates.personalNote = personalNote ? String(personalNote).slice(0, 4000) : null;
  if (errorCategory && MISTAKE_CATEGORIES[errorCategory]) updates.errorCategory = errorCategory;
  if (isBookmarked !== undefined) updates.isBookmarked = Boolean(isBookmarked);
  // Note: status cannot jump to 'resolved' without verified reassessment in Practice.
  if (markReassessing && existing.status === "open") updates.status = "reassessing";

  if (Object.keys(updates).length) {
    await db.update(t.mistakeEntries).set(updates).where(and(eq(t.mistakeEntries.id, id), eq(t.mistakeEntries.userId, userId)));
  }
  return { id, ...updates };
}

export async function sendMistakeToFlashcard(userId, mistakeId) {
  const [row] = await db
    .select()
    .from(t.mistakeEntries)
    .where(and(eq(t.mistakeEntries.id, mistakeId), eq(t.mistakeEntries.userId, userId)))
    .limit(1);
  if (!row) throw new ApiError(404, "Mistake entry not found.");

  const syllabus = await getSyllabus(row.subjectId);
  const question = syllabus.questionById[row.questionId];
  const concept = syllabus.conceptById[row.conceptId];
  const front = question?.prompt ?? `Mistake in ${concept?.name ?? "concept"}`;
  const backParts = [
    `Answer: ${row.expectedAnswer || question?.correctAnswer || "See solution"}`,
    question?.explanation ? `Explanation: ${question.explanation}` : "",
    row.personalNote ? `Note: ${row.personalNote}` : "",
  ].filter(Boolean);

  const [existingCard] = await db
    .select({ id: t.flashcards.id })
    .from(t.flashcards)
    .where(and(eq(t.flashcards.userId, userId), eq(t.flashcards.sourceKind, "mistake"), eq(t.flashcards.sourceId, String(row.id))))
    .limit(1);
  if (existingCard) return { id: existingCard.id, alreadyExisted: true };

  const [created] = await db
    .insert(t.flashcards)
    .values({
      userId,
      subjectId: row.subjectId,
      conceptId: row.conceptId,
      sourceKind: "mistake",
      sourceId: String(row.id),
      cardType: "conceptual",
      front: front.slice(0, 2000),
      back: backParts.join("\n\n").slice(0, 4000),
      hint: concept?.name ?? null,
      tags: ["mistake-recovery", row.errorCategory].filter(Boolean),
    })
    .returning({ id: t.flashcards.id });
  return { id: created.id, alreadyExisted: false };
}

export async function clearResolvedMistakeIfActive() {
  // Placeholder export intentionally omitted — resolution happens only via practice reassessment.
  return db.select().from(t.mistakeEntries).where(ne(t.mistakeEntries.status, "resolved")).limit(0);
}
