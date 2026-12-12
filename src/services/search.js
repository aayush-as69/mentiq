import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { markdownToText } from "@/lib/markdown";
import { getSyllabus } from "@/services/syllabus";

const like = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function snippet(text, query) {
  const clean = markdownToText(text || "");
  if (!clean) return "";
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, 140) + (clean.length > 140 ? "…" : "");
  const start = Math.max(0, idx - 40);
  const end = Math.min(clean.length, idx + 110);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end)}${end < clean.length ? "…" : ""}`;
}

/**
 * Offline universal full-text search across subjects, units, concepts, pack notes, personal notes,
 * extracted document text, questions, worked solutions, formulas, links, and mistake history.
 */
export async function universalSearch(userId, query, { subjectId = null, kind = "all", limit = 40 } = {}) {
  const q = String(query ?? "").trim().slice(0, 120);
  if (q.length < 2) return { query: q, results: [] };

  const pattern = like(q);
  const needle = q.toLowerCase();
  const syllabus = await getSyllabus(subjectId || null);
  const subjectNameById = Object.fromEntries(syllabus.subjects.map((s) => [s.id, s.name]));
  const results = [];

  const push = (item) => {
    if (kind !== "all" && item.kind !== kind) return;
    results.push(item);
  };

  // 1. Subjects & Units
  for (const s of syllabus.subjects) {
    if (s.name.toLowerCase().includes(needle) || (s.description ?? "").toLowerCase().includes(needle)) {
      push({
        id: `subj-${s.id}`,
        kind: "subject",
        title: s.name,
        subtitle: s.curriculum,
        snippet: s.description || "",
        href: `/subjects/${s.slug}`,
        subjectId: s.id,
        score: 90,
      });
    }
  }

  for (const ch of syllabus.chapters) {
    if (ch.name.toLowerCase().includes(needle) || (ch.description ?? "").toLowerCase().includes(needle)) {
      const subj = syllabus.subjects.find((s) => s.id === ch.subjectId);
      push({
        id: `unit-${ch.id}`,
        kind: "unit",
        title: ch.name,
        subtitle: subj?.name ?? "Unit",
        snippet: ch.description || "",
        href: subj ? `/subjects/${subj.slug}` : "/subjects",
        subjectId: ch.subjectId,
        score: 80,
      });
    }
  }

  // 2. Concepts & Formulas (with Postgres FTS + in-memory formula check)
  if (kind === "all" || kind === "concept" || kind === "formula") {
    const ftsConcepts = await db
      .select({
        id: t.concepts.id,
        slug: t.concepts.slug,
        name: t.concepts.name,
        summary: t.concepts.summary,
        rank: sql`ts_rank(to_tsvector('english', coalesce(${t.concepts.name},'') || ' ' || coalesce(${t.concepts.summary},'') || ' ' || coalesce(${t.concepts.intuition},'')), websearch_to_tsquery('english', ${q}))`,
      })
      .from(t.concepts)
      .where(
        sql`to_tsvector('english', coalesce(${t.concepts.name},'') || ' ' || coalesce(${t.concepts.summary},'') || ' ' || coalesce(${t.concepts.intuition},'')) @@ websearch_to_tsquery('english', ${q})`,
      )
      .limit(25)
      .catch(() => []);

    const ftsRankBySlug = Object.fromEntries(ftsConcepts.map((r) => [r.slug, Number(r.rank) || 0.2]));

    for (const c of syllabus.concepts) {
      const ftsScore = ftsRankBySlug[c.slug] ?? 0;
      const nameHit = c.name.toLowerCase().includes(needle) || (c.keywords ?? []).some((k) => k.toLowerCase().includes(needle));
      const summaryHit = c.summary.toLowerCase().includes(needle);
      if (ftsScore > 0 || nameHit || summaryHit) {
        push({
          id: `concept-${c.slug}`,
          kind: "concept",
          title: c.name,
          subtitle: `${subjectNameById[c.subjectId] ?? ""} · ${c.chapterName}`,
          snippet: snippet(c.summary, q),
          href: `/topics/${c.slug}`,
          subjectId: c.subjectId,
          score: (nameHit ? 100 : 60) + ftsScore * 30,
        });
      }
      for (const f of c.formulas ?? []) {
        if (f.toLowerCase().includes(needle) || nameHit) {
          push({
            id: `formula-${c.slug}-${f.slice(0, 12)}`,
            kind: "formula",
            title: f,
            subtitle: `${c.name} · ${subjectNameById[c.subjectId] ?? ""}`,
            snippet: c.summary.slice(0, 100),
            href: `/topics/${c.slug}`,
            subjectId: c.subjectId,
            score: 75,
          });
        }
      }
    }
  }

  // 3. Personal Notes, Files (including extracted PDF/TXT text), and Links via FTS + ILIKE
  if (kind === "all" || kind === "note" || kind === "file" || kind === "link") {
    const conds = [
      eq(t.libraryItems.userId, userId),
      isNull(t.libraryItems.deletedAt),
      or(
        sql`to_tsvector('english', coalesce(${t.libraryItems.title},'') || ' ' || coalesce(${t.libraryItems.body},'') || ' ' || coalesce(${t.libraryItems.extractedText},'')) @@ websearch_to_tsquery('english', ${q})`,
        ilike(t.libraryItems.title, pattern),
        ilike(t.libraryItems.body, pattern),
        ilike(t.libraryItems.extractedText, pattern),
        ilike(t.libraryItems.fileName, pattern),
      ),
    ];
    if (subjectId) conds.push(or(eq(t.libraryItems.subjectId, subjectId), isNull(t.libraryItems.subjectId)));
    const mine = await db.select().from(t.libraryItems).where(and(...conds)).orderBy(desc(t.libraryItems.updatedAt)).limit(25);
    for (const item of mine) {
      push({
        id: `lib-${item.id}`,
        kind: item.kind,
        title: item.title,
        subtitle: [subjectNameById[item.subjectId], item.fileName, item.collection].filter(Boolean).join(" · ") || "Personal Knowledge",
        snippet: snippet(item.body || item.extractedText || item.url || "", q),
        href: `/notes/${item.id}`,
        subjectId: item.subjectId,
        score: item.title.toLowerCase().includes(needle) ? 95 : 70,
      });
    }
  }

  // 4. Pack Resources (notes & links)
  if (kind === "all" || kind === "note" || kind === "link") {
    const resConds = [
      or(
        sql`to_tsvector('english', coalesce(${t.resources.title},'') || ' ' || coalesce(${t.resources.body},'')) @@ websearch_to_tsquery('english', ${q})`,
        ilike(t.resources.title, pattern),
        ilike(t.resources.body, pattern),
      ),
    ];
    if (subjectId) resConds.push(eq(t.resources.subjectId, subjectId));
    const packRes = await db.select().from(t.resources).where(and(...resConds)).limit(20);
    for (const r of packRes) {
      const concept = r.conceptId ? syllabus.conceptById[r.conceptId] : null;
      push({
        id: `res-${r.id}`,
        kind: r.kind === "link" ? "link" : "note",
        title: r.title,
        subtitle: `Pack ${r.kind} · ${subjectNameById[r.subjectId] ?? ""}${concept ? ` · ${concept.name}` : ""}`,
        snippet: snippet(r.body || r.url || "", q),
        href: concept ? `/topics/${concept.slug}` : `/library`,
        subjectId: r.subjectId,
        score: 65,
      });
    }
  }

  // 5. Question Bank & Worked Solutions
  if (kind === "all" || kind === "question") {
    const qMatches = syllabus.questions
      .filter((item) => item.prompt.toLowerCase().includes(needle) || item.explanation.toLowerCase().includes(needle) || item.code.toLowerCase().includes(needle))
      .slice(0, 15);
    for (const item of qMatches) {
      push({
        id: `q-${item.id}`,
        kind: "question",
        title: `${item.code}: ${item.prompt.slice(0, 90)}${item.prompt.length > 90 ? "…" : ""}`,
        subtitle: `Question · ${item.conceptName}`,
        snippet: snippet(item.explanation, q),
        href: `/practice?concept=${item.conceptSlug}`,
        subjectId: item.subjectId,
        score: 55,
      });
    }
  }

  // 6. Mistake History
  if (kind === "all" || kind === "mistake") {
    const mConds = [
      eq(t.mistakeEntries.userId, userId),
      or(ilike(t.mistakeEntries.personalNote, pattern), ilike(t.mistakeEntries.reasoning, pattern), ilike(t.mistakeEntries.expectedAnswer, pattern)),
    ];
    if (subjectId) mConds.push(eq(t.mistakeEntries.subjectId, subjectId));
    const mistakes = await db.select().from(t.mistakeEntries).where(and(...mConds)).orderBy(desc(t.mistakeEntries.createdAt)).limit(10);
    for (const m of mistakes) {
      const concept = syllabus.conceptById[m.conceptId];
      push({
        id: `mistake-${m.id}`,
        kind: "mistake",
        title: `Mistake in ${concept?.name ?? "Concept"}`,
        subtitle: `${m.status} · ${m.errorCategory.replace(/_/g, " ")}`,
        snippet: snippet(m.personalNote || m.reasoning || m.expectedAnswer || "", q),
        href: `/mistakes`,
        subjectId: m.subjectId,
        score: 58,
      });
    }
  }

  return {
    query: q,
    results: results.sort((a, b) => b.score - a.score).slice(0, limit),
  };
}
