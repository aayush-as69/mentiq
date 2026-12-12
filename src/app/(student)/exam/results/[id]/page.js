import { notFound, redirect } from "next/navigation";
import { PlanList } from "@/components/student/PlanList";
import { PrintableExamPaper } from "@/components/student/PrintableExamPaper";
import { Badge, ButtonLink, Card, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { MasteryBar, MasteryRing } from "@/components/ui/Mastery";
import { getLocalUser } from "@/lib/localUser";
import { ApiError } from "@/lib/http";
import { DIFFICULTY_LABELS, ERROR_TYPES, pct } from "@/lib/format";
import { getExamResult } from "@/services/exam";
import { getLearnerSnapshot } from "@/services/learner";
import { getTodayPlan } from "@/services/plan";

export const metadata = { title: "Examination Report" };

export default async function ExamResultPage({ params }) {
  const user = await getLocalUser();
  const { id } = await params;
  let result;
  try {
    result = await getExamResult(user.id, Number(id));
  } catch (error) {
    if (error instanceof ApiError) notFound();
    throw error;
  }
  if (!result) redirect(`/exam/${id}`);
  const { attempt, exam } = result;
  const [plan, snapshot] = await Promise.all([
    getTodayPlan(user.id, attempt.subjectId),
    getLearnerSnapshot(user.id, attempt.subjectId),
  ]);

  const breakdown = attempt.conceptBreakdown ?? [];
  const unitBreakdown = attempt.unitBreakdown ?? [];
  const difficultyBreakdown = attempt.difficultyBreakdown ?? [];
  const { errorCounts = {}, mistakes = [], allResponses = [], unattemptedCount = 0, elapsedSeconds = 0 } =
    attempt.mistakeAnalysis ?? {};

  // Evidence-based readiness estimate combining assessment coverage + current exam score + unresolved weak ratio
  const coverage = snapshot.coverage ?? 0;
  const examScore = Number(attempt.score ?? 0);
  const weakCount = snapshot.concepts.filter((c) => c.status === "weak").length;
  const readinessEst = Math.max(0, Math.min(1, examScore * 0.6 + coverage * 0.4 - weakCount * 0.03));

  const minsUsed = Math.max(1, Math.round(elapsedSeconds / 60));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Post-Examination Report"
        title={`${exam.title}: ${pct(attempt.score)}`}
        description={`Marks: ${Number(attempt.marksObtained ?? 0).toFixed(2)} / ${attempt.maxMarks ?? 0} · Time used: ${minsUsed} min · Unattempted: ${unattemptedCount}`}
        actions={<ButtonLink href="/exam" variant="secondary">Back to Exams</ButtonLink>}
      />

      <PrintableExamPaper
        title={exam.title}
        responses={allResponses}
        marksObtained={attempt.marksObtained != null ? Number(attempt.marksObtained).toFixed(2) : null}
        maxMarks={attempt.maxMarks}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Unit Breakdown */}
          {unitBreakdown.length > 0 && (
            <Card>
              <SectionTitle>Unit-wise performance</SectionTitle>
              <ul className="space-y-3">
                {unitBreakdown.map((u) => (
                  <li key={u.unit}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium text-[var(--text-primary)]">{u.unit}</span>
                      <span className="text-xs tabular-nums text-[var(--text-muted)]">
                        {u.correct}/{u.asked} correct · {Number(u.marksObtained).toFixed(1)}/{u.maxMarks} marks
                      </span>
                    </div>
                    <MasteryBar value={u.accuracy} label={`${u.unit} accuracy`} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Difficulty & Time Patterns */}
          {difficultyBreakdown.length > 0 && (
            <Card>
              <SectionTitle>Difficulty &amp; pacing pattern</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {difficultyBreakdown.map((d) => (
                  <div key={d.difficulty} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">{DIFFICULTY_LABELS[d.difficulty]}</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">{pct(d.accuracy)}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {d.correct}/{d.asked} · avg {d.asked ? Math.round(d.totalSeconds / d.asked) : 0}s/q
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Concept Breakdown */}
          <Card>
            <SectionTitle hint="Mastery reflects your updated learner model after this examination">Concept-wise mastery</SectionTitle>
            <ul className="space-y-3">
              {breakdown.map((c) => (
                <li key={c.slug}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-[var(--text-primary)]">
                      {c.name} {c.priority && <Badge tone="crimson">Priority recovery</Badge>}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {c.correct}/{c.asked} correct
                    </span>
                  </div>
                  <MasteryBar value={c.mastery} label={`${c.name} mastery`} />
                </li>
              ))}
            </ul>
          </Card>

          {/* Question-by-question & Mistakes Review */}
          <Card>
            <SectionTitle>Question review &amp; mistake analysis</SectionTitle>
            {mistakes.length === 0 ? (
              <p className="text-sm text-[var(--accent-forest)]">Clean paper — zero incorrect answers detected.</p>
            ) : (
              <div className="mb-4 flex flex-wrap gap-2">
                {Object.entries(errorCounts).map(([type, n]) => (
                  <Badge key={type} tone={ERROR_TYPES[type]?.tone ?? "neutral"}>
                    {ERROR_TYPES[type]?.label ?? type}: {n}
                  </Badge>
                ))}
              </div>
            )}
            <ul className="space-y-2">
              {(allResponses.length ? allResponses : mistakes).map((item, idx) => (
                <li key={item.questionId}>
                  <details className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                    <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium text-[var(--text-primary)]">
                      <span>
                        <span className={item.isCorrect ? "text-[var(--accent-forest)]" : "text-[var(--accent-crimson)]"}>
                          {item.isCorrect ? "✓" : "✕"} Q{idx + 1}.
                        </span>{" "}
                        {item.concept} — <span className="font-normal text-[var(--text-secondary)]">{item.prompt.slice(0, 85)}…</span>
                      </span>
                      {item.timeSeconds != null && <span className="shrink-0 text-xs text-[var(--text-muted)]">{item.timeSeconds}s</span>}
                    </summary>
                    <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-secondary)]">
                      <p><strong>Your answer:</strong> {item.yourAnswer}</p>
                      <p><strong>Expected:</strong> {item.correctAnswer}</p>
                      {item.misconception && <p className="text-[var(--accent-crimson)]"><strong>Misconception:</strong> {item.misconception}</p>}
                      <p>{item.explanation}</p>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <aside className="space-y-6">
          <Card className="flex flex-col items-center text-center">
            <MasteryRing value={attempt.score} label="Difficulty-weighted score" />
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              Raw marks: {Number(attempt.marksObtained ?? 0).toFixed(2)} / {attempt.maxMarks ?? 0}
            </p>
          </Card>

          <Card>
            <SectionTitle>Evidence-based readiness</SectionTitle>
            <p className="font-serif text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{pct(readinessEst)}</p>
            <Notice className="mt-3" tone="info">
              Derived transparently from current exam accuracy ({pct(examScore)}), syllabus assessment coverage ({pct(coverage)}), and unresolved weak concepts ({weakCount}). This is a current evidence estimate — not a score guarantee.
            </Notice>
          </Card>

          <Card>
            <SectionTitle>Targeted recovery</SectionTitle>
            {attempt.recommendations?.length ? (
              <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
                {attempt.recommendations.map((r) => (
                  <li key={r.conceptSlug} className="flex gap-2">
                    <span className="text-[var(--accent-crimson)]" aria-hidden>▸</span>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No priority concepts flagged.</p>
            )}
          </Card>

          <Card>
            <SectionTitle hint="Updated from this exam's evidence">Next study queue</SectionTitle>
            <PlanList plan={plan} showReasons={false} />
          </Card>
        </aside>
      </div>
    </div>
  );
}
