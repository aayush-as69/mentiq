import { z } from "zod";
import { route } from "@/lib/http";
import { getMistakeCounts, listMistakes, sendMistakeToFlashcard } from "@/services/mistakes";
import { getStudentProfile } from "@/services/students";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, user }) => {
  const params = new URL(request.url).searchParams;
  const profile = await getStudentProfile(user.id);
  const subjectId = params.get("subjectId") ? Number(params.get("subjectId")) : profile?.subjectId ?? null;
  const [entries, counts] = await Promise.all([
    listMistakes(user.id, {
      subjectId,
      status: params.get("status") || "all",
      category: params.get("category") || "all",
      conceptSlug: params.get("concept") || "",
      bookmarked: params.get("bookmarked") === "1",
    }),
    getMistakeCounts(user.id, subjectId),
  ]);
  return { entries, counts };
});

const flashcardSchema = z.object({ mistakeId: z.number().int() });

export const POST = route(async ({ user, body }) => {
  const { mistakeId } = flashcardSchema.parse(body);
  return sendMistakeToFlashcard(user.id, mistakeId);
});
