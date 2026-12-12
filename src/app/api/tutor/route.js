import { z } from "zod";
import { route } from "@/lib/http";
import { askTutor, generateStudyDraft } from "@/services/tutor";

const askSchema = z.object({
  mode: z.literal("ask").default("ask"),
  message: z.string().trim().min(2, "Ask a question").max(500),
  includePersonalNotes: z.boolean().default(false),
});

const draftSchema = z.object({
  mode: z.literal("draft"),
  draftKind: z.enum(["summary", "flashcard", "revision_sheet", "question"]).default("summary"),
  conceptSlug: z.string().max(80).optional(),
  includePersonalNotes: z.boolean().default(false),
  saveDraft: z.boolean().default(false),
});

const schema = z.union([draftSchema, askSchema]);

export const POST = route(async ({ request, user, body }) => {
  const input = schema.parse(body);
  if (input.mode === "draft") {
    return generateStudyDraft(user.id, input);
  }
  return askTutor(user.id, input.message, {
    includePersonalNotes: input.includePersonalNotes,
    signal: request.signal,
  });
});
