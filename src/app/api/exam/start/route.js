import { route } from "@/lib/http";
import { startExam } from "@/services/exam";

export const POST = route(async ({ user }) => startExam(user.id));
