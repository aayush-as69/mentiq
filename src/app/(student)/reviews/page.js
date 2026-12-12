import { ReviewList } from "@/components/student/ReviewList";
import { RevisionStudio } from "@/components/student/RevisionStudio";
import { ButtonLink, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { projectLadder } from "@/engine/spaced";
import { DAY_MS } from "@/lib/format";
import { getLearnerSnapshot } from "@/services/learner";
import { getRevisionWorkspace } from "@/services/revision";

export const metadata = { title: "Revision Studio" };

const dayLabel = (d) => (d === 0 ? "Today" : d === 1 ? "Tomorrow" : `Day ${d}`);

export default async function ReviewsPage() {
  const user = await getLocalUser();
  const snapshot = await getLearnerSnapshot(user.id);
  if (!snapshot.subject) {
    return (
      <>
        <PageHeader eyebrow="Revision Studio" title="Review queue" />
        <EmptyState
          title="No active subject"
          body="Install a study pack from the Library to unlock FSRS flashcards and concept recall schedules."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }

  const [workspace] = await Promise.all([getRevisionWorkspace(user.id, snapshot.subject.id, { filter: "due" })]);
  const now = snapshot.now;
  const scheduled = snapshot.concepts
    .filter((c) => c.attempts > 0 && c.schedule)
    .sort((a, b) => new Date(a.schedule.dueAt) - new Date(b.schedule.dueAt));

  const due = scheduled.filter((c) => new Date(c.schedule.dueAt) <= now);
  const week = scheduled.filter((c) => {
    const t = new Date(c.schedule.dueAt) - now;
    return t > 0 && t <= 7 * DAY_MS;
  });
  const later = scheduled.filter((c) => new Date(c.schedule.dueAt) - now > 7 * DAY_MS);
  const ladders = [...scheduled].sort((a, b) => a.mastery - b.mastery).slice(0, 3);

  const safeWorkspace = {
    ...workspace,
    dueQueue: workspace.dueQueue.map((c) => ({
      ...c,
      dueAt: c.dueAt instanceof Date ? c.dueAt.toISOString() : c.dueAt,
      lastReviewedAt: c.lastReviewedAt instanceof Date ? c.lastReviewedAt.toISOString() : c.lastReviewedAt,
      createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : c.createdAt,
    })),
    allCards: workspace.allCards.map((c) => ({
      ...c,
      dueAt: c.dueAt instanceof Date ? c.dueAt.toISOString() : c.dueAt,
      lastReviewedAt: c.lastReviewedAt instanceof Date ? c.lastReviewedAt.toISOString() : c.lastReviewedAt,
      createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : c.createdAt,
    })),
  };

  return (
    <>
      <PageHeader
        eyebrow="Revision Studio"
        title="Active recall & spaced repetition"
        description="FSRS flashcard recall sits alongside spaced concept problem-solving — review formulas, definitions, and weak areas cleanly."
        actions={due.length ? <ButtonLink href={`/practice?concept=${due[0].slug}`}>Practise due concept: {due[0].name}</ButtonLink> : null}
      />

      <RevisionStudio
        initialWorkspace={safeWorkspace}
        concepts={snapshot.concepts.map((c) => ({ slug: c.slug, name: c.name }))}
        subjectId={snapshot.subject.id}
      />

      <div className="mt-8 border-t border-[var(--border-subtle)] pt-6">
        <SectionTitle hint="Problem-solving retention tracked separately from FSRS flashcard recall">
          Concept problem-solving review schedule ({scheduled.length})
        </SectionTitle>
        {scheduled.length === 0 ? (
          <Card className="p-6 text-sm text-[var(--text-muted)]">
            No concept practice attempts logged yet. Answer questions in Practice to build concept retention ladders.
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <SectionTitle>Due now ({due.length})</SectionTitle>
                <ReviewList concepts={due} now={now} showReason empty="Nothing overdue for concept practice." />
              </Card>
              <Card>
                <SectionTitle>This week ({week.length})</SectionTitle>
                <ReviewList concepts={week} now={now} showReason empty="No concept reviews due later this week." />
              </Card>
              <Card>
                <SectionTitle>Later ({later.length})</SectionTitle>
                <ReviewList concepts={later} now={now} empty="Long-interval concepts appear here once reinforced." />
              </Card>
            </div>
            <Card className="h-fit">
              <SectionTitle hint="Projected intervals on successful recall">Retention ladders</SectionTitle>
              <div className="space-y-4">
                {ladders.map((c) => (
                  <div key={c.slug}>
                    <p className="mb-1.5 text-sm font-semibold text-[var(--text-primary)]">{c.name}</p>
                    <ol className="flex flex-wrap gap-1.5">
                      {projectLadder(c.schedule, c.mastery, now).map((s, i) => (
                        <li key={i} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-center">
                          <span className="block text-[10px] text-[var(--text-muted)]">{dayLabel(s.day)}</span>
                          <span className="text-xs font-semibold text-[var(--accent-forest)]">Review</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
