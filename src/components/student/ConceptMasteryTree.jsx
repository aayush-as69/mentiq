import { MasteryBar, StatusPill } from "@/components/ui/Mastery";

/** Unit -> topic -> concept mastery bars with editorial tokens. */
export function ConceptMasteryTree({ concepts, chapters, compact = false }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {chapters.map((chapter) => {
        const list = concepts.filter((c) => c.chapterId === chapter.id);
        const topics = [...new Set(list.map((c) => c.topic))];
        return (
          <section key={chapter.id} aria-labelledby={`ch-${chapter.id}`} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 id={`ch-${chapter.id}`} className="font-serif text-lg font-semibold text-[var(--text-primary)]">{chapter.name}</h3>
            {topics.map((topic) => (
              <div key={topic} className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{topic}</p>
                <ul className="mt-2 space-y-3 border-l-2 border-[var(--border-subtle)] pl-4">
                  {list.filter((c) => c.topic === topic).map((c) => (
                    <li key={c.slug}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--text-primary)]">{c.name}</span>
                        {!compact && <StatusPill status={c.status} />}
                      </div>
                      <MasteryBar value={c.mastery} attempts={c.attempts} label={`${c.name} mastery`} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
