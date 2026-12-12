import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { chmodSync } from "node:fs";
import os from "node:os";

function deriveLocalKey(scopePath) {
  const user = (() => {
    try {
      return os.userInfo().username || "local";
    } catch {
      return "local";
    }
  })();
  const salt = `mentiq-v3:${os.hostname()}:${user}:${scopePath}`;
  return scryptSync("mentiq-local-key-envelope", salt, 32);
}

/**
 * Encrypts a JSON secrets map with authenticated AES-256-GCM bound to local host + user identity.
 */
export function sealSecretsObject(plainObj, scopePath) {
  const key = deriveLocalKey(scopePath);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const raw = JSON.stringify(plainObj ?? {});
  const encrypted = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    __enc: "aes-256-gcm-v1",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64"),
  };
}

/**
 * Unseals an encrypted secrets envelope cleanly, with backward compatibility for legacy plain objects.
 */
export function unsealSecretsObject(rawObj, scopePath) {
  if (!rawObj || typeof rawObj !== "object") return {};
  if (rawObj.__enc !== "aes-256-gcm-v1") {
    return rawObj;
  }
  const key = deriveLocalKey(scopePath);
  const iv = Buffer.from(String(rawObj.iv || ""), "base64");
  const tag = Buffer.from(String(rawObj.tag || ""), "base64");
  const data = Buffer.from(String(rawObj.data || ""), "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  return JSON.parse(dec) || {};
}

export function applyRestrictivePermissions(filePath) {
  if (process.platform !== "win32") {
    try {
      chmodSync(filePath, 0o600);
    } catch {}
  }
}

export function getSecretProtectionSummary() {
  return {
    mechanism: "AES-256-GCM host+user sealed envelope (.secrets.json)",
    fileMode: process.platform === "win32" ? "User profile NTFS ACL" : "0600 owner-only",
    electronSafeStorageAvailable: process.env.MENTIQ_ELECTRON === "1",
  };
}
