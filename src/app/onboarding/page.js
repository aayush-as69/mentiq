import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/Logo";
import { OnboardingForm } from "@/components/student/OnboardingForm";
import { PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { readBundledCatalog } from "@/packs/install";
import { getStudentProfile } from "@/services/students";

export const metadata = { title: "Set up your profile" };

export default async function OnboardingPage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (profile?.onboardedAt) redirect(!profile.subjectId ? "/library" : profile.diagnosticCompletedAt ? "/dashboard" : "/diagnostic");
  const packs = readBundledCatalog().packs.map(({ id, name, description, audience, counts }) => ({ id, name, description, audience, counts }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-8"><Logo /></div>
      <PageHeader eyebrow="Step 1 of 2" title={`Welcome, ${user.name.split(" ")[0]}`} description="Tell Mentiq what you study and it sets up the right subjects. Everything stays on this computer, and you can change it later." />
      <main id="main"><OnboardingForm name={user.name} packs={packs} /></main>
    </div>
  );
}
