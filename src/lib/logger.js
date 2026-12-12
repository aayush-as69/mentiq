import { appendFileSync, existsSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { ensureDataStructure } from "./storage.js";

const MAX_LOG_BYTES = 5 * 1024 * 1024;
const SECRET_KEYS = /api[-_]?key|token|secret|authorization|password|cookie/i;

export function scrubSecrets(value, depth = 0) {
  if (depth > 4) return "[truncated]";
  if (value == null) return value;
  if (typeof value === "string") {
    return value
      .replace(/(sk-[a-zA-Z0-9_-]{10,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,})/g, "[REDACTED]")
      .slice(0, 1000);
  }
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => scrubSecrets(item, depth + 1));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEYS.test(k)) out[k] = "[REDACTED]";
      else out[k] = scrubSecrets(v, depth + 1);
    }
    return out;
  }
  return value;
}

export function logEvent(level, scope, message, meta = {}) {
  try {
    const paths = ensureDataStructure();
    const logPath = path.join(paths.logs, "mentiq.log");
    if (existsSync(logPath) && statSync(logPath).size > MAX_LOG_BYTES) {
      const rotated = path.join(paths.logs, "mentiq.prev.log");
      renameSync(logPath, rotated);
    }
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      scope,
      message: scrubSecrets(String(message ?? "")),
      meta: scrubSecrets(meta),
    });
    appendFileSync(logPath, `${line}\n`, "utf8");
  } catch {
    // Logging must never crash a request or startup path.
  }
}

export const logError = (scope, error, meta = {}) =>
  logEvent("error", scope, error?.message || String(error), {
    ...meta,
    name: error?.name,
    status: error?.status,
  });

export const logInfo = (scope, message, meta = {}) => logEvent("info", scope, message, meta);
