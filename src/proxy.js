import { NextResponse } from "next/server";
import { isTrustedRequest } from "@/lib/origin";

/** Runs before every page and API request: refuses hosts and cross-site writes Mentiq did not serve. */
export function proxy(request) {
  const writes = !["GET", "HEAD", "OPTIONS"].includes(request.method);
  if (!isTrustedRequest(request.headers, { writes })) {
    return new NextResponse("Forbidden: Mentiq only answers requests from its own pages on this computer.", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
