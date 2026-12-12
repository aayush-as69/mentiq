import Link from "next/link";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { PlanList } from "@/components/student/PlanList";
import { ReviewList } from "@/components/student/ReviewList";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, SectionTitle, Stat } from "@/components/ui/primitives";
import { MasteryBar, MasteryRing } from "@/components/ui/Mastery";
import { getLocalUser } from "@/lib/localUser";
import { pct, relativeDay } from "@/lib/format";
import { getProgressAnalytics } from "@/services/analytics";
import { getLearnerSnapshot } from "@/services/learner";
import { listItems } from "@/services/notes";
import { getTodayPlan } from "@/services/plan";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  const user = await getLocalUser();
  const [snapshot, plan, recentItems] = await Promise.all([
    getLearnerSnapshot(user.id),
    getTodayPlan(user.id),
    listItems(user.id),
  ]);
  const first = user.name.split(" ")[0];
  const profile = snapshot.profile;

  if (!snapshot.subject) {
    return (
      <>
        <PageHeader
          eyebrow="Today"
          title={`Welcome, ${first}`}
          description="Your workspace is ready. Install a study pack or start capturing your personal notes and documents."
          actions={
            <>
              <ButtonLink href="/library">Browse Library</ButtonLink>
              <ButtonLink href="/notes" variant="secondary">Open Knowledge</ButtonLink>
            </>
          }
        />
        <EmptyState
          title="No study packs installed yet"
          body="Install Class 10 Physics, B.Tech Data Structures, import a .mentiqpack file, or create your own pack in Studio."
          action={
            <>
              <ButtonLink href="/library">Add study pack</ButtonLink>
              <ButtonLink href="/studio" variant="secondary">Open Pack Studio</ButtonLink>
            </>
          }
        />
      </>
    );
  }

  const [analytics, openExams, dueCards, upcomingEvents] = await Promise.all([
    getProgressAnalytics(user.id, snapshot.subject.id),
    db
      .select({ id: t.examAttempts.id, startedAt: t.examAttempts.startedAt, examTitle: t.exams.title })
      .from(t.examAttempts)
      .innerJoin(t.exams, eq(t.exams.id, t.examAttempts.examId))
      .where(and(eq(t.examAttempts.userId, user.id), eq(t.examAttempts.subjectId, snapshot.subject.id), eq(t.examAttempts.status, "in_progress")))
      .limit(2),
    db
      .select({ id: t.flashcards.id })
      .from(t.flashcards)
      .where(and(eq(t.flashcards.userId, user.id), eq(t.flashcards.subjectId, snapshot.subject.id), gte(t.flashcards.dueAt, new Date(0)))),
    db
      .select()
      .from(t.academicEvents)
      .where(and(eq(t.academicEvents.userId, user.id), eq(t.academicEvents.status, "pending"), gte(t.academicEvents.dueAt, new Date())))
      .orderBy(t.academicEvents.dueAt)
      .limit(4),
  ]);

  const started = snapshot.concepts.filter((c) => c.attempts > 0);
  const weak = started.filter((c) => c.mastery < 0.65).sort((a, b) => a.mastery - b.mastery).slice(0, 4);
  const dueConcepts = started
    .filter((c) => c.schedule && new Date(c.schedule.dueAt) <= snapshot.now)
    .sort((a, b) => new Date(a.schedule.dueAt) - new Date(b.schedule.dueAt))
    .slice(0, 4);
  const overall = snapshot.model?.overallMastery ?? 0;
  const topRecommendation = plan.items[0] ?? null;
  const recentNotes = recentItems.filter((i) => i.kind === "note").slice(0, 4);
  const recentDocs = recentItems.filter((i) => i.kind === "file" || i.kind === "link").slice(0, 4);
  const profileLine = [
    profile?.studyLevel,
    profile?.university || profile?.board,
    profile?.programme || profile?.course,
    profile?.branch,
    profile?.semester || (profile?.grade ? `Class ${profile.grade}` : null),
  ]
    .filter(Boolean)
    .join(" · ");

  const upcomingExamList = [
    ...(profile?.upcomingExams ?? []).map((e, i) => ({ id: `prof-${i}`, title: e.title, date: e.date })),
    ...upcomingEvents.filter((e) => e.kind === "exam").map((e) => ({ id: `ev-${e.id}`, title: e.title, date: e.dueAt })),
  ].slice(0, 3);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={profileLine || "Academic Command Centre"}
        title={`Today · ${snapshot.subject.name}`}
        description="What should you focus on today, and why—derived strictly from your local assessments, revision schedules, and deadlines."
        actions={
          <>
            <ButtonLink href="/practice">Start practice</ButtonLink>
            <ButtonLink href="/concepts" variant="secondary">Concept Atlas</ButtonLink>
          </>
        }
      />

      {openExams.length > 0 && (
        <div className="rounded-xl border border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)] px-4 py-3 text-sm">
          <p className="font-semibold text-[var(--text-primary)]">Unfinished timed examination: {openExams[0].examTitle}</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Started {relativeDay(openExams[0].startedAt)}.{" "}
            <Link href={`/exam/${openExams[0].id}`} className="font-semibold underline">
              Resume examination →
            </Link>
          </p>
        </div>
      )}

      {/* Recommended Next Activity */}
      {topRecommendation ? (
        <Card className="border-l-4 border-l-[var(--accent-forest)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-sage)]">
                Recommended next activity
              </p>
              <h2 className="font-display mt-1 text-xl font-semibold text-[var(--text-primary)]">{topRecommendation.title}</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{topRecommendation.reason}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--text-muted)]">~{topRecommendation.minutes} min</span>
              <ButtonLink href={topRecommendation.href}>Begin now</ButtonLink>
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <p className="text-sm text-[var(--text-secondary)]">
            Complete a short diagnostic or practise any topic in {snapshot.subject.name} to populate evidence-based recommendations.
          </p>
        </Card>
      )}

      {/* Honest distinct metrics: Mastery vs Coverage vs Retention vs Activity */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex items-center gap-4 p-4">
          <MasteryRing value={overall} size={84} stroke={8} />
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Estimated mastery</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {started.length ? `Based on ${analytics.totalAttempts} attempts` : "Not assessed yet"}
            </p>
          </div>
        </Card>
        <Stat
          label="Assessment coverage"
          value={`${snapshot.assessedCount} / ${snapshot.concepts.length}`}
          sub={`${Math.round(snapshot.coverage * 100)}% of syllabus tested`}
          tone="indigo"
        />
        <Stat
          label="Revision due"
          value={dueConcepts.length + dueCards.length}
          sub={`${dueConcepts.length} concepts · ${dueCards.length} flashcards`}
          tone="amber"
        />
        <Stat
          label="This week"
          value={`${analytics.weeklyMinutes} min`}
          sub={`${analytics.daily.reduce((s, d) => s + d.attempts, 0)} questions across active days`}
          tone="emerald"
        />
      </div>

      {/* Main 2-column command grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <SectionTitle
              hint={plan.summary}
              action={<Link href="/plan" className="text-xs font-semibold text-[var(--accent-forest)] hover:underline">Full Planner →</Link>}
            >
              Today&apos;s study plan
            </SectionTitle>
            {plan.items.length ? (
              <PlanList plan={plan} showReasons />
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No tasks scheduled yet.</p>
            )}
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <SectionTitle action={<Link href="/practice?mode=weak" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">Drill weak</Link>}>
                Weak concepts
              </SectionTitle>
              {weak.length ? (
                <ul className="space-y-3">
                  {weak.map((c) => (
                    <li key={c.slug}>
                      <div className="mb-1 flex justify-between text-sm">
                        <Link href={`/topics/${c.slug}`} className="font-medium text-[var(--text-primary)] hover:underline">
                          {c.name}
                        </Link>
                      </div>
                      <MasteryBar value={c.mastery} attempts={c.attempts} label={`${c.name} mastery`} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">No weak concepts detected yet in {snapshot.subject.name}.</p>
              )}
            </Card>

            <Card>
              <SectionTitle action={<Link href="/reviews" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">Revision studio</Link>}>
                Revision items due
              </SectionTitle>
              <ReviewList concepts={dueConcepts} now={snapshot.now} empty="No spaced-review concepts are overdue right now." />
            </Card>
          </div>
        </div>

        <aside className="space-y-6">
          <Card>
            <SectionTitle action={<Link href="/subjects" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">All subjects</Link>}>
              Active subjects
            </SectionTitle>
            <ul className="space-y-2 text-sm">
              {profile.enrolments.map((s) => (
                <li key={s.subjectId} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                  <Link href={`/subjects/${s.slug}`} className="truncate font-medium text-[var(--text-primary)] hover:underline">
                    {s.name}
                  </Link>
                  {s.subjectId === snapshot.subject.id ? (
                    <Badge tone="emerald">Active</Badge>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)]">{s.diagnosticCompletedAt ? "Assessed" : "New"}</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <SectionTitle action={<Link href="/plan" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">Add exam</Link>}>
              Upcoming examinations
            </SectionTitle>
            {upcomingExamList.length ? (
              <ul className="space-y-2 text-sm">
                {upcomingExamList.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 last:border-0 last:pb-0">
                    <span className="font-medium text-[var(--text-primary)]">{e.title}</span>
                    <Badge tone="amber">{relativeDay(e.date, snapshot.now)}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No exam dates added yet. Add exam dates in Planner or Settings.</p>
            )}
          </Card>

          <Card>
            <SectionTitle action={<Link href="/notes" className="text-xs font-medium text-[var(--accent-forest)] hover:underline">Knowledge</Link>}>
              Recent notes & resources
            </SectionTitle>
            {recentNotes.length === 0 && recentDocs.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No personal notes or uploaded files yet. Use <strong>+ Note</strong> in the top bar for quick capture.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {[...recentNotes, ...recentDocs].slice(0, 5).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <Link href={`/notes/${item.id}`} className="truncate font-medium text-[var(--text-primary)] hover:underline">
                      {item.title}
                    </Link>
                    <Badge>{item.kind}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
