import { z } from "zod";
import { ApiError, route } from "@/lib/http";
import { SQL_CHALLENGES, SQL_SCHEMA_SUMMARY, executeSqlSandbox, resetSqlSandbox } from "@/services/sqlSandbox";

const postSchema = z.object({
  action: z.enum(["run", "explain", "reset"]).default("run"),
  sql: z.string().max(4000).optional(),
});

export const GET = route(async () => ({
  schema: SQL_SCHEMA_SUMMARY,
  challenges: SQL_CHALLENGES,
}));

export const POST = route(async ({ user, body }) => {
  const { action, sql } = postSchema.parse(body ?? {});
  const sandboxKey = `u:${user.id}`;
  if (action === "reset") {
    return resetSqlSandbox(sandboxKey);
  }
  try {
    return await executeSqlSandbox(sql ?? "", { sandboxKey, explain: action === "explain" });
  } catch (err) {
    throw new ApiError(400, err?.message || "SQL execution failed.");
  }
});
