import { AcademicPlanner } from "@/components/student/AcademicPlanner";
import { PlanList } from "@/components/student/PlanList";
import { ButtonLink, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getPlannerOverview } from "@/services/planner";

export const metadata = { title: "Academic Planner" };

export default async function PlanPage() {
  const user = await getLocalUser();
  const overview = await getPlannerOverview(user.id);

  if (!overview.subject) {
    return (
      <>
        <PageHeader eyebrow="Planner" title="Academic planner" />
        <EmptyState
          title="No active subject"
          body="Install a study pack from the Library or start a focus session to build a curriculum-aware schedule."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }

  const serializedOverview = {
    ...overview,
    events: overview.events.map((e) => ({
      ...e,
      dueAt: e.dueAt instanceof Date ? e.dueAt.toISOString() : e.dueAt,
      createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt,
      completedAt: e.completedAt instanceof Date ? e.completedAt.toISOString() : e.completedAt,
    })),
  };

  const done = overview.plan.items.filter((i) => i.done).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Academic Planner"
        title="Schedule, deadlines & study plan"
        description={`Balanced around ${overview.workload.dailyBudget} min/day capacity · syllabus backlog ~${Math.round(overview.workload.remainingSyllabusMinutes / 60)}h.`}
        actions={<ButtonLink href="/focus" variant="secondary">Open Focus Mode →</ButtonLink>}
      />

      <AcademicPlanner initialOverview={serializedOverview} subjectId={overview.subject.id} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionTitle hint="Live recommendations derived from mastery gaps and FSRS due dates">
            Today&apos;s adaptive study items
          </SectionTitle>
          <PlanList plan={overview.plan} />
        </div>
        <Card className="h-fit space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Adaptive items done today</p>
          <p className="font-serif text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
            {done} / {overview.plan.items.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">{overview.plan.summary}</p>
        </Card>
      </div>
    </div>
  );
}
