import Link from "next/link";
import { NoteComposer, TrashItemActions } from "@/components/library/NoteForm";
import { Badge, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { relativeDay } from "@/lib/format";
import { getLocalUser } from "@/lib/localUser";
import { markdownToText } from "@/lib/markdown";
import { formatBytes, subjectsWithTopics } from "@/lib/shelf";
import { listCollections, listItems, listTags, searchEverything } from "@/services/notes";
import { getStudentProfile } from "@/services/students";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Knowledge Workspace" };

const KIND_LABEL = { note: "Note", file: "File", link: "Link" };
const one = (v) => (Array.isArray(v) ? v[0] : v);

function hrefWith(current, change) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...change })) if (v) params.set(k, v);
  const s = params.toString();
  return s ? `/notes?${s}` : "/notes";
}

function ItemRow({ item, trashed = false }) {
  const preview =
    item.kind === "note"
      ? markdownToText(item.body ?? "").slice(0, 150)
      : item.kind === "link"
        ? item.url
        : [item.fileName, formatBytes(item.size), item.ocrRequired ? "OCR required for text search" : null].filter(Boolean).join(" · ");

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={item.kind === "file" ? "amber" : item.kind === "link" ? "sky" : "emerald"}>{KIND_LABEL[item.kind]}</Badge>
          {item.isBookmarked && <Badge tone="forest">Bookmarked</Badge>}
          {item.collection && <Badge>{item.collection}</Badge>}
          {trashed ? (
            <span className="font-medium text-[var(--text-primary)]">{item.title}</span>
          ) : (
            <Link href={`/notes/${item.id}`} className="font-medium text-[var(--text-primary)] hover:underline">
              {item.title}
            </Link>
          )}
        </div>
        {preview && <p className="mt-1 truncate text-xs text-[var(--text-muted)]">{preview}</p>}
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {[item.subjectName, item.conceptName, relativeDay(item.updatedAt)].filter(Boolean).join(" · ")}
          {(item.tags ?? []).map((tag) => (
            <span key={tag} className="ml-2 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5">
              #{tag}
            </span>
          ))}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-xs">
        {trashed ? (
          <TrashItemActions itemId={item.id} />
        ) : (
          <>
            {item.kind === "file" && item.viewable && (
              <Link className="font-medium text-[var(--accent-forest)] hover:underline" href={`/notes/${item.id}`}>
                Read
              </Link>
            )}
            {item.kind === "file" && (
              <a className="font-medium text-[var(--accent-forest)] hover:underline" href={`/api/notes/${item.id}/file?download=1`}>
                Download
              </a>
            )}
            {item.kind === "link" && (
              <a className="font-medium text-[var(--accent-forest)] hover:underline" href={item.url} target="_blank" rel="noopener noreferrer">
                Visit ↗
              </a>
            )}
            <Link className="font-medium text-[var(--text-secondary)] hover:underline" href={`/notes/${item.id}`}>
              {item.kind === "note" ? "Open" : "Edit"}
            </Link>
          </>
        )}
      </div>
    </li>
  );
}

export default async function NotesPage({ searchParams }) {
  const sp = await searchParams;
  const q = String(one(sp.q) ?? "").slice(0, 100);
  const kind = ["note", "file", "link"].includes(one(sp.kind)) ? one(sp.kind) : "";
  const tag = String(one(sp.tag) ?? "").slice(0, 30);
  const collection = String(one(sp.collection) ?? "").slice(0, 80);
  const bookmarked = one(sp.bookmarked) === "1";
  const trashed = one(sp.trashed) === "1";
  const subjectParam = Number(one(sp.subject)) || 0;
  const conceptParam = String(one(sp.concept) ?? "");

  const user = await getLocalUser();
  const [profile, syllabus, subjects, tags, collections] = await Promise.all([
    getStudentProfile(user.id),
    getSyllabus(),
    subjectsWithTopics(),
    listTags(user.id),
    listCollections(user.id),
  ]);
  const concept = syllabus.conceptBySlug[conceptParam] ?? null;
  const subjectId = concept?.subjectId ?? (subjects.some((s) => s.id === subjectParam) ? subjectParam : 0);
  const current = { q, kind, tag, collection, bookmarked: bookmarked ? "1" : "", trashed: trashed ? "1" : "", subject: subjectId || "", concept: concept?.slug ?? "" };

  const [items, found] = await Promise.all([
    listItems(user.id, {
      q: q || undefined,
      kind: kind || undefined,
      tag: tag || undefined,
      collection: collection || undefined,
      bookmarked,
      trashed,
      subjectId: subjectId || undefined,
      conceptId: concept?.id,
    }),
    !trashed && q.length >= 2 ? searchEverything(user.id, q) : null,
  ]);
  const filtered = Boolean(q || kind || tag || collection || bookmarked || subjectId || concept);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Knowledge Workspace"
        title="Notes, documents & links"
        description="Local Markdown notes with math and [[backlinks]], imported PDFs and files up to 25 MB, collections, version history, and recoverable trash."
        actions={
          <div className="flex gap-2 text-xs">
            <Link
              href={hrefWith(current, { trashed: trashed ? "" : "1" })}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              {trashed ? "← Back to active Knowledge" : "View Trash"}
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <form action="/notes" className="flex flex-wrap gap-2" role="search">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search notes, extracted PDF text, tags, and pack notes…"
              aria-label="Search Knowledge"
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
            {subjectId ? <input type="hidden" name="subject" value={subjectId} /> : null}
            {kind && <input type="hidden" name="kind" value={kind} />}
            {tag && <input type="hidden" name="tag" value={tag} />}
            <button className="rounded-lg bg-[var(--accent-forest)] px-4 py-2 text-xs font-medium text-[var(--accent-forest-fg)]">
              Search
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5 text-xs" aria-label="Filters">
            <Link
              href={hrefWith(current, { subject: "", concept: "" })}
              className={!subjectId ? "rounded-full bg-[var(--accent-forest)] px-3 py-1 text-[var(--accent-forest-fg)]" : "rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[var(--text-secondary)]"}
            >
              All subjects
            </Link>
            {subjects.map((s) => (
              <Link
                key={s.id}
                href={hrefWith(current, { subject: s.id, concept: "" })}
                className={subjectId === s.id ? "rounded-full bg-[var(--accent-forest)] px-3 py-1 text-[var(--accent-forest-fg)]" : "rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[var(--text-secondary)]"}
              >
                {s.name}
              </Link>
            ))}
            <span className="mx-1 text-[var(--border-strong)]">|</span>
            {[["", "Everything"], ["note", "Notes"], ["file", "Files"], ["link", "Links"]].map(([value, label]) => (
              <Link
                key={label}
                href={hrefWith(current, { kind: value })}
                className={kind === value ? "rounded-full bg-[var(--text-primary)] px-3 py-1 text-[var(--bg-paper)]" : "rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[var(--text-secondary)]"}
              >
                {label}
              </Link>
            ))}
            <Link
              href={hrefWith(current, { bookmarked: bookmarked ? "" : "1" })}
              className={bookmarked ? "rounded-full bg-[var(--accent-ochre)] px-3 py-1 text-[#1c1a15]" : "rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[var(--text-secondary)]"}
            >
              Bookmarked
            </Link>
          </div>

          {(collections.length > 0 || tags.length > 0) && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {collections.map((c) => (
                <Link
                  key={c.name}
                  href={hrefWith(current, { collection: collection === c.name ? "" : c.name })}
                  className={collection === c.name ? "rounded bg-[var(--accent-ochre-soft)] px-2 py-0.5 font-medium" : "rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-muted)]"}
                >
                  [{c.name}] {c.n}
                </Link>
              ))}
              {tags.slice(0, 16).map(({ tag: t, n }) => (
                <Link
                  key={t}
                  href={hrefWith(current, { tag: tag === t ? "" : t })}
                  className={tag === t ? "rounded bg-[var(--accent-sage-soft)] px-2 py-0.5 font-medium text-[var(--accent-forest)]" : "rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-muted)]"}
                >
                  #{t} {n}
                </Link>
              ))}
            </div>
          )}

          {concept && (
            <p className="text-xs text-[var(--text-secondary)]">
              Filtered by topic <Link className="font-medium underline" href={`/topics/${concept.slug}`}>{concept.name}</Link>.{" "}
              <Link className="text-[var(--text-muted)] underline" href={hrefWith(current, { concept: "" })}>Show whole subject</Link>
            </p>
          )}

          <Card>
            <SectionTitle>
              {trashed ? `Trash (${items.length})` : filtered ? `${items.length} matching item${items.length === 1 ? "" : "s"}` : `All personal items (${items.length})`}
            </SectionTitle>
            {items.length === 0 ? (
              <EmptyState
                icon="✎"
                title={trashed ? "Trash is empty" : filtered ? "Nothing matches these filters" : "Knowledge workspace is empty"}
                body={trashed ? "Deleted notes and files appear here for recovery." : filtered ? "Try clearing a filter or searching different terms." : "Write a Markdown note, upload a PDF or image, or save a reference link on the right."}
              />
            ) : (
              <ul>{items.map((item) => <ItemRow key={item.id} item={item} trashed={trashed} />)}</ul>
            )}
          </Card>

          {found && (found.topics.length > 0 || found.packNotes.length > 0) && (
            <Card>
              <SectionTitle hint="Matches from installed study packs">In your packs</SectionTitle>
              <ul className="space-y-2 text-sm">
                {found.topics.map((c) => (
                  <li key={`t-${c.slug}`}>
                    <Badge tone="emerald">Topic</Badge>{" "}
                    <Link className="font-medium text-[var(--text-primary)] hover:underline" href={`/topics/${c.slug}`}>{c.name}</Link>{" "}
                    <span className="text-xs text-[var(--text-muted)]">· {c.subjectName}</span>
                  </li>
                ))}
                {found.packNotes.map((r) => (
                  <li key={`r-${r.id}`}>
                    <Badge tone={r.kind === "link" ? "sky" : "slate"}>{r.kind === "link" ? "Pack link" : "Pack note"}</Badge>{" "}
                    {r.kind === "link" ? (
                      <a className="font-medium text-[var(--text-primary)] hover:underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                    ) : (
                      <Link className="font-medium text-[var(--text-primary)] hover:underline" href={r.conceptSlug ? `/topics/${r.conceptSlug}` : "/library"}>{r.title}</Link>
                    )}
                    <span className="text-xs text-[var(--text-muted)]"> · {[r.subjectName, r.conceptName].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside>
          <Card id="add">
            <SectionTitle>Add to Knowledge</SectionTitle>
            <NoteComposer subjects={subjects} defaultSubjectId={subjectId || profile?.subjectId || ""} defaultConcept={concept?.slug ?? ""} />
          </Card>
        </aside>
      </div>
    </div>
  );
}
