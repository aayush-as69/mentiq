import Link from "next/link";
import { ExamStart } from "@/components/student/ExamStart";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { DIFFICULTY_LABELS, pct, relativeDay } from "@/lib/format";
import { getExamDefinition, listExamAttempts } from "@/services/exam";
import { getStudentProfile } from "@/services/students";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Examination Centre" };

export default async function ExamPage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (!profile?.subjectId) {
    return (
      <>
        <PageHeader eyebrow="Examination Centre" title="Mock exams & custom papers" />
        <EmptyState
          title="No active subject"
          body="Install a study pack from the Library to access mock examinations, unit tests, and blueprint analysis."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }

  const [exam, attempts, syllabus] = await Promise.all([
    getExamDefinition(profile.subjectId),
    listExamAttempts(user.id, profile.subjectId),
    getSyllabus(profile.subjectId),
  ]);
  if (!exam) return <EmptyState title="No exam template available" body="The open subject pack does not include an exam blueprint yet." />;

  const open = attempts.find((a) => a.status === "in_progress");
  const past = attempts.filter((a) => a.status === "submitted");
  const validatedCount = syllabus.questions.filter((q) => q.validated).length;

  return (
    <>
      <PageHeader
        eyebrow="Examination Centre"
        title={exam.title}
        description="Simulate full mock papers, unit tests, or custom blueprints with negative marking, partial credit, autosave recovery, and concept-level analysis."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-5">
          <dl className="grid grid-cols-3 gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <dt className="text-xs text-[var(--text-muted)]">Standard duration</dt>
              <dd className="font-serif text-2xl font-semibold text-[var(--text-primary)]">{exam.durationMinutes} min</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-muted)]">Questions</dt>
              <dd className="font-serif text-2xl font-semibold text-[var(--text-primary)]">{exam.questionCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-muted)]">Target</dt>
              <dd className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
                {profile?.targetScore ? `${profile.targetScore}%` : "—"}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            {Object.entries(exam.distribution ?? {}).map(([lvl, share]) => (
              <Badge key={lvl}>
                {Math.round(share * 100)}% {DIFFICULTY_LABELS[lvl]}
              </Badge>
            ))}
            <Badge tone="neutral">{validatedCount} validated questions in bank</Badge>
          </div>

          <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--text-secondary)]">
            <li>Free question navigation, mark-for-review, and printable question paper view.</li>
            <li>No hints during timed exams; answers autosave locally for crash/reload recovery.</li>
            <li>Validates blueprint coverage strictly and feeds post-exam evidence into your learner model without double-counting.</li>
          </ul>

          <ExamStart
            resume={Boolean(open)}
            examId={exam.id}
            chapters={syllabus.chapters.map((c) => ({ slug: c.slug, name: c.name }))}
            maxAvailableQuestions={validatedCount}
          />

          {open && (
            <p className="text-sm text-[var(--accent-ochre)]">
              Session recovery available: you have an active exam in progress —{" "}
              <Link className="font-semibold underline" href={`/exam/${open.id}`}>
                continue exam session
              </Link>
              .
            </p>
          )}
        </Card>

        <Card>
          <SectionTitle>Completed attempts ({past.length})</SectionTitle>
          {past.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No completed exams in this subject yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {past.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/exam/results/${a.id}`}
                    className="flex items-center justify-between py-2.5 text-sm hover:text-[var(--accent-forest)]"
                  >
                    <div>
                      <span className="block font-medium text-[var(--text-primary)]">
                        {a.customConfig?.title || "Standard Mock"}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">{relativeDay(a.submittedAt)}</span>
                    </div>
                    <div className="text-right">
                      <span className="block font-semibold tabular-nums">{pct(a.score)}</span>
                      {a.maxMarks != null && (
                        <span className="text-xs text-[var(--text-muted)]">
                          {Number(a.marksObtained ?? 0).toFixed(1)}/{a.maxMarks}
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
