import { notFound, redirect } from "next/navigation";
import { ExamRunner } from "@/components/student/ExamRunner";
import { PageHeader } from "@/components/ui/primitives";
import { getLocalUser } from "@/lib/localUser";
import { ApiError } from "@/lib/http";
import { getExamSession } from "@/services/exam";

export const metadata = { title: "Exam in progress" };

export default async function ExamAttemptPage({ params }) {
  const user = await getLocalUser();
  const { id } = await params;
  let data;
  try {
    data = await getExamSession(user.id, Number(id));
  } catch (error) {
    if (error instanceof ApiError) notFound();
    throw error;
  }
  if (data.attempt.status === "submitted") redirect(`/exam/results/${id}`);
  return (
    <>
      <PageHeader eyebrow="Exam in progress" title={data.exam.title} />
      <ExamRunner
        attemptId={data.attempt.id}
        examTitle={data.exam.title}
        questions={data.questions}
        endsAt={data.endsAt}
        initialAnswers={data.attempt.answers}
        initialMarked={data.attempt.marked}
        initialTimeSpent={data.attempt.timeSpentByQuestion ?? {}}
      />
    </>
  );
}
