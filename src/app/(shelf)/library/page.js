import { ImportPackForm, InstallButton, InstalledPackActions, OnlineCatalog } from "@/components/library/PackControls";
import { Badge, Card, Notice, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { catalogUrl } from "@/packs/install";
import { getLibrary } from "@/services/packs";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Library" };

export default async function LibraryPage() {
  const user = await getLocalUser();
  const [library, syllabus] = await Promise.all([getLibrary(user.id), getSyllabus()]);
  const counts = (subjectId) => {
    const concepts = syllabus.concepts.filter((c) => c.subjectId === subjectId).length;
    const questions = syllabus.questions.filter((q) => q.subjectId === subjectId).length;
    return `${concepts} topics · ${questions} questions`;
  };
  const online = Boolean(catalogUrl());

  return (
    <>
      <PageHeader eyebrow="Library" title="Study packs" description="A pack holds one subject: its topics, practice questions, common mistakes, a mock exam, short notes and links to free material. Packs are installed on this computer and work offline." />
      {!library.installed.length && <div className="mb-6"><Notice title="Add a pack to start">Pick one below. Practice, the plan and the mock exam all work on the pack you have open.</Notice></div>}

      <section className="mb-8">
        <SectionTitle>Your packs</SectionTitle>
        {library.installed.length === 0 ? <p className="text-sm text-slate-500">No packs installed yet.</p> : (
          <div className="grid gap-4 md:grid-cols-2">
            {library.installed.map((p) => (
              <Card key={p.packId} className={p.active ? "border-indigo-300" : undefined}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-slate-900">{p.name}</h3>
                  <span className="text-xs text-slate-500">v{p.version} · {p.source === "bundled" ? "came with Mentiq" : p.source === "catalogue" ? "from the online catalogue" : "from a file"}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{[p.label || p.curriculum, counts(p.subjectId)].filter(Boolean).join(" · ")}</p>
                {p.description && <p className="mt-2 text-sm text-slate-600">{p.description}</p>}
                <p className="mt-2 text-xs text-slate-500">By {p.author} · {p.licence} licence</p>
                <div className="mt-4"><InstalledPackActions packId={p.packId} subjectId={p.subjectId} name={p.name} active={p.active} /></div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {library.bundled.length > 0 && (
        <section className="mb-8">
          <SectionTitle hint="These came with this copy of Mentiq, so installing needs no internet.">More packs</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {library.bundled.map((p) => (
              <Card key={p.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-semibold text-slate-900">{p.name}</h3>
                  {p.fit > 0 && <Badge tone="indigo">Fits what you study</Badge>}
                </div>
                <p className="mt-1 text-sm text-slate-600">{[p.label, `${p.counts.concepts} topics`, `${p.counts.questions} questions`, p.counts.notes ? `${p.counts.notes} notes` : null].filter(Boolean).join(" · ")}</p>
                <p className="mt-2 text-sm text-slate-600">{p.description}</p>
                <div className="mt-4"><InstallButton packId={p.id} /></div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionTitle>Install from a file</SectionTitle>
          <p className="mb-3 text-sm text-slate-600">Got a pack from a classmate or teacher? Mentiq checks every file before installing it.</p>
          <ImportPackForm />
        </Card>
        <Card>
          <SectionTitle>Online catalogue</SectionTitle>
          {online ? (
            <>
              <p className="mb-3 text-sm text-slate-600">Mentiq only goes online when you press this button. It downloads the list, and a pack only when you choose one.</p>
              <OnlineCatalog />
            </>
          ) : <p className="text-sm text-slate-600">The online catalogue is turned off on this computer (MENTIQ_CATALOG_URL), so Mentiq never goes online. Packs from files still work.</p>}
        </Card>
      </div>
    </>
  );
}
