import Link from "next/link";
import { Card, PageHeader, SectionTitle, Stat } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getAdminOverview } from "@/services/admin";

export const metadata = { title: "Content" };

export default async function AdminPage() {
  await getLocalUser();
  const overview = await getAdminOverview();
  return (
    <>
      <PageHeader eyebrow="Content" title="Syllabus and question bank" description="Everything Mentiq teaches lives in this computer's local database. Add questions or take one out of circulation here." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Validated questions" value={`${overview.questions.validated} / ${overview.questions.total}`} tone="emerald" />
        <Stat label="Concepts" value={overview.concepts} sub={`${overview.chapters} chapters · ${overview.misconceptions} misconceptions`} />
        <Stat label="Questions answered" value={overview.attempts} sub={`${overview.reasoningAnalyses} reasoning analyses`} tone="indigo" />
        <Stat label="Sample classmates" value={overview.sampleStudents} sub="synthetic, for the class view" />
      </div>
      <Card className="mt-6">
        <SectionTitle>Manage</SectionTitle>
        <ul className="space-y-2 text-sm">
          <li><Link href="/admin/questions" className="font-semibold text-indigo-600 hover:underline">Question bank</Link> <span className="text-slate-600">· add questions and validate or unpublish existing ones</span></li>
          <li><Link href="/admin/syllabus" className="font-semibold text-indigo-600 hover:underline">Syllabus</Link> <span className="text-slate-600">· read-only view of chapters, concepts and misconceptions</span></li>
        </ul>
      </Card>
    </>
  );
}
