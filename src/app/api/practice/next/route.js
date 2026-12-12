import { route } from "@/lib/http";
import { nextQuestion } from "@/services/learning";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, user }) => {
  const params = new URL(request.url).searchParams;
  const sessionId = Number(params.get("sessionId")) || null;
  return nextQuestion(user.id, {
    concept: params.get("concept") || undefined,
    fix: params.get("fix") || undefined,
    challenge: params.get("challenge") === "1",
    mode: params.get("mode") || "adaptive",
    questionId: params.get("questionId") ? Number(params.get("questionId")) : undefined,
    difficultyFilter: params.get("difficulty") ? Number(params.get("difficulty")) : undefined,
    chapterSlug: params.get("unit") || undefined,
    sessionId,
  });
});
