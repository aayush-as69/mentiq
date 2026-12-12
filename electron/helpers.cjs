const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

const ALLOWED_PACK_EXTS = new Set([".mentiqpack", ".json"]);

/**
 * Allocates an ephemeral loopback port cleanly on 127.0.0.1.
 */
function findFreePort(host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, host, () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 3000;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

/**
 * Classifies links triggered from BrowserWindow: allows same-origin app URLs internally,
 * forwards safe HTTPS links to OS browser, and rejects dangerous schemes cleanly.
 */
function classifyNavigationUrl(targetUrl, appOrigin) {
  let url;
  try {
    url = new URL(String(targetUrl || ""));
  } catch {
    return { action: "deny", reason: "Invalid URL" };
  }
  if (url.origin === appOrigin) {
    return { action: "allow-internal" };
  }
  if (url.protocol === "https:") {
    return { action: "open-external", url: url.toString() };
  }
  return { action: "deny", reason: `Blocked non-HTTPS external scheme: ${url.protocol}` };
}

/**
 * Extracts valid .mentiqpack / .json file paths from Electron argv slices safely.
 */
function findPackArg(argv = []) {
  for (const arg of argv) {
    if (!arg || typeof arg !== "string" || arg.startsWith("-")) continue;
    const ext = path.extname(arg).toLowerCase();
    if (!ALLOWED_PACK_EXTS.has(ext)) continue;
    const resolved = path.resolve(arg);
    if (fs.existsSync(resolved)) {
      const st = fs.statSync(resolved);
      if (st.isFile()) return resolved;
    }
  }
  return null;
}

module.exports = {
  ALLOWED_PACK_EXTS,
  findFreePort,
  classifyNavigationUrl,
  findPackArg,
};
