import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { Markdown } from "@/components/library/Markdown";
import { PrintButton } from "@/components/library/PrintButton";
import { Card, PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getPackResources } from "@/services/packs";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Study notes" };

/** Every note and link in a pack on one page, in syllabus order, ready to read or print. */
export default async function PackNotesPage({ params }) {
  await getLocalUser();
  const { packId } = await params;
  if (!/^[a-z0-9][a-z0-9-]{1,58}$/.test(packId)) notFound();
  const [pack] = await db.select({ subjectId: t.installedPacks.subjectId, name: t.installedPacks.name, version: t.installedPacks.version }).from(t.installedPacks).where(eq(t.installedPacks.packId, packId)).limit(1);
  if (!pack) notFound();
  const [syllabus, resources] = await Promise.all([getSyllabus(pack.subjectId), getPackResources(pack.subjectId)]);
  const notes = resources.filter((r) => r.kind === "note");
  const links = resources.filter((r) => r.kind === "link");
  const general = notes.filter((n) => !n.conceptId);

  return (
    <>
      <PageHeader eyebrow="Study notes" title={pack.name} description="Short notes for each topic, in syllabus order. Use Print to save them as a PDF for offline revision."
        actions={<PrintButton />} />
      <div className="space-y-6 print:space-y-4">
        {general.map((n) => <Card key={n.id}><h2 className="font-display text-xl font-semibold">{n.title}</h2><Markdown source={n.body} className="mt-3" /></Card>)}
        {syllabus.chapters.map((chapter) => (
          <section key={chapter.id} className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-slate-900">{chapter.name}</h2>
            {chapter.concepts.map((c) => {
              const own = notes.filter((n) => n.conceptId === c.id);
              const refs = links.filter((l) => l.conceptId === c.id);
              return (
                <Card key={c.id} className="break-inside-avoid">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold"><Link href={`/topics/${c.slug}`} className="hover:text-indigo-700">{c.name}</Link></h3>
                  </div>
                  <p className="mt-1 text-slate-700">{c.summary}</p>
                  {c.formulas?.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{c.formulas.map((f) => <li key={f} className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-sm text-slate-800">{f}</li>)}</ul>}
                  {own.map((n) => <Markdown key={n.id} source={n.body} className="mt-3" />)}
                  {!own.length && c.keyIdeas?.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-700">{c.keyIdeas.map((k) => <li key={k}>{k}</li>)}</ul>}
                  {refs.length > 0 && <p className="mt-3 text-sm text-slate-600">Read more: {refs.map((l, i) => <span key={l.id}>{i ? " · " : ""}<a href={l.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">{l.title}</a></span>)}</p>}
                </Card>
              );
            })}
          </section>
        ))}
        {links.filter((l) => !l.conceptId).length > 0 && (
          <Card>
            <h2 className="font-display text-lg font-semibold">Free material for the whole subject</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">{links.filter((l) => !l.conceptId).map((l) => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">{l.title}</a></li>)}</ul>
          </Card>
        )}
        <p className="text-xs text-slate-500">{pack.name} v{pack.version}. Links open outside Mentiq.</p>
      </div>
    </>
  );
}
