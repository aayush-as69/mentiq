import { ConceptMasteryTree } from "@/components/student/ConceptMasteryTree";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { MasteryBar, StatusPill, TrendTag } from "@/components/ui/Mastery";
import { MisconceptionList } from "@/components/student/MisconceptionList";
import { getLocalUser } from "@/lib/localUser";
import { DIFFICULTY_LABELS, RISK, TYPE_LABELS, cn, pct, relativeDay } from "@/lib/format";
import { getLearnerSnapshot, getRecentAttempts } from "@/services/learner";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Learner Model" };

const STATUS_TONE = { weak: "crimson", learning: "ochre", mastered: "sage", not_started: "neutral" };

export default async function LearnerModelPage() {
  const user = await getLocalUser();
  const [snapshot, attempts] = await Promise.all([getLearnerSnapshot(user.id), getRecentAttempts(user.id, 10)]);
  if (!snapshot.subject) {
    return (
      <>
        <PageHeader eyebrow="Learner model" title="Your learning profile" />
        <EmptyState
          title="No active subject"
          body="Install or select a study pack to build and inspect a subject-isolated learner model."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }
  const syllabus = await getSyllabus(snapshot.subject.id);
  const model = snapshot.model;

  if (!model?.totalAttempts) {
    return (
      <>
        <PageHeader eyebrow="Learner model" title="Your learning profile" />
        <EmptyState
          title="No learning history yet"
          body="Complete a diagnostic or answer a few practice questions to build your learner model."
          action={<ButtonLink href="/diagnostic">Start diagnostic</ButtonLink>}
        />
      </>
    );
  }

  const focus = snapshot.conceptBySlug[model.currentFocusSlug];
  const started = snapshot.concepts.filter((c) => c.attempts > 0);
  const calibration = model.difficultyProfile;
  const typeStats = Object.entries(model.questionTypeStats).sort((a, b) => a[1].accuracy - b[1].accuracy);

  return (
    <>
      <PageHeader
        eyebrow="Unified Learner Model"
        title={`Mastery & calibration · ${snapshot.subject.name}`}
        description={`Transparent, deterministic learner model updated ${relativeDay(model.updatedAt)} from real attempts.`}
        actions={<ButtonLink href="/practice">Practise priority focus</ButtonLink>}
      />

      {focus && (
        <Card className="mb-6 border-l-4 border-l-[var(--accent-forest)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-forest)]">Current recommended focus</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">{focus.name}</h2>
            <StatusPill status={focus.status} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4 lg:grid-cols-8">
            {[
              ["Mastery est.", pct(focus.mastery)],
              ["Confidence", pct(focus.confidence)],
              ["Accuracy", pct(focus.accuracy)],
              ["Attempts", focus.attempts],
              ["Level handled", focus.difficultyHandled ? DIFFICULTY_LABELS[focus.difficultyHandled] : "—"],
              ["Misc. risk", RISK[focus.misconceptionRisk].label],
              ["Last practiced", focus.schedule ? relativeDay(focus.schedule.lastReviewedAt) : "—"],
              ["Next review", focus.schedule ? relativeDay(focus.schedule.dueAt) : "—"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-[var(--text-muted)]">{k}</dt>
                <dd className="font-semibold text-[var(--text-primary)]">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-[var(--text-secondary)]">
            Trend: <TrendTag trend={focus.trend} />
          </p>
        </Card>
      )}

      <SectionTitle>Unit &amp; concept mastery map</SectionTitle>
      <ConceptMasteryTree concepts={snapshot.concepts} chapters={syllabus.chapters} />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle>Evidence strengths</SectionTitle>
          {model.strengths.length ? (
            <ul className="space-y-2 text-sm">
              {model.strengths.map((s) => (
                <li key={s.label} className="flex gap-2">
                  <span className="font-bold text-[var(--accent-forest)]">✓</span>
                  <span>
                    <span className="font-medium text-[var(--text-primary)]">{s.label}</span>{" "}
                    <span className="text-[var(--text-muted)]">— {s.evidence}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">Evidence patterns appear after more attempts.</p>
          )}
          <div className="mt-6">
            <SectionTitle>Needs reinforcement</SectionTitle>
          </div>
          {model.needsImprovement.length ? (
            <ul className="space-y-2 text-sm">
              {model.needsImprovement.map((s) => (
                <li key={s.label} className="flex gap-2">
                  <span className="font-bold text-[var(--accent-ochre)]">⚠</span>
                  <span>
                    <span className="font-medium text-[var(--text-primary)]">{s.label}</span>{" "}
                    <span className="text-[var(--text-muted)]">— {s.evidence}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">No recurring weak patterns detected.</p>
          )}
        </Card>

        <Card>
          <SectionTitle hint={calibration.verdict}>Difficulty calibration</SectionTitle>
          <ul className="space-y-3">
            {calibration.levels.map((l) => (
              <li key={l.level}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{l.label}</span>
                  <span className="text-[var(--text-muted)]">
                    {l.attempts ? `${l.attempts} questions` : "not tested"} · {l.status.replace("_", " ")}
                  </span>
                </div>
                <MasteryBar value={l.accuracy ?? 0} attempts={l.accuracy === null ? 0 : 1} label={`${l.label} accuracy`} />
              </li>
            ))}
          </ul>
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">Velocity</dt>
              <dd className="font-semibold text-[var(--text-primary)]">
                {model.learningVelocity >= 0 ? "+" : ""}
                {(model.learningVelocity * 100).toFixed(1)} pts/wk
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Hint reliance</dt>
              <dd className="font-semibold text-[var(--text-primary)]">{pct(model.hintDependency)}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Self-calibration</dt>
              <dd className="font-semibold capitalize text-[var(--text-primary)]">{model.calibration.label?.replace("_", " ")}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <SectionTitle hint="Accuracy segmented by question format">Question type breakdown</SectionTitle>
          <ul className="space-y-3">
            {typeStats.map(([type, s]) => (
              <li key={type}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{TYPE_LABELS[type] ?? type}</span>
                  <span className="text-[var(--text-muted)]">{s.attempts} questions</span>
                </div>
                <MasteryBar value={s.accuracy} label={`${TYPE_LABELS[type] ?? type} accuracy`} />
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <SectionTitle>Detected misconceptions</SectionTitle>
          <MisconceptionList items={snapshot.misconceptions.slice(0, 5)} />
        </Card>
      </div>

      <Card className="mt-6">
        <SectionTitle hint="Every attempt leaves an inspectable trace">Recent learner updates</SectionTitle>
        <ul className="divide-y divide-[var(--border-subtle)]">
          {attempts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="flex items-center gap-2">
                <span className={cn("h-2 w-2 rounded-full", a.isCorrect ? "bg-[var(--accent-sage)]" : "bg-[var(--accent-crimson)]")} />
                <span className="font-medium text-[var(--text-primary)]">{a.conceptName}</span>
                <Badge>{a.context}</Badge>
              </span>
              <span className="tabular-nums text-xs text-[var(--text-muted)]">
                {pct(a.masteryBefore)} → <span className="font-semibold text-[var(--text-primary)]">{pct(a.masteryAfter)}</span> · {relativeDay(a.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6 overflow-hidden p-0">
        <div className="p-5 pb-3">
          <SectionTitle>All assessed concepts</SectionTitle>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                {["Concept", "Status", "Mastery", "Confidence", "Accuracy", "Trend", "Risk", "Next review"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {started.map((c) => (
                <tr key={c.slug}>
                  <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">{c.name}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={STATUS_TONE[c.status] ?? "neutral"}>{c.status}</Badge>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{pct(c.mastery)}</td>
                  <td className="px-4 py-2.5 tabular-nums">{pct(c.confidence)}</td>
                  <td className="px-4 py-2.5 tabular-nums">{pct(c.accuracy)}</td>
                  <td className="px-4 py-2.5">
                    <TrendTag trend={c.trend} />
                  </td>
                  <td className="px-4 py-2.5 text-xs">{RISK[c.misconceptionRisk]?.label ?? "Low"}</td>
                  <td className="px-4 py-2.5 text-xs text-[var(--text-muted)]">{c.schedule ? relativeDay(c.schedule.dueAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
