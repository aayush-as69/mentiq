import { FocusTimer } from "@/components/student/FocusTimer";
import { PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { getFocusWorkspace } from "@/services/focus";
import { getStudentProfile } from "@/services/students";

export const metadata = { title: "Focus Mode" };

export default async function FocusPage() {
  const user = await getLocalUser();
  const profile = await getStudentProfile(user.id);
  const ws = await getFocusWorkspace(user.id, profile?.subjectId ?? null);

  const safeWs = {
    ...ws,
    active: ws.active
      ? {
          ...ws.active,
          startedAt: ws.active.startedAt instanceof Date ? ws.active.startedAt.toISOString() : ws.active.startedAt,
          endedAt: ws.active.endedAt instanceof Date ? ws.active.endedAt.toISOString() : ws.active.endedAt,
        }
      : null,
    history: ws.history.map((s) => ({
      ...s,
      startedAt: s.startedAt instanceof Date ? s.startedAt.toISOString() : s.startedAt,
      endedAt: s.endedAt instanceof Date ? s.endedAt.toISOString() : s.endedAt,
    })),
  };

  return (
    <>
      <PageHeader
        eyebrow="Focus Mode"
        title="Distraction-free study session"
        description="Run structured study intervals with session goals and local scratchpad notes — kept honest from mastery scores."
      />
      <FocusTimer initialWorkspace={safeWs} />
    </>
  );
}
