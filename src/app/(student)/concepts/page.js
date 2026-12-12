import { ConceptAtlas } from "@/components/student/ConceptAtlas";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { rankConcepts } from "@/engine/selector";
import { getLearnerSnapshot, getRecentAttempts } from "@/services/learner";
import { listItems } from "@/services/notes";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Concept Atlas" };

export default async function ConceptsPage({ searchParams }) {
  const user = await getLocalUser();
  const params = await searchParams;
  const snapshot = await getLearnerSnapshot(user.id);
  if (!snapshot.subject) {
    return (
      <>
        <PageHeader eyebrow="Concept Atlas" title="Curriculum concept graph" />
        <EmptyState
          title="No active subject"
          body="Install a study pack from the Library to inspect its concept prerequisites, learning paths, and evidence states."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }

  const [syllabus, attempts, personalItems] = await Promise.all([
    getSyllabus(snapshot.subject.id),
    getRecentAttempts(user.id, 40, snapshot.subject.id),
    listItems(user.id, { subjectId: snapshot.subject.id }),
  ]);
  const miscStatus = Object.fromEntries(snapshot.misconceptions.map((m) => [m.code, m.status]));

  const concepts = snapshot.concepts.map((c) => ({
    slug: c.slug,
    name: c.name,
    chapterId: c.chapterId,
    chapterName: c.chapterName,
    topic: c.topic,
    difficulty: c.difficulty,
    status: c.status,
    evidenceStrength: c.evidenceStrength,
    mastery: c.mastery,
    confidence: c.confidence,
    retention: c.retention,
    attempts: c.attempts,
    summary: c.summary,
    keyIdeas: c.keyIdeas,
    learningObjectives: c.learningObjectives,
    formulas: c.formulas,
    prerequisites: c.prerequisites,
    dependents: c.dependents,
    related: c.related,
    lastPracticedAt: c.lastPracticedAt ? new Date(c.lastPracticedAt).toISOString() : null,
    nextReview: c.schedule ? new Date(c.schedule.dueAt).toISOString() : null,
    misconceptions: syllabus.misconceptions
      .filter((m) => m.conceptSlug === c.slug)
      .map((m) => ({ code: m.code, name: m.name, status: miscStatus[m.code] ?? null })),
  }));

  const ranked = rankConcepts(snapshot.concepts);
  const recommendedPath = ranked.slice(0, 4).map((r) => ({ slug: r.concept.slug, name: r.concept.name }));
  const top = ranked[0]?.concept.slug;
  const initial = concepts.some((c) => c.slug === params.c) ? params.c : top ?? concepts[0]?.slug;

  const recentAttempts = attempts.map((a) => ({
    id: a.id,
    conceptSlug: a.conceptSlug,
    isCorrect: a.isCorrect,
    errorType: a.errorType,
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : a.createdAt,
  }));

  const linkedNotes = personalItems.map((i) => ({ id: i.id, title: i.title, conceptSlug: i.conceptSlug }));

  return (
    <>
      <PageHeader
        eyebrow="Concept Atlas"
        title={`${snapshot.subject.name}, mapped`}
        description="Explore prerequisites, related ideas, evidence strength, and adaptive recommendations across your syllabus."
      />
      <ConceptAtlas
        chapters={syllabus.chapters.map((c) => ({ id: c.id, name: c.name }))}
        concepts={concepts}
        recommendedPath={recommendedPath}
        recentAttempts={recentAttempts}
        linkedNotes={linkedNotes}
        initial={initial}
      />
    </>
  );
}
