import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { ButtonLink, Card } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getStudentProfile } from "@/services/students";

export default async function HomePage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  const start = !profile?.onboardedAt
    ? { href: "/onboarding", label: "Set up workspace" }
    : !profile.subjectId
      ? { href: "/library", label: "Open Library" }
      : { href: "/dashboard", label: "Open Today" };

  return (
    <div className="min-h-screen bg-[var(--bg-paper)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo href="/" />
          <div className="flex items-center gap-3">
            <Link href="/library" className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              Study Packs
            </Link>
            <ButtonLink href={start.href}>{start.label}</ButtonLink>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-sage)]">
            Local-first academic operating system
          </p>
          <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Your syllabus. Your resources. Your pace.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
            mentiq is a private, curriculum-aware study workspace that runs locally on your computer. Organise personal
            notes and PDFs, explore prerequisite concept maps, practise with deterministic adaptive feedback, review
            mistakes, and prepare for exams without accounts, subscriptions, or cloud lock-in.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink href={start.href}>{start.label}</ButtonLink>
            {profile?.onboardedAt && (
              <ButtonLink href="/concepts" variant="secondary">
                Explore Concept Atlas
              </ButtonLink>
            )}
          </div>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-sage)]">01 · Study Packs</p>
            <h2 className="font-display mt-1.5 text-xl font-semibold">Modular & verifiable</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Install bundled or shared <code>.mentiqpack</code> and JSON packs for school boards or university courses, or author your own in Pack Studio.
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-sage)]">02 · Knowledge & Atlas</p>
            <h2 className="font-display mt-1.5 text-xl font-semibold">Notes linked to concepts</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Markdown notes with LaTeX math, backlinks, PDF reading with annotations, and full-text search alongside an interactive prerequisite graph.
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-sage)]">03 · Adaptive & Private</p>
            <h2 className="font-display mt-1.5 text-xl font-semibold">100% local ownership</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Mastery, FSRS spaced revision, mistake notebooks, and timed exams all persist locally on disk with portable backups and an offline kill-switch.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
