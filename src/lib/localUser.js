import { connection } from "next/server";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, ensureReady } from "@/db";
import { users } from "@/db/schema";

/**
 * The one person using this copy of Mentiq. There is no sign-in: the app only listens on this
 * computer, and every page and API call acts as the local learner. Memoised per request.
 */
export const getLocalUser = cache(async () => {
  await connection(); // always render on request, never at build time
  await ensureReady();
  const [user] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.isSample, false)).limit(1);
  if (!user) throw new Error("The local learner profile is missing. Run `npm run reset` to start with a fresh database.");
  return user;
});
