import Link from "next/link";
import { OpenSubjectButton } from "@/components/library/PackControls";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Stat } from "@/components/ui/primitives";
import { MasteryBar } from "@/components/ui/Mastery";
import { getLocalUser } from "@/lib/localUser";
import { pct } from "@/lib/format";
import { getLearnerSnapshot } from "@/services/learner";
import { getStudentProfile } from "@/services/students";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Subjects" };

export default async function SubjectsIndexPage() {
  const user = await getLocalUser();
  const [profile, syllabus] = await Promise.all([getStudentProfile(user.id), getSyllabus()]);
  const enrolments = profile?.enrolments ?? [];

  if (!enrolments.length) {
    return (
      <>
        <PageHeader eyebrow="Subjects" title="Subject workspaces" description="Each installed study pack creates an isolated workspace for its syllabus, notes, mastery, mistakes, and exams." />
        <EmptyState
          title="No subjects installed yet"
          body="Install a study pack from the Library or build a new one in Studio."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }

  const snapshots = await Promise.all(enrolments.map((e) => getLearnerSnapshot(user.id, e.subjectId)));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspaces"
        title="Your subjects"
        description="Each subject keeps its own mastery, assessment coverage, retention schedule, mistake notebook, and mock exams completely isolated."
        actions={<ButtonLink href="/library" variant="secondary">Manage packs</ButtonLink>}
      />

      <div className="grid gap-5 md:grid-cols-2">
        {snapshots.map((snap) => {
          const subj = snap.subject;
          if (!subj) return null;
          const active = subj.id === profile.subjectId;
          const chapters = syllabus.chapters.filter((c) => c.subjectId === subj.id);
          const questions = syllabus.questions.filter((q) => q.subjectId === subj.id);
          const avgRetention = (() => {
            const rs = snap.concepts.map((c) => c.retention).filter((r) => r !== null);
            return rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;
          })();
          return (
            <Card key={subj.id} className={active ? "border-[var(--accent-forest)]" : undefined}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">{subj.name}</h2>
                    {active && <Badge tone="emerald">Active</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subj.curriculum} · {chapters.length} units · {snap.concepts.length} concepts · {questions.length} questions</p>
                </div>
                <Badge>{subj.reviewStatus || "official"}</Badge>
              </div>
              {subj.description && <p className="mt-2 text-sm text-[var(--text-secondary)]">{subj.description}</p>}

              <div className="mt-4 grid grid-cols-3 gap-2">
                <Stat label="Mastery" value={snap.assessedCount ? pct(snap.model?.overallMastery ?? 0) : "—"} />
                <Stat label="Coverage" value={`${Math.round(snap.coverage * 100)}%`} sub={`${snap.assessedCount}/${snap.concepts.length}`} />
                <Stat label="Retention" value={avgRetention === null ? "—" : pct(avgRetention)} />
              </div>

              <div className="mt-4">
                <MasteryBar value={snap.model?.overallMastery ?? 0} attempts={snap.assessedCount} label={`${subj.name} mastery`} />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <ButtonLink href={`/subjects/${subj.slug}`}>Open workspace</ButtonLink>
                {!active && <OpenSubjectButton subjectId={subj.id} href={`/subjects/${subj.slug}`} label="Switch & open" />}
                <Link href={`/concepts`} className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]">
                  Concept Atlas
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
