import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { OpenSubjectButton } from "@/components/library/PackControls";
import { Badge, ButtonLink, Card, PageHeader, SectionTitle, Stat } from "@/components/ui/primitives";
import { MasteryBar, StatusPill } from "@/components/ui/Mastery";
import { rankConcepts } from "@/engine/selector";
import { getLocalUser } from "@/lib/localUser";
import { pct, relativeDay } from "@/lib/format";
import { getLearnerSnapshot, getRecentAttempts } from "@/services/learner";
import { listItems } from "@/services/notes";
import { getPackResources } from "@/services/packs";
import { getSyllabus } from "@/services/syllabus";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const syllabus = await getSyllabus();
  const subject = syllabus.subjects.find((s) => s.slug === slug);
  return { title: subject?.name ?? "Subject Workspace" };
}

export default async function SubjectWorkspacePage({ params }) {
  const { slug } = await params;
  const user = await getLocalUser();
  const fullSyllabus = await getSyllabus();
  const subject = fullSyllabus.subjects.find((s) => s.slug === slug);
  if (!subject) notFound();

  const [snapshot, attempts, syllabus, resources, personalItems, mistakeRows, flashcardRows] = await Promise.all([
    getLearnerSnapshot(user.id, subject.id),
    getRecentAttempts(user.id, 30, subject.id),
    getSyllabus(subject.id),
    getPackResources(subject.id),
    listItems(user.id, { subjectId: subject.id }),
    db.select().from(t.mistakeEntries).where(and(eq(t.mistakeEntries.userId, user.id), eq(t.mistakeEntries.subjectId, subject.id))),
    db.select().from(t.flashcards).where(and(eq(t.flashcards.userId, user.id), eq(t.flashcards.subjectId, subject.id))),
  ]);

  const isActive = snapshot.profile?.subjectId === subject.id;
  const avgRetention = (() => {
    const vals = snapshot.concepts.map((c) => c.retention).filter((r) => r !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  })();
  const recommended = rankConcepts(snapshot.concepts, { recentAttempts: attempts })[0]?.concept ?? null;
  const dueReviews = snapshot.concepts.filter((c) => c.schedule && new Date(c.schedule.dueAt) <= snapshot.now).length;
  const openMistakes = mistakeRows.filter((m) => m.status !== "resolved").length;
  const packNotes = resources.filter((r) => r.kind === "note");
  const allFormulas = syllabus.concepts.flatMap((c) => (c.formulas ?? []).map((f) => ({ conceptSlug: c.slug, conceptName: c.name, formula: f })));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Subject Workspace · ${subject.curriculum}`}
        title={subject.name}
        description={subject.description}
        actions={
          <div className="flex flex-wrap gap-2">
            {!isActive && <OpenSubjectButton subjectId={subject.id} href={`/subjects/${subject.slug}`} label="Set as active subject" />}
            <ButtonLink href={recommended ? `/practice?concept=${recommended.slug}` : "/practice"}>Adaptive Practice</ButtonLink>
            <ButtonLink href="/exam" variant="secondary">Mock Exam</ButtonLink>
          </div>
        }
      />

      {/* Distinct learning metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Estimated Mastery" value={snapshot.assessedCount ? pct(snapshot.model?.overallMastery ?? 0) : "—"} sub="From assessed questions" tone="indigo" />
        <Stat label="Assessment Coverage" value={`${Math.round(snapshot.coverage * 100)}%`} sub={`${snapshot.assessedCount} of ${snapshot.concepts.length} concepts tested`} />
        <Stat label="Retention Estimate" value={avgRetention === null ? "—" : pct(avgRetention)} sub={`${dueReviews} concepts due · ${flashcardRows.length} cards`} tone="amber" />
        <Stat label="Mistake Notebook" value={openMistakes} sub={`${mistakeRows.length} total logged`} tone={openMistakes ? "rose" : "emerald"} />
      </div>

      {/* Quick workspace links */}
      <div className="flex flex-wrap gap-2 text-xs font-medium">
        {[
          ["/concepts", "Concept Atlas"],
          ["/mistakes", `Mistakes (${openMistakes})`],
          ["/reviews", `Revision (${dueReviews} due)`],
          ["/notes", `Personal Resources (${personalItems.length})`],
          ["/progress", "Subject Analytics"],
          ["/diagnostic", "Diagnostic"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]">
            {label}
          </Link>
        ))}
      </div>

      {recommended && (
        <Card className="border-l-4 border-l-[var(--accent-ochre)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-ochre)]">Recommended next topic</p>
              <p className="font-display text-lg font-semibold">{recommended.name}</p>
              <p className="text-xs text-[var(--text-muted)]">{recommended.summary}</p>
            </div>
            <ButtonLink href={`/topics/${recommended.slug}`} variant="secondary">Study topic →</ButtonLink>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Unit-wise Syllabus & Progress */}
        <div className="space-y-4 lg:col-span-2">
          <SectionTitle>Syllabus & unit progress</SectionTitle>
          {syllabus.chapters.map((ch) => {
            const chConcepts = snapshot.concepts.filter((c) => c.chapterId === ch.id);
            const assessed = chConcepts.filter((c) => c.attempts > 0);
            const chMastery = assessed.length ? assessed.reduce((s, c) => s + c.mastery, 0) / assessed.length : 0;
            return (
              <Card key={ch.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">{ch.name}</h3>
                  <span className="text-xs text-[var(--text-muted)]">{assessed.length}/{chConcepts.length} assessed</span>
                </div>
                {ch.description && <p className="mt-1 text-xs text-[var(--text-secondary)]">{ch.description}</p>}
                <MasteryBar value={chMastery} attempts={assessed.length} className="mt-2.5" label={`${ch.name} mastery`} />
                <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
                  {chConcepts.map((c) => (
                    <li key={c.slug} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <Link href={`/topics/${c.slug}`} className="font-medium text-[var(--text-primary)] hover:underline">
                          {c.name}
                        </Link>
                        <span className="ml-2 text-xs text-[var(--text-muted)]">{c.topic}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill status={c.status} />
                        <span className="w-10 text-right text-xs tabular-nums text-[var(--text-muted)]">
                          {c.attempts ? pct(c.mastery) : "—"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>

        {/* Formula Vault, Pack Notes & Personal Resources */}
        <aside className="space-y-6">
          <Card id="formulas">
            <SectionTitle hint="Key formulas & complexity definitions from this pack">Formula vault</SectionTitle>
            {allFormulas.length ? (
              <ul className="space-y-2.5 text-xs">
                {allFormulas.slice(0, 18).map((f, i) => (
                  <li key={`${f.conceptSlug}-${i}`} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5">
                    <Link href={`/topics/${f.conceptSlug}`} className="block font-medium text-[var(--accent-forest)] hover:underline">
                      {f.conceptName}
                    </Link>
                    <code className="mt-1 block font-mono text-[var(--text-primary)]">{f.formula}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No formulas catalogued in this pack.</p>
            )}
          </Card>

          <Card>
            <SectionTitle action={<Link href="/notes" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">Add</Link>}>
              Personal resources ({personalItems.length})
            </SectionTitle>
            {personalItems.length ? (
              <ul className="space-y-2 text-sm">
                {personalItems.slice(0, 6).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <Link href={`/notes/${item.id}`} className="truncate font-medium text-[var(--text-primary)] hover:underline">
                      {item.title}
                    </Link>
                    <Badge>{item.kind}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No personal notes or documents filed under {subject.name} yet.</p>
            )}
          </Card>

          <Card>
            <SectionTitle>Recent subject activity</SectionTitle>
            {attempts.length ? (
              <ul className="space-y-2 text-xs">
                {attempts.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[var(--text-primary)]">{a.conceptName}</span>
                    <span className="text-[var(--text-muted)]">
                      {a.isCorrect ? "✓" : "✕"} · {relativeDay(a.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No attempts recorded yet. Reading notes does not alter mastery until assessed.</p>
            )}
          </Card>

          {packNotes.length > 0 && (
            <Card>
              <SectionTitle>Study notes ({packNotes.length})</SectionTitle>
              <p className="text-xs text-[var(--text-muted)]">Open any concept on the left to read its full notes, worked examples, and external links.</p>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
