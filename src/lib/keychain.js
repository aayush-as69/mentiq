import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { chmodSync } from "node:fs";
import os from "node:os";

function getLocalUsername() {
  try {
    return os.userInfo().username || "local";
  } catch {
    return "local";
  }
}

function deriveLocalKey(scopePath, mode = "v1") {
  const user = getLocalUsername();
  if (mode === "v2-keychain") {
    const master = String(process.env.MENTIQ_KEYCHAIN_MASTER || "").trim();
    if (!master) {
      throw new Error("Secrets were sealed with OS desktop keychain protection; launch mentiq desktop to unlock.");
    }
    const salt = `mentiq-v4:${os.hostname()}:${user}:${scopePath}`;
    return scryptSync(master, salt, 32);
  }
  const salt = `mentiq-v3:${os.hostname()}:${user}:${scopePath}`;
  return scryptSync("mentiq-local-key-envelope", salt, 32);
}

/**
 * Encrypts a JSON secrets map with authenticated AES-256-GCM.
 * Uses OS keychain-backed master secret (`MENTIQ_KEYCHAIN_MASTER` via Electron safeStorage) when active,
 * falling back cleanly to host+user sealed envelope in browser mode.
 */
export function sealSecretsObject(plainObj, scopePath) {
  const hasKeychain = Boolean(String(process.env.MENTIQ_KEYCHAIN_MASTER || "").trim());
  const mode = hasKeychain ? "v2-keychain" : "v1";
  const key = deriveLocalKey(scopePath, mode);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const raw = JSON.stringify(plainObj ?? {});
  const encrypted = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    __enc: hasKeychain ? "aes-256-gcm-v2-keychain" : "aes-256-gcm-v1",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64"),
  };
}

/**
 * Unseals an encrypted secrets envelope cleanly, preserving backward compatibility with legacy envelopes.
 */
export function unsealSecretsObject(rawObj, scopePath) {
  if (!rawObj || typeof rawObj !== "object") return {};
  if (rawObj.__enc !== "aes-256-gcm-v1" && rawObj.__enc !== "aes-256-gcm-v2-keychain") {
    return rawObj;
  }
  const mode = rawObj.__enc === "aes-256-gcm-v2-keychain" ? "v2-keychain" : "v1";
  const key = deriveLocalKey(scopePath, mode);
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
  const keychainActive = Boolean(String(process.env.MENTIQ_KEYCHAIN_MASTER || "").trim());
  return {
    mechanism: keychainActive
      ? "OS Keychain (Electron safeStorage) + AES-256-GCM (.secrets.json)"
      : "AES-256-GCM host+user sealed envelope (.secrets.json)",
    fileMode: process.platform === "win32" ? "User profile NTFS ACL" : "0600 owner-only",
    electronSafeStorageActive: keychainActive,
    electronSafeStorageAvailable: process.env.MENTIQ_ELECTRON === "1" || keychainActive,
  };
}
