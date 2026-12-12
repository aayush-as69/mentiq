import { route } from "@/lib/http";
import { universalSearch } from "@/services/search";

export const dynamic = "force-dynamic";

export const GET = route(async ({ user, request }) => {
  const sp = new URL(request.url).searchParams;
  const q = sp.get("q") || "";
  const subjectId = Number(sp.get("subjectId")) || null;
  const kind = sp.get("kind") || "all";
  return universalSearch(user.id, q, { subjectId, kind });
});
