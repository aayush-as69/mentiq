// Mentiq has no accounts, so it must only answer the browser tabs it served itself.
// Two checks stand in for a login:
//  - Host: the Host header must name this computer. This defeats DNS rebinding, where a hostile
//    site points its own domain at 127.0.0.1 to read local pages.
//  - Origin: requests that change data must come from a page with the same origin, so another
//    site cannot submit a form or fetch() into the local API (CSRF).
// Set MENTIQ_ALLOWED_HOSTS (comma-separated host names) if you deliberately serve Mentiq under another name.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function hostName(host) {
  if (!host) return "";
  const value = host.trim().toLowerCase();
  if (value.startsWith("[")) return value.slice(0, value.indexOf("]") + 1);
  return value.split(":")[0];
}

function allowedHosts() {
  const extra = (process.env.MENTIQ_ALLOWED_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return new Set([...LOCAL_HOSTS, ...extra]);
}

/** True when the Host header names this computer (or a host listed in MENTIQ_ALLOWED_HOSTS). */
export function isAllowedHost(headers) {
  return allowedHosts().has(hostName(headers.get("host")));
}

/** headers: a Headers object. writes: true for POST/PUT/PATCH/DELETE. */
export function isTrustedRequest(headers, { writes }) {
  const host = headers.get("host");
  if (!isAllowedHost(headers)) return false;
  if (!writes) return true;
  const origin = headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host.trim().toLowerCase();
    } catch {
      return false;
    }
  }
  // No Origin header: browsers always send one on cross-site POSTs, so fall back to Fetch Metadata.
  const site = headers.get("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}
