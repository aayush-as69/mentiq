import { Badge, Card, PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { DIFFICULTY_LABELS } from "@/lib/format";
import { audienceLabel } from "@/packs/audience";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Syllabus management" };

export default async function AdminSyllabusPage() {
  await getLocalUser();
  const syllabus = await getSyllabus();
  return (
    <>
      <PageHeader eyebrow="Syllabus" title="Installed subjects" description="Each installed study pack adds one subject. Structure: Subject → Chapter → Concept → Subconcept → Question, and every subject uses the same learner engine." />
      {syllabus.subjects.length === 0 && <p className="text-sm text-slate-500">No packs installed yet. Add one from the Library.</p>}
      {syllabus.subjects.map((subject) => (
      <section key={subject.id} className="mb-10">
      <h2 className="mb-1 font-display text-2xl font-semibold text-slate-900">{subject.name}</h2>
      <p className="mb-4 text-sm text-slate-600">{[audienceLabel(subject.pack?.audience), subject.curriculum, subject.pack ? `pack ${subject.pack.packId} v${subject.pack.version}` : null].filter(Boolean).join(" · ")}</p>
      <div className="space-y-6">
        {syllabus.chapters.filter((chapter) => chapter.subjectId === subject.id).map((chapter) => (
          <Card key={chapter.id}>
            <h3 className="font-display text-xl font-semibold text-slate-900">{chapter.name}</h3>
            <p className="text-sm text-slate-600">{chapter.description}</p>
            <ul className="mt-4 divide-y divide-slate-100">
              {chapter.concepts.map((c) => (
                <li key={c.slug} className="grid gap-2 py-3 md:grid-cols-[1fr_2fr_auto] md:items-start">
                  <div><p className="font-medium text-slate-900">{c.name}</p><p className="text-xs text-slate-500">{c.topic} · {DIFFICULTY_LABELS[c.difficulty]}</p></div>
                  <div className="text-sm text-slate-600">
                    <p><span className="font-medium text-slate-700">Prerequisites:</span> {c.prerequisites.length ? c.prerequisites.map((s) => syllabus.conceptBySlug[s]?.name ?? s).join(", ") : "none"}</p>
                    <p><span className="font-medium text-slate-700">Subconcepts:</span> {(c.subconcepts ?? []).join(" · ") || "none"}</p>
                  </div>
                  <div className="flex gap-2"><Badge tone="indigo">{syllabus.questions.filter((q) => q.conceptSlug === c.slug).length} questions</Badge><Badge tone="rose">{c.misconceptionCodes.length} misconceptions</Badge></div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      </section>
      ))}
    </>
  );
}
