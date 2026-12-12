import { TutorChat } from "@/components/student/TutorChat";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { activeAiStatus } from "@/lib/ai/provider";
import { getLocalUser } from "@/lib/localUser";
import { getLearnerSnapshot } from "@/services/learner";
import { getTodayPlan } from "@/services/plan";
import { getTutorHistory } from "@/services/tutor";

export const metadata = { title: "Grounded Tutor" };

export default async function TutorPage({ searchParams }) {
  const user = await getLocalUser();
  const params = await searchParams;
  const snapshot = await getLearnerSnapshot(user.id);
  if (!snapshot.subject) {
    return (
      <>
        <PageHeader eyebrow="Tutor" title="Ask mentiq" />
        <EmptyState
          title="No active subject"
          body="Install or select a study pack to query grounded explanations, worked examples, and notes."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }
  const [history, plan] = await Promise.all([getTutorHistory(user.id, snapshot.subject.id), getTodayPlan(user.id)]);
  const started = snapshot.concepts.filter((c) => c.attempts > 0);
  const weak = [...started].sort((a, b) => a.mastery - b.mastery).slice(0, 3);
  const live = snapshot.misconceptions.filter((m) => m.status !== "resolved").slice(0, 3);
  const focus = snapshot.conceptBySlug[snapshot.model?.currentFocusSlug];
  const aiStatus = activeAiStatus();

  const starters = [
    "What should I study today?",
    ...snapshot.concepts.slice(0, 3).map((c) => `Explain ${c.name}`),
  ];

  const serializedMessages = history.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    citations: m.citations ?? [],
    meta: m.meta ?? {},
  }));

  return (
    <>
      <PageHeader
        eyebrow="Three-level grounded tutor"
        title={`Ask mentiq · ${snapshot.subject.name}`}
        description="Adapts explanations to your learner model, grounds answers in installed packs and authorized personal notes, and cites exact local resources."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TutorChat
            initialMessages={serializedMessages}
            prefill={typeof params.q === "string" ? params.q.slice(0, 300) : undefined}
            aiStatus={aiStatus}
            concepts={snapshot.concepts.map((c) => ({ slug: c.slug, name: c.name }))}
            starters={starters}
          />
        </div>

        <aside className="space-y-4" aria-label="Tutor learner context">
          <Card>
            <SectionTitle hint="Used cleanly to personalise responses">Learner context</SectionTitle>
            {started.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                No diagnostic or practice evidence yet — responses will still retrieve syllabus explanations and worked examples.
              </p>
            ) : (
              <dl className="space-y-3 text-sm">
                {focus && (
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Current focus</dt>
                    <dd className="font-semibold text-[var(--text-primary)]">
                      {focus.name} · {Math.round(focus.mastery * 100)}%
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-[var(--text-muted)]">Weakest concepts</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {weak.map((c) => `${c.name} ${Math.round(c.mastery * 100)}%`).join(", ") || "None"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-muted)]">Active misconceptions</dt>
                  <dd className="mt-1">
                    {live.length ? (
                      <ul className="space-y-1">
                        {live.map((m) => (
                          <li key={m.code}>
                            <Badge tone="crimson">{m.name}</Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="font-semibold text-[var(--text-primary)]">None active</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-muted)]">Today&apos;s plan</dt>
                  <dd className="font-medium text-[var(--text-secondary)]">
                    {plan.items.map((i) => i.title).slice(0, 2).join("; ") || "No open tasks"}
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          <Card className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">Security &amp; citation guardrails</p>
            <p>
              All pack and uploaded note passages are isolated inside untrusted-data boundaries before inference. Citations link only to real local resources, never fabricated URLs.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
