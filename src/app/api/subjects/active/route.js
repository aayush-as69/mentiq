import { z } from "zod";
import { route } from "@/lib/http";
import { setActiveSubject } from "@/services/students";

const schema = z.object({ subjectId: z.coerce.number().int().positive() });

/** Opens another of the learner's subjects. */
export const POST = route(async ({ user, body }) => {
  await setActiveSubject(user.id, schema.parse(body).subjectId);
  return { ok: true };
});
