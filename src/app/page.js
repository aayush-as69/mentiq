import { AdaptiveSection, CtaSection, Footer, HowItWorks, Hero, LandingNav, LearnerModelSection, MisconceptionSection, ProgressSection, TeacherSection } from "@/components/marketing/Sections";
import { getLocalUser } from "@/lib/localUser";
import { getStudentProfile } from "@/services/students";

export default async function LandingPage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  const start = !profile?.onboardedAt
    ? { href: "/onboarding", label: "Get started" }
    : !profile.diagnosticCompletedAt
      ? { href: "/diagnostic", label: "Start diagnostic" }
      : { href: "/dashboard", label: "Open Mentiq" };
  return (
    <>
      <LandingNav startHref={start.href} startLabel={start.label} />
      <main id="main">
        <Hero startHref={start.href} startLabel={start.label} />
        <HowItWorks />
        <LearnerModelSection />
        <MisconceptionSection />
        <AdaptiveSection />
        <TeacherSection />
        <ProgressSection />
        <CtaSection startHref={start.href} startLabel={start.label} />
      </main>
      <Footer />
    </>
  );
}
