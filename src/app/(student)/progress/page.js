import { Badge, ButtonLink, Card, EmptyState, Notice, PageHeader, SectionTitle, Stat } from "@/components/ui/primitives";
import { ChartLegend, LineChart, MiniBars } from "@/components/ui/Charts";
import { MasteryBar } from "@/components/ui/Mastery";
import { getLocalUser } from "@/lib/localUser";
import { pct } from "@/lib/format";
import { getProgressAnalytics } from "@/services/analytics";
import { getGamification } from "@/services/gamification";

export const metadata = { title: "Insights & Analytics" };

export default async function ProgressPage() {
  const user = await getLocalUser();
  const [a, game] = await Promise.all([getProgressAnalytics(user.id), getGamification(user.id)]);

  if (!a || a.totalAttempts === 0) {
    return (
      <>
        <PageHeader eyebrow="Insights" title="Evidence-based learning analytics" />
        <EmptyState
          title="No assessment evidence yet"
          body="Complete a diagnostic or answer practice questions to unlock concept mastery, accuracy, difficulty progression, and retention metrics."
          action={<ButtonLink href="/practice">Start practising</ButtonLink>}
        />
      </>
    );
  }

  const tone = { emerald: "sage", sky: "sky", amber: "ochre", slate: "neutral" }[a.verdict.tone] ?? "neutral";
  return (
    <>
      <PageHeader
        eyebrow="Insights & Analytics"
        title="Is understanding actually improving?"
        description="Derived exclusively from real local assessment attempts, spaced recall checks, and mistake resolutions — never passive page time."
      />
      <Notice tone={tone} title={a.verdict.label}>
        {a.verdict.body}
      </Notice>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active study streak" value={`${a.streak} days`} tone="ochre" />
        <Stat label="Weekly assessed time" value={`${a.weeklyMinutes} min`} />
        <Stat
          label="Spaced recall success"
          value={a.retention.recallRate === null ? "—" : pct(a.retention.recallRate)}
          sub={`${a.retention.recallSamples} review attempts`}
          tone="sage"
        />
        <Stat
          label="Estimated retention"
          value={a.retention.average === null ? "—" : pct(a.retention.average)}
          sub="forgetting-curve estimate"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle>Mastery over time</SectionTitle>
          <LineChart
            series={[{ name: "Overall mastery", color: "#203D36", points: a.masteryOverTime.map((p) => ({ label: p.date, value: p.mastery })) }]}
            ariaLabel="Mastery over time"
          />
        </Card>
        <Card>
          <SectionTitle>Accuracy over time</SectionTitle>
          <LineChart
            series={[{ name: "Accuracy", color: "#648B72", points: a.accuracyOverTime.map((p) => ({ label: p.date, value: p.accuracy })) }]}
            ariaLabel="Accuracy over time"
          />
        </Card>
        <Card>
          <SectionTitle hint="Average difficulty tier (1 = easy, 4 = advanced)">Difficulty progression</SectionTitle>
          <LineChart
            series={[{ name: "Difficulty", color: "#C2A064", points: a.difficultyProgression.map((p) => ({ label: p.date, value: p.difficulty })) }]}
            max={4}
            percent={false}
            ariaLabel="Difficulty progression"
          />
        </Card>
        <Card>
          <SectionTitle hint="Concepts reaching >=80% strong mastery">Strong concepts over time</SectionTitle>
          <LineChart
            series={[{ name: "Strong concepts", color: "#3b82f6", points: a.masteryOverTime.map((p) => ({ label: p.date, value: p.mastered })) }]}
            max={Math.max(5, ...a.masteryOverTime.map((p) => p.mastered))}
            percent={false}
            ariaLabel="Strong concepts over time"
          />
          <ChartLegend items={[{ name: "Strong concepts", color: "#3b82f6" }]} />
        </Card>
        <Card>
          <SectionTitle hint="Questions completed across the last 14 active days">Attempt cadence</SectionTitle>
          <MiniBars data={a.daily} valueKey="attempts" />
        </Card>
        <Card>
          <SectionTitle>Misconception resolution</SectionTitle>
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-crimson-soft)] p-3">
              <dt className="text-xs text-[var(--accent-crimson)]">Active</dt>
              <dd className="font-serif text-2xl font-semibold text-[var(--accent-crimson)]">{a.misconceptions.active}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-ochre-soft)] p-3">
              <dt className="text-xs text-[var(--text-primary)]">Improving</dt>
              <dd className="font-serif text-2xl font-semibold text-[var(--text-primary)]">{a.misconceptions.improving}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-sage-soft)] p-3">
              <dt className="text-xs text-[var(--accent-forest)]">Resolved</dt>
              <dd className="font-serif text-2xl font-semibold text-[var(--accent-forest)]">{a.misconceptions.resolved}</dd>
            </div>
          </dl>
          {a.misconceptions.resolutionRate !== null && (
            <div className="mt-4">
              <p className="mb-1 text-xs text-[var(--text-secondary)]">Resolution rate</p>
              <MasteryBar value={a.misconceptions.resolutionRate} label="Misconception resolution rate" />
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <SectionTitle hint="Private local milestones for weekly target consistency">Academic milestones</SectionTitle>
        <div className="mb-5">
          <p className="mb-1 text-xs text-[var(--text-secondary)]">
            Weekly goal: {game.weekly.done} / {game.weekly.goal} questions
          </p>
          <MasteryBar value={game.weekly.ratio} label="Weekly goal progress" />
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {game.badges.map((b) => (
            <li
              key={b.code}
              className={`rounded-lg border p-3 ${b.earned ? "border-[var(--accent-ochre)] bg-[var(--accent-ochre-soft)]" : "border-[var(--border-subtle)] bg-[var(--bg-paper)] opacity-70"}`}
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <span aria-hidden>{b.earned ? "★" : "☆"}</span>
                {b.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{b.description}</p>
              {b.earned ? (
                <Badge tone="ochre" className="mt-2">
                  Earned
                </Badge>
              ) : (
                <span className="mt-2 block text-xs text-[var(--text-muted)]">Not yet reached</span>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
