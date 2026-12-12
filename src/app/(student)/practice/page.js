import { PracticeSession } from "@/components/student/PracticeSession";
import { ButtonLink, EmptyState, Notice, PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getStudentProfile } from "@/services/students";
import { getSyllabus } from "@/services/syllabus";

export const metadata = { title: "Practice" };

export default async function PracticePage({ searchParams }) {
  const user = await getLocalUser();
  const params = await searchParams;
  const profile = await getStudentProfile(user.id);
  if (!profile?.subjectId) {
    return (
      <>
        <PageHeader eyebrow="Adaptive practice" title="Practice session" />
        <EmptyState
          title="No active subject"
          body="Install a study pack from the Library first so mentiq has curriculum questions and concepts to schedule."
          action={<ButtonLink href="/library">Browse study packs</ButtonLink>}
        />
      </>
    );
  }
  const syllabus = await getSyllabus(profile.subjectId);
  const chapters = syllabus.chapters.map((c) => ({ slug: c.slug, name: c.name }));
  const qId = params.questionId ? Number(params.questionId) : undefined;

  return (
    <>
      <PageHeader
        eyebrow="Adaptive practice"
        title="Practice session"
        description="Questions are chosen by mastery, prerequisites, retention, exposure, and active mistakes — every submission updates your learner model."
      />
      {!profile.diagnosticCompletedAt && !qId && (
        <Notice className="mb-4" tone="info" title="Diagnostic skipped — starting directly">
          You can take practice questions right away, or{" "}
          <a className="font-semibold underline" href="/diagnostic">
            take a short diagnostic
          </a>{" "}
          to establish baseline mastery estimates across all units.
        </Notice>
      )}
      <PracticeSession
        concept={params.concept}
        fix={params.fix}
        challenge={params.challenge === "1"}
        questionId={Number.isFinite(qId) ? qId : undefined}
        initialMode={params.mode || "adaptive"}
        chapters={chapters}
      />
    </>
  );
}
