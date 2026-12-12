import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { universalSearch } from "@/services/search";
import { getStudentProfile } from "@/services/students";

export const metadata = { title: "Universal Search" };

const one = (v) => (Array.isArray(v) ? v[0] : v);

export default async function SearchPage({ searchParams }) {
  const sp = await searchParams;
  const q = String(one(sp.q) ?? "").trim();
  const kind = String(one(sp.kind) ?? "all");
  const subjectId = Number(one(sp.subjectId)) || null;

  const user = await getLocalUser();
  const [profile, searchRes] = await Promise.all([
    getStudentProfile(user.id),
    q.length >= 2 ? universalSearch(user.id, q, { subjectId, kind }) : Promise.resolve({ query: q, results: [] }),
  ]);

  const kinds = [
    ["all", "All"],
    ["concept", "Concepts"],
    ["note", "Notes"],
    ["file", "Documents"],
    ["question", "Questions"],
    ["formula", "Formulas"],
    ["mistake", "Mistakes"],
    ["link", "Links"],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Offline Full-Text Search"
        title="Universal academic search"
        description="Search across subjects, syllabus concepts, pack notes, personal Markdown notes, extractable document text, questions, worked solutions, formulas, and mistakes."
      />

      <form action="/search" className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search anything (e.g. AVL rotation, lens formula, Big O, Ohm)…"
          className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
        />
        <select name="subjectId" defaultValue={subjectId || ""} className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs">
          <option value="">All installed subjects</option>
          {(profile?.enrolments ?? []).map((s) => (
            <option key={s.subjectId} value={s.subjectId}>
              {s.name}
            </option>
          ))}
        </select>
        <select name="kind" defaultValue={kind} className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs">
          {kinds.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <button className="rounded-lg bg-[var(--accent-forest)] px-4 py-2 text-xs font-medium text-[var(--accent-forest-fg)]">
          Search
        </button>
      </form>

      {q.length < 2 ? (
        <EmptyState title="Enter at least 2 characters" body="Press Ctrl+K / Cmd+K anywhere in mentiq for instant command-palette search." />
      ) : searchRes.results.length === 0 ? (
        <EmptyState title="No matches found" body={`No offline results matched "${q}".`} />
      ) : (
        <Card>
          <SectionTitle>{searchRes.results.length} results for “{q}”</SectionTitle>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {searchRes.results.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{r.kind}</Badge>
                  <Link href={r.href} className="font-medium text-[var(--text-primary)] hover:underline">
                    {r.title}
                  </Link>
                </div>
                {r.subtitle && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{r.subtitle}</p>}
                {r.snippet && <p className="mt-1 text-xs text-[var(--text-secondary)]">{r.snippet}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
