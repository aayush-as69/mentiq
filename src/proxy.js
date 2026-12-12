import { NextResponse } from "next/server";
import { LANDING_CSP, LANDING_HTML } from "@/lib/landing";
import { isAllowedHost, isTrustedRequest } from "@/lib/origin";

/**
 * Runs before every page and API request: refuses hosts and cross-site writes Mentiq did not serve.
 * A browser that opens a page on another host (such as a public deployment) gets a static page about
 * Mentiq and how to run it; the app itself, its API and its data are never served there.
 */
export function proxy(request) {
  const reading = ["GET", "HEAD"].includes(request.method);
  const writes = !["GET", "HEAD", "OPTIONS"].includes(request.method);
  if (reading && !isAllowedHost(request.headers) && !request.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse(request.method === "HEAD" ? null : LANDING_HTML, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": LANDING_CSP, "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noarchive" },
    });
  }
  if (!isTrustedRequest(request.headers, { writes })) {
    return new NextResponse("Forbidden: Mentiq only answers requests from its own pages on this computer.", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
