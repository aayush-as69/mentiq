import { MistakeNotebook } from "@/components/student/MistakeNotebook";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getMistakeCounts, listMistakes } from "@/services/mistakes";
import { getStudentProfile } from "@/services/students";

export const metadata = { title: "Mistake Notebook" };

export default async function MistakesPage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (!profile?.subjectId) {
    return (
      <>
        <PageHeader eyebrow="Mistake Notebook" title="Error tracking & recovery" />
        <EmptyState
          title="No active subject"
          body="Install a study pack from the Library to track mistakes and turn them into targeted drills."
          action={<ButtonLink href="/library">Open Library</ButtonLink>}
        />
      </>
    );
  }

  const [entries, counts] = await Promise.all([
    listMistakes(user.id, { subjectId: profile.subjectId }),
    getMistakeCounts(user.id, profile.subjectId),
  ]);

  const serialized = entries.map((e) => ({
    ...e,
    createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt,
    lastReattemptedAt: e.lastReattemptedAt instanceof Date ? e.lastReattemptedAt.toISOString() : e.lastReattemptedAt,
    resolvedAt: e.resolvedAt instanceof Date ? e.resolvedAt.toISOString() : e.resolvedAt,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Mistake Notebook"
        title="Unresolved errors & reasoning log"
        description="Incorrect attempts and flawed explanations are captured automatically. Reassess cleanly in Practice to mark an item resolved."
        actions={<ButtonLink href="/practice?mode=mistake">Run mistake recovery drill</ButtonLink>}
      />
      <MistakeNotebook initialEntries={serialized} counts={counts} />
    </>
  );
}
