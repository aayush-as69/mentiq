import { z } from "zod";
import { route } from "@/lib/http";
import { askTutor } from "@/services/tutor";

const schema = z.object({ message: z.string().trim().min(2, "ask a question").max(500) });

export const POST = route(async ({ user, body }) => askTutor(user.id, schema.parse(body).message));
