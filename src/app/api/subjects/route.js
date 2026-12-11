import { route } from "@/lib/http";
import { loadProfile } from "@/services/students";

/** The learner's subjects and which one is open. */
export const GET = route(async ({ user }) => {
  const profile = await loadProfile(user.id);
  return { activeSubjectId: profile?.subjectId ?? null, subjects: (profile?.enrolments ?? []).map(({ subjectId, name, diagnosticCompletedAt }) => ({ subjectId, name, checkUpDone: Boolean(diagnosticCompletedAt) })) };
});
