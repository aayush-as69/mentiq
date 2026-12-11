import { sql } from "drizzle-orm";
import { db, ensureReady } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureReady();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
