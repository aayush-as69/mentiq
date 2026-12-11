import { route } from "@/lib/http";
import { getOnlineCatalog } from "@/services/packs";

/** Fetches the online catalogue. Mentiq only goes online when the learner presses the button that calls this. */
export const GET = route(async ({ user }) => ({ packs: await getOnlineCatalog(user.id) }));
