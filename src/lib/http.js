import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getLocalUser } from "@/lib/localUser";
import { isTrustedRequest } from "@/lib/origin";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Parses a numeric route segment such as /api/exam/[id]; anything else is a 400, not a 500. */
/** Parses a pack id from the URL. */
export function packParam(value) {
  const id = String(value ?? "");
  if (!/^[a-z0-9][a-z0-9-]{1,58}$/.test(id)) throw new ApiError(400, "Invalid pack id.");
  return id;
}

export function idParam(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError(400, "Invalid id.");
  return id;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

/**
 * Wraps a route handler with the local user, a same-origin check, JSON parsing and consistent error
 * responses. handler({ request, user, params, body }). With { raw: true } the body is left unread, for
 * handlers that read a file upload themselves.
 */
export function route(handler, { raw = false } = {}) {
  return async (request, context) => {
    try {
      const writes = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method);
      // There is no login, so the only thing stopping another website from driving this local API
      // through the browser is refusing requests that did not come from Mentiq's own pages.
      if (!isTrustedRequest(request.headers, { writes })) throw new ApiError(403, "Requests from other sites are not allowed.");
      const user = await getLocalUser();
      const params = context?.params ? await context.params : {};
      const body = writes && !raw ? await readJson(request) : null;
      const data = await handler({ request, user, params, body });
      return data instanceof Response ? data : NextResponse.json(data ?? { ok: true });
    } catch (error) {
      if (error instanceof ZodError) {
        const issue = error.issues[0];
        const field = issue?.path?.join(".") || "input";
        return NextResponse.json({ error: `Invalid ${field}: ${issue?.message ?? "please check your input"}` }, { status: 400 });
      }
      if (error instanceof ApiError || error?.name === "PackError") {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      console.error("[api]", request.method, request.url, error);
      return NextResponse.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
    }
  };
}
