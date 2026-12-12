import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import * as t from "@/db/schema";
import { Markdown } from "@/components/library/Markdown";
import { OpenSubjectButton } from "@/components/library/PackControls";
import { PrintButton } from "@/components/library/PrintButton";
import { TopicWorkspace } from "@/components/library/TopicWorkspace";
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
    <p className="text-sm text-[var(--text-secondary)]">
      <span className="font-medium text-[var(--text-primary)]">{label}</span>{" "}
      {list.map((c, i) => (
        <span key={c.slug}>
          {i > 0 && ", "}
          <Link className="font-medium text-[var(--accent-forest)] hover:underline" href={`/topics/${c.slug}`}>
            {c.name}
          </Link>
        </span>
      ))}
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
  const [resources, mine, mastery, flashcards] = await Promise.all([
    db.select().from(t.resources).where(eq(t.resources.conceptId, concept.id)).orderBy(asc(t.resources.kind), asc(t.resources.position)),
    listItems(user.id, { conceptId: concept.id }),
    db.select().from(t.masteryRecords).where(and(eq(t.masteryRecords.userId, user.id), eq(t.masteryRecords.conceptId, concept.id))).limit(1),
    db.select().from(t.flashcards).where(and(eq(t.flashcards.userId, user.id), eq(t.flashcards.conceptId, concept.id))).limit(20),
  ]);

  const notes = resources.filter((r) => r.kind === "note");
  const links = resources.filter((r) => r.kind === "link");
  const record = mastery[0];
  const enrolment = profile?.enrolments?.find((e) => e.subjectId === concept.subjectId);
  const isOpen = profile?.subjectId === concept.subjectId;
  const conceptQuestions = syllabus.questions.filter((q) => q.conceptId === concept.id);
  const conceptMisconceptions = syllabus.misconceptions.filter((m) => m.conceptId === concept.id);

  let practice;
  if (!conceptQuestions.length) practice = null;
  else if (isOpen) practice = <ButtonLink href={`/practice?concept=${concept.slug}`}>Practise this topic</ButtonLink>;
  else if (enrolment) {
    practice = (
      <OpenSubjectButton
        subjectId={concept.subjectId}
        href={`/practice?concept=${concept.slug}`}
        label={`Open ${subject?.name ?? "subject"} & practise`}
      />
    );
  }

  const leftContent = (
    <>
      {(concept.learningObjectives?.length > 0 || concept.keyIdeas?.length > 0 || concept.formulas?.length > 0) && (
        <Card>
          {concept.learningObjectives?.length > 0 && (
            <div className="mb-4">
              <SectionTitle>Learning objectives</SectionTitle>
              <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--text-secondary)]">
                {concept.learningObjectives.map((obj) => (
                  <li key={obj}>{obj}</li>
                ))}
              </ul>
            </div>
          )}
          {concept.keyIdeas?.length > 0 && (
            <>
              <SectionTitle>Key ideas</SectionTitle>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {concept.keyIdeas.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </>
          )}
          {concept.formulas?.length > 0 && (
            <div className={concept.keyIdeas?.length ? "mt-5 border-t border-[var(--border-subtle)] pt-4" : ""}>
              <SectionTitle>Formulas & relations</SectionTitle>
              <ul className="space-y-1.5 font-mono text-xs text-[var(--text-primary)]">
                {concept.formulas.map((f) => (
                  <li key={f} className="rounded-md bg-[var(--bg-paper)] px-3 py-1.5">
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {notes.map((n) => (
        <Card key={n.id}>
          <SectionTitle hint="Study pack reference">{n.title}</SectionTitle>
          <Markdown source={n.body ?? ""} />
        </Card>
      ))}

      {!notes.length && !concept.keyIdeas?.length && (
        <Card>
          <p className="text-sm text-[var(--text-muted)]">No study pack notes for this topic yet. Switch to Split: Notes + Scratchpad to write your own.</p>
        </Card>
      )}

      {conceptQuestions.slice(0, 3).length > 0 && (
        <Card>
          <SectionTitle
            hint="Preview problems with worked explanations"
            action={<Link href={`/practice?concept=${concept.slug}`} className="text-xs font-medium text-[var(--accent-forest)] hover:underline">Practise all ({conceptQuestions.length}) →</Link>}
          >
            Worked examples & sample problems
          </SectionTitle>
          <div className="space-y-3">
            {conceptQuestions.slice(0, 2).map((q) => (
              <details key={q.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3.5 text-sm">
                <summary className="cursor-pointer font-medium text-[var(--text-primary)]">{q.prompt}</summary>
                <div className="mt-2.5 border-t border-[var(--border-subtle)] pt-2 text-[var(--text-secondary)]">
                  <p><strong>Answer:</strong> {q.correctAnswer}{q.unit ? ` ${q.unit}` : ""}</p>
                  <p className="mt-1">{q.explanation}</p>
                </div>
              </details>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <TopicLinks label="Prerequisites:" slugs={concept.prerequisites} syllabus={syllabus} />
        <TopicLinks label="Unlocks:" slugs={concept.dependents} syllabus={syllabus} />
        <TopicLinks label="Related topics:" slugs={concept.related} syllabus={syllabus} />
      </div>
    </>
  );

  const rightSidebar = (
    <>
      <Card>
        <SectionTitle>Assessment status</SectionTitle>
        {record?.attempts ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Estimated mastery {Math.round(record.mastery * 100)}% after {record.attempts} assessment{record.attempts === 1 ? "" : "s"} ·{" "}
            <span className={STATUS[statusFor(record.mastery, record.attempts)]?.text}>
              {STATUS[statusFor(record.mastery, record.attempts)]?.label}
            </span>
          </p>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">
            Not assessed yet ({conceptQuestions.length} question{conceptQuestions.length === 1 ? "" : "s"} available). Reading notes does not alter mastery.
          </p>
        )}
      </Card>

      <Card>
        <SectionTitle action={<Link className="text-xs font-medium text-[var(--accent-forest)] hover:underline" href={`/notes?concept=${concept.slug}#add`}>Add</Link>}>
          Personal notes & files ({mine.length})
        </SectionTitle>
        {mine.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No personal items linked to this topic yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {mine.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <Link className="truncate font-medium text-[var(--text-primary)] hover:underline" href={`/notes/${m.id}`}>
                  {m.title}
                </Link>
                <Badge tone={m.kind === "file" ? "amber" : m.kind === "link" ? "sky" : "emerald"}>{m.kind}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {conceptMisconceptions.length > 0 && (
        <Card>
          <SectionTitle>Common misconceptions</SectionTitle>
          <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
            {conceptMisconceptions.map((m) => (
              <li key={m.code} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5">
                <p className="font-semibold text-[var(--text-primary)]">{m.name}</p>
                <p className="mt-1">{m.correctModel}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {links.length > 0 && (
        <Card>
          <SectionTitle hint="External links open in browser when online">External resources</SectionTitle>
          <ul className="space-y-2 text-sm">
            {links.map((l) => (
              <li key={l.id}>
                <a className="font-medium text-[var(--accent-forest)] hover:underline" href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.title} ↗
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );

  function detectToolkitModule(conceptSlug, subjectSlug) {
    const slug = String(conceptSlug || "").toLowerCase();
    const subj = String(subjectSlug || "").toLowerCase();
    if (subj.includes("operating-systems") || slug.startsWith("os-")) {
      if (slug.includes("sched") || slug.includes("cpu") || slug.includes("page") || slug.includes("virtual")) return "os";
      return null;
    }
    if (subj.includes("computer-networks") || slug.startsWith("cn-")) {
      if (slug.includes("ipv4") || slug.includes("cidr") || slug.includes("nat") || slug.includes("rout")) return "network";
      return null;
    }
    if (subj.includes("machine-learning") || slug.startsWith("ml-")) {
      return "ml";
    }
    if (subj.includes("control-systems") || slug.startsWith("cs-")) {
      if (slug.includes("routh") || slug.includes("step") || slug.includes("pid") || slug.includes("stabil")) return "stem";
      return null;
    }
    if (subj.includes("class12-chemistry") || slug.startsWith("c12-")) {
      return "stem";
    }
    if (subj.includes("class12-biology") || slug.startsWith("b12-")) {
      if (slug.includes("mendel") || slug.includes("hardy") || slug.includes("linkage")) return "stem";
      return null;
    }
    if (subj.includes("digital-signal-processing") || slug.startsWith("dsp-")) {
      return "signals";
    }
    if (subj.includes("signals-systems") || slug.startsWith("ss-")) {
      if (slug.includes("fourier") || slug.includes("dft") || slug.includes("bode") || slug.includes("sampl") || slug.includes("filter")) return "signals";
      return null;
    }
    if (subj.includes("engineering-mathematics") || subj.includes("numerical") || slug.startsWith("em-") || slug.startsWith("nm-")) {
      if (slug.includes("root") || slug.includes("bisect") || slug.includes("newton") || slug.includes("integr") || slug.includes("taylor")) return "numerical";
      return null;
    }
    if (subj.includes("computer-architecture") || slug.startsWith("coa-")) {
      if (slug.includes("boolean") || slug.includes("alu")) return "boolean";
      return null;
    }
    if (subj.includes("dbms") || slug.startsWith("dbms-")) {
      if (slug.includes("sql") || slug.includes("nested") || slug.includes("relational")) return "sql";
      return null;
    }
    if (subj.includes("discrete") || slug.startsWith("dm-")) {
      if (slug.includes("boolean") || slug.includes("logic")) return "boolean";
      return null;
    }
    if (!subj.includes("data-structures") && !slug.startsWith("ds-")) return null;
    if (slug.includes("hash")) return "hashing";
    if (slug.includes("sort")) return "sorting";
    if (slug.includes("search")) return "searching";
    if (slug.includes("bfs") || slug.includes("dfs") || slug.includes("graph")) return "graph";
    if (slug.includes("heap")) return "heap";
    if (slug.includes("travers")) return "traversals";
    if (slug.includes("bst") || slug.includes("avl") || slug.includes("tree")) return "bst";
    if (slug.includes("queue")) return "queue";
    if (slug.includes("stack")) return "stack";
    if (slug.includes("linked")) return "linked-list";
    return "array";
  }

  const toolkitModule = detectToolkitModule(concept.slug, subject?.slug);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={[subject?.name, concept.chapterName].filter(Boolean).join(" · ")}
        title={concept.name}
        description={concept.summary}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {practice}
            {toolkitModule && (
              <ButtonLink href={`/toolkit?module=${toolkitModule}`} variant="secondary">
                Open algorithm lab →
              </ButtonLink>
            )}
            <PrintButton />
          </div>
        }
      />

      <TopicWorkspace
        conceptSlug={concept.slug}
        subjectId={concept.subjectId}
        conceptName={concept.name}
        sampleQuestionCount={conceptQuestions.length}
        flashcards={flashcards}
        misconceptions={conceptMisconceptions.map((m) => ({ code: m.code, name: m.name, correctModel: m.correctModel }))}
        leftContent={leftContent}
        rightSidebar={rightSidebar}
      />
    </div>
  );
}
