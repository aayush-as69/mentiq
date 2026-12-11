import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import * as t from "@/db/schema";
import { Markdown } from "@/components/library/Markdown";
import { OpenSubjectButton } from "@/components/library/PackControls";
import { PrintButton } from "@/components/library/PrintButton";
import { Badge, ButtonLink, Card, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { statusFor } from "@/engine/mastery";
import { STATUS } from "@/lib/format";
import { getLocalUser } from "@/lib/localUser";
import { listItems } from "@/services/notes";
import { getStudentProfile } from "@/services/students";
import { getSyllabus } from "@/services/syllabus";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const concept = (await getSyllabus()).conceptBySlug[slug];
  return { title: concept?.name ?? "Topic" };
}

function TopicLinks({ slugs, syllabus, label }) {
  const list = (slugs ?? []).map((s) => syllabus.conceptBySlug[s]).filter(Boolean);
  if (!list.length) return null;
  return (
    <p className="text-sm text-slate-600">{label}{" "}
      {list.map((c, i) => <span key={c.slug}>{i > 0 && ", "}<Link className="font-medium text-indigo-700 hover:underline" href={`/topics/${c.slug}`}>{c.name}</Link></span>)}
    </p>
  );
}

export default async function TopicPage({ params }) {
  const { slug } = await params;
  const user = await getLocalUser();
  const [syllabus, profile] = await Promise.all([getSyllabus(), getStudentProfile(user.id)]);
  const concept = syllabus.conceptBySlug[slug];
  if (!concept) notFound();
  const subject = syllabus.subjects.find((s) => s.id === concept.subjectId);
  const [resources, mine, mastery] = await Promise.all([
    db.select().from(t.resources).where(eq(t.resources.conceptId, concept.id)).orderBy(asc(t.resources.kind), asc(t.resources.position)),
    listItems(user.id, { conceptId: concept.id }),
    db.select().from(t.masteryRecords).where(and(eq(t.masteryRecords.userId, user.id), eq(t.masteryRecords.conceptId, concept.id))).limit(1),
  ]);
  const notes = resources.filter((r) => r.kind === "note");
  const links = resources.filter((r) => r.kind === "link");
  const record = mastery[0];
  const enrolment = profile?.enrolments?.find((e) => e.subjectId === concept.subjectId);
  const isOpen = profile?.subjectId === concept.subjectId;
  const questionCount = syllabus.questions.filter((q) => q.conceptId === concept.id).length;

  let practice;
  if (!questionCount) practice = null;
  else if (isOpen && enrolment?.diagnosticCompletedAt) practice = <ButtonLink href={`/practice?concept=${concept.slug}`}>Practise this topic</ButtonLink>;
  else if (isOpen) practice = <ButtonLink href="/diagnostic">Take the check-up to start practice</ButtonLink>;
  else if (enrolment) practice = <OpenSubjectButton subjectId={concept.subjectId} href={enrolment.diagnosticCompletedAt ? `/practice?concept=${concept.slug}` : "/diagnostic"} label={`Open ${subject?.name ?? "this subject"} and practise`} />;

  return (
    <>
      <PageHeader eyebrow={[subject?.name, concept.chapterName].filter(Boolean).join(" · ")} title={concept.name} description={concept.summary}
        actions={<div className="flex flex-wrap items-center gap-2 print:hidden">{practice}<PrintButton /></div>} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {(concept.keyIdeas?.length > 0 || concept.formulas?.length > 0) && (
            <Card>
              {concept.keyIdeas?.length > 0 && (<><SectionTitle>Key ideas</SectionTitle><ul className="list-disc space-y-1 pl-5 text-slate-700">{concept.keyIdeas.map((k) => <li key={k}>{k}</li>)}</ul></>)}
              {concept.formulas?.length > 0 && (<div className={concept.keyIdeas?.length ? "mt-5" : ""}><SectionTitle>Formulas and results</SectionTitle><ul className="space-y-1 font-mono text-sm text-slate-800">{concept.formulas.map((f) => <li key={f}>{f}</li>)}</ul></div>)}
            </Card>
          )}
          {notes.map((n) => (
            <Card key={n.id}>
              <SectionTitle hint="From the pack">{n.title}</SectionTitle>
              <Markdown source={n.body ?? ""} />
            </Card>
          ))}
          {!notes.length && !concept.keyIdeas?.length && <Card><p className="text-sm text-slate-500">This pack has no notes for this topic yet. Add your own from the side panel.</p></Card>}
          <div className="space-y-1">
            <TopicLinks label="Builds on:" slugs={concept.prerequisites} syllabus={syllabus} />
            <TopicLinks label="Leads to:" slugs={concept.dependents} syllabus={syllabus} />
            <TopicLinks label="Related:" slugs={concept.related} syllabus={syllabus} />
          </div>
        </div>

        <aside className="space-y-6 print:hidden">
          <Card>
            <SectionTitle>Your progress</SectionTitle>
            {record?.attempts ? <p className="text-sm text-slate-700">Mastery {Math.round(record.mastery * 100)}% after {record.attempts} answer{record.attempts === 1 ? "" : "s"} · <span className={STATUS[statusFor(record.mastery, record.attempts)]?.text}>{STATUS[statusFor(record.mastery, record.attempts)]?.label}</span></p>
              : <p className="text-sm text-slate-500">Not practised yet. {questionCount} practice question{questionCount === 1 ? "" : "s"} in the pack.</p>}
          </Card>
          <Card>
            <SectionTitle action={<Link className="text-sm font-medium text-indigo-700 hover:underline" href={`/notes?concept=${concept.slug}#add`}>Add</Link>}>Your notes</SectionTitle>
            {mine.length === 0 ? <p className="text-sm text-slate-500">Nothing of yours filed here yet. Add class notes, a PDF or a link and they&apos;ll show up on this page.</p> : (
              <ul className="space-y-2 text-sm">
                {mine.map((m) => <li key={m.id}><Badge tone={m.kind === "file" ? "amber" : m.kind === "link" ? "sky" : "indigo"}>{m.kind}</Badge> <Link className="font-medium text-slate-900 hover:text-indigo-700" href={`/notes/${m.id}`}>{m.title}</Link></li>)}
              </ul>
            )}
          </Card>
          {links.length > 0 && (
            <Card>
              <SectionTitle hint="Free material picked by the pack's author. Opens in your browser.">Read more</SectionTitle>
              <ul className="space-y-2 text-sm">
                {links.map((l) => <li key={l.id}><a className="font-medium text-indigo-700 hover:underline" href={l.url} target="_blank" rel="noopener noreferrer">{l.title}</a>{l.body && <span className="block text-slate-500">{l.body}</span>}</li>)}
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
