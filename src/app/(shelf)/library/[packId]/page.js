import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { Markdown } from "@/components/library/Markdown";
import { InstallButton } from "@/components/library/PackControls";
import { PrintButton } from "@/components/library/PrintButton";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { audienceLabel } from "@/packs/audience";
import { readBundledPack } from "@/packs/install";
import { getPackResources } from "@/services/packs";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Pack Details" };

export default async function PackDetailPage({ params }) {
  await getLocalUser();
  const { packId } = await params;
  if (!/^[a-z0-9][a-z0-9-]{1,58}$/.test(packId)) notFound();

  const [installed] = await db
    .select()
    .from(t.installedPacks)
    .where(eq(t.installedPacks.packId, packId))
    .limit(1);

  if (!installed) {
    // Allow previewing uninstalled bundled packs cleanly!
    let bundled;
    try {
      bundled = readBundledPack(packId);
    } catch {
      notFound();
    }
    const p = bundled.pack;
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={`Preview · ${p.reviewStatus ?? "official"} pack`}
          title={`${p.name} (v${p.version})`}
          description={p.description}
          actions={<InstallButton packId={p.id} label="Install pack" />}
        />
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><p className="text-xs text-[var(--text-muted)]">Units</p><p className="font-display text-2xl font-semibold">{p.chapters.length}</p></Card>
          <Card><p className="text-xs text-[var(--text-muted)]">Concepts</p><p className="font-display text-2xl font-semibold">{p.concepts.length}</p></Card>
          <Card><p className="text-xs text-[var(--text-muted)]">Questions</p><p className="font-display text-2xl font-semibold">{p.questions.length}</p></Card>
          <Card><p className="text-xs text-[var(--text-muted)]">Flashcards</p><p className="font-display text-2xl font-semibold">{(p.flashcards ?? []).length}</p></Card>
        </div>
        <Card>
          <SectionTitle>Metadata & Provenance</SectionTitle>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-[var(--text-muted)]">Target audience</dt><dd className="font-medium">{audienceLabel(p.audience) || p.subject.curriculum}</dd></div>
            <div><dt className="text-[var(--text-muted)]">Author & Licence</dt><dd className="font-medium">{p.author} · {p.licence}</dd></div>
            <div><dt className="text-[var(--text-muted)]">Mock Exam Template</dt><dd className="font-medium">{p.exam.title} ({p.exam.questionCount} Qs · {p.exam.durationMinutes} min)</dd></div>
            <div><dt className="text-[var(--text-muted)]">SHA-256</dt><dd className="truncate font-mono text-xs">{bundled.checksum}</dd></div>
          </dl>
        </Card>
        <Card>
          <SectionTitle>Syllabus preview</SectionTitle>
          <div className="space-y-4">
            {p.chapters.map((ch) => (
              <div key={ch.slug}>
                <h3 className="font-display text-base font-semibold">{ch.name}</h3>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {p.concepts.filter((c) => c.chapter === ch.slug).map((c) => (
                    <Badge key={c.slug}>{c.name}</Badge>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  const [syllabus, resources] = await Promise.all([getSyllabus(installed.subjectId), getPackResources(installed.subjectId)]);
  const notes = resources.filter((r) => r.kind === "note");
  const links = resources.filter((r) => r.kind === "link");
  const general = notes.filter((n) => !n.conceptId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Study notes · ${installed.reviewStatus || "official"}`}
        title={`${installed.name} (v${installed.version})`}
        description="Complete syllabus notes and reference links in curriculum order. Print cleanly for offline revision."
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            {syllabus.subject && (
              <Link href={`/subjects/${syllabus.subject.slug}`} className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium">
                Open Subject Workspace
              </Link>
            )}
            <PrintButton />
          </div>
        }
      />
      <div className="space-y-6 print:space-y-4">
        {general.map((n) => (
          <Card key={n.id}>
            <h2 className="font-display text-xl font-semibold">{n.title}</h2>
            <Markdown source={n.body} className="mt-3" />
          </Card>
        ))}
        {syllabus.chapters.map((chapter) => (
          <section key={chapter.id} className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{chapter.name}</h2>
            {chapter.concepts.map((c) => {
              const own = notes.filter((n) => n.conceptId === c.id);
              const refs = links.filter((l) => l.conceptId === c.id);
              return (
                <Card key={c.id} className="break-inside-avoid">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold">
                      <Link href={`/topics/${c.slug}`} className="hover:underline">
                        {c.name}
                      </Link>
                    </h3>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">{c.summary}</p>
                  {c.formulas?.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {c.formulas.map((f) => (
                        <li key={f} className="rounded bg-[var(--bg-subtle)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]">
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                  {own.map((n) => (
                    <Markdown key={n.id} source={n.body} className="mt-3" />
                  ))}
                  {!own.length && c.keyIdeas?.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[var(--text-secondary)]">
                      {c.keyIdeas.map((k) => (
                        <li key={k}>{k}</li>
                      ))}
                    </ul>
                  )}
                  {refs.length > 0 && (
                    <p className="mt-3 text-xs text-[var(--text-muted)]">
                      Read more:{" "}
                      {refs.map((l, i) => (
                        <span key={l.id}>
                          {i ? " · " : ""}
                          <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-forest)] underline">
                            {l.title}
                          </a>
                        </span>
                      ))}
                    </p>
                  )}
                </Card>
              );
            })}
          </section>
        ))}
        <p className="text-xs text-[var(--text-muted)]">
          {installed.name} v{installed.version} · Author: {installed.author} · {installed.licence} licence.
        </p>
      </div>
    </div>
  );
}
