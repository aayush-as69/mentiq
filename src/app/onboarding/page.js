import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/Logo";
import { OnboardingForm } from "@/components/student/OnboardingForm";
import { PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { readBundledCatalog } from "@/packs/install";
import { getStudentProfile } from "@/services/students";

export const metadata = { title: "Academic setup" };

export default async function OnboardingPage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  if (profile?.onboardedAt) redirect(!profile.subjectId ? "/library" : "/dashboard");
  const packs = readBundledCatalog().packs.map(({ id, name, description, audience, counts, reviewStatus }) => ({
    id,
    name,
    description,
    audience,
    counts,
    reviewStatus: reviewStatus ?? "official",
  }));
  return (
    <div className="min-h-screen bg-[var(--bg-paper)] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <Logo />
        </div>
        <PageHeader
          eyebrow="Local Academic Setup"
          title={`Welcome${user.name && user.name !== "Learner" ? `, ${user.name.split(" ")[0]}` : ""}`}
          description="Set up your academic profile and pick study packs—or skip optional fields and start with an empty workspace. Everything stays on this computer; no account is ever required."
        />
        <main id="main">
          <OnboardingForm name={user.name} packs={packs} />
        </main>
      </div>
    </div>
  );
}
