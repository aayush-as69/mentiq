import Link from "next/link";
import { NoteComposer } from "@/components/library/NoteForm";
import { Badge, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { relativeDay } from "@/lib/format";
import { getLocalUser } from "@/lib/localUser";
import { markdownToText } from "@/lib/markdown";
import { formatBytes, subjectsWithTopics } from "@/lib/shelf";
import { listItems, listTags, searchEverything } from "@/services/notes";
import { getStudentProfile } from "@/services/students";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "My notes" };

const KIND_LABEL = { note: "Note", file: "File", link: "Link" };
const one = (v) => (Array.isArray(v) ? v[0] : v);

function hrefWith(current, change) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...change })) if (v) params.set(k, v);
  const s = params.toString();
  return s ? `/notes?${s}` : "/notes";
}

function ItemRow({ item }) {
  const preview = item.kind === "note" ? markdownToText(item.body ?? "").slice(0, 160) : item.kind === "link" ? item.url : [item.fileName, formatBytes(item.size)].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={item.kind === "file" ? "amber" : item.kind === "link" ? "sky" : "indigo"}>{KIND_LABEL[item.kind]}</Badge>
          <Link href={`/notes/${item.id}`} className="font-medium text-slate-900 hover:text-indigo-700">{item.title}</Link>
        </div>
        {preview && <p className="mt-1 truncate text-sm text-slate-500">{preview}</p>}
        <p className="mt-1 text-xs text-slate-500">
          {[item.subjectName, item.conceptName, relativeDay(item.updatedAt)].filter(Boolean).join(" · ")}
          {(item.tags ?? []).map((tag) => <span key={tag} className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">#{tag}</span>)}
        </p>
      </div>
      <div className="flex shrink-0 gap-2 text-sm">
        {item.kind === "file" && item.viewable && <a className="font-medium text-indigo-700 hover:underline" href={`/api/notes/${item.id}/file`} target="_blank" rel="noopener">Open</a>}
        {item.kind === "file" && <a className="font-medium text-indigo-700 hover:underline" href={`/api/notes/${item.id}/file?download=1`}>Download</a>}
        {item.kind === "link" && <a className="font-medium text-indigo-700 hover:underline" href={item.url} target="_blank" rel="noopener noreferrer">Visit</a>}
        <Link className="font-medium text-slate-600 hover:underline" href={`/notes/${item.id}`}>{item.kind === "note" ? "Read" : "Edit"}</Link>
      </div>
    </li>
  );
}

export default async function NotesPage({ searchParams }) {
  const sp = await searchParams;
  const q = String(one(sp.q) ?? "").slice(0, 100);
  const kind = ["note", "file", "link"].includes(one(sp.kind)) ? one(sp.kind) : "";
  const tag = String(one(sp.tag) ?? "").slice(0, 30);
  const subjectParam = Number(one(sp.subject)) || 0;
  const conceptParam = String(one(sp.concept) ?? "");

  const user = await getLocalUser();
  const [profile, syllabus, subjects, tags] = await Promise.all([getStudentProfile(user.id), getSyllabus(), subjectsWithTopics(), listTags(user.id)]);
  const concept = syllabus.conceptBySlug[conceptParam] ?? null;
  const subjectId = concept?.subjectId ?? (subjects.some((s) => s.id === subjectParam) ? subjectParam : 0);
  const current = { q, kind, tag, subject: subjectId || "", concept: concept?.slug ?? "" };

  const [items, found] = await Promise.all([
    listItems(user.id, { q: q || undefined, kind: kind || undefined, tag: tag || undefined, subjectId: subjectId || undefined, conceptId: concept?.id }),
    q.length >= 2 ? searchEverything(user.id, q) : null,
  ]);
  const filtered = Boolean(q || kind || tag || subjectId || concept);

  return (
    <>
      <PageHeader eyebrow="My notes" title="Your notes, files and links"
        description="Keep your college or school notes here next to your packs: type notes, add PDFs and photos of handwritten pages, and save useful links. File them under a subject and topic and they show up on that topic's page." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <form action="/notes" className="flex flex-wrap gap-2" role="search">
            <input type="search" name="q" defaultValue={q} placeholder="Search your notes and your packs" aria-label="Search"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            {subjectId ? <input type="hidden" name="subject" value={subjectId} /> : null}
            {kind && <input type="hidden" name="kind" value={kind} />}
            {tag && <input type="hidden" name="tag" value={tag} />}
            <button className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">Search</button>
          </form>

          <div className="flex flex-wrap gap-2 text-sm" aria-label="Filters">
            <Link href={hrefWith(current, { subject: "", concept: "" })} className={!subjectId ? "rounded-full bg-indigo-600 px-3 py-1 text-white" : "rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200"}>All subjects</Link>
            {subjects.map((s) => (
              <Link key={s.id} href={hrefWith(current, { subject: s.id, concept: "" })} className={subjectId === s.id ? "rounded-full bg-indigo-600 px-3 py-1 text-white" : "rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200"}>{s.name}</Link>
            ))}
            <span className="mx-1 text-slate-300">|</span>
            {[["", "Everything"], ["note", "Notes"], ["file", "Files"], ["link", "Links"]].map(([value, label]) => (
              <Link key={label} href={hrefWith(current, { kind: value })} className={kind === value ? "rounded-full bg-slate-800 px-3 py-1 text-white" : "rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200"}>{label}</Link>
            ))}
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs">
              {tags.slice(0, 20).map(({ tag: t, n }) => (
                <Link key={t} href={hrefWith(current, { tag: tag === t ? "" : t })} className={tag === t ? "rounded bg-indigo-100 px-2 py-1 font-medium text-indigo-800" : "rounded bg-slate-100 px-2 py-1 text-slate-600 hover:bg-slate-200"}>#{t} <span className="text-slate-400">{n}</span></Link>
              ))}
            </div>
          )}
          {concept && <p className="text-sm text-slate-600">Showing items filed under <Link className="font-medium text-indigo-700 hover:underline" href={`/topics/${concept.slug}`}>{concept.name}</Link>. <Link className="text-slate-500 underline" href={hrefWith(current, { concept: "" })}>Show the whole subject</Link></p>}

          <Card>
            <SectionTitle>{filtered ? `${items.length} matching item${items.length === 1 ? "" : "s"}` : "Everything you've added"}</SectionTitle>
            {items.length === 0 ? (
              <EmptyState icon="✎" title={filtered ? "Nothing matches" : "Nothing here yet"}
                body={filtered ? "Try other words or clear a filter." : "Add your first note, file or link with the form on this page. A good start is this week's class notes."}
                action={filtered ? <Link className="text-sm font-medium text-indigo-700 hover:underline" href="/notes">Clear filters</Link> : null} />
            ) : <ul>{items.map((item) => <ItemRow key={item.id} item={item} />)}</ul>}
          </Card>

          {found && (found.topics.length > 0 || found.packNotes.length > 0) && (
            <Card>
              <SectionTitle hint="Matches from the packs you've installed.">In your packs</SectionTitle>
              <ul className="space-y-2 text-sm">
                {found.topics.map((c) => (
                  <li key={`t-${c.slug}`}><Badge tone="emerald">Topic</Badge> <Link className="font-medium text-slate-900 hover:text-indigo-700" href={`/topics/${c.slug}`}>{c.name}</Link> <span className="text-slate-500">· {c.subjectName}</span></li>
                ))}
                {found.packNotes.map((r) => (
                  <li key={`r-${r.id}`}>
                    <Badge tone={r.kind === "link" ? "sky" : "slate"}>{r.kind === "link" ? "Pack link" : "Pack note"}</Badge>{" "}
                    {r.kind === "link" ? <a className="font-medium text-slate-900 hover:text-indigo-700" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                      : <Link className="font-medium text-slate-900 hover:text-indigo-700" href={r.conceptSlug ? `/topics/${r.conceptSlug}` : `/library`}>{r.title}</Link>}
                    <span className="text-slate-500"> · {[r.subjectName, r.conceptName].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside>
          <Card id="add">
            <SectionTitle>Add to your notes</SectionTitle>
            <NoteComposer subjects={subjects} defaultSubjectId={subjectId || profile?.subjectId || ""} defaultConcept={concept?.slug ?? ""} />
          </Card>
        </aside>
      </div>
    </>
  );
}
