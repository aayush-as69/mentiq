import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { applyRestrictivePermissions, sealSecretsObject, unsealSecretsObject } from "./keychain.js";
import { ensureDataStructure, getStoragePaths, resolveDataDir } from "./storage.js";

export const DEFAULT_SETTINGS = {
  version: 2,
  offlineMode: false,
  theme: "light", // light | dark
  fontScale: "md", // sm | md | lg
  reducedMotion: false,
  security: {
    requireSignedPacks: false,
  },
  storage: {
    maxFileMb: 25,
    autoBackupEnabled: true,
    backupRetention: 5,
  },
  revision: {
    dailyNewLimit: 10,
    dailyReviewLimit: 50,
  },
  ai: {
    mode: "offline", // offline | local | cloud
    localEndpoint: "http://127.0.0.1:11434",
    localModel: "",
    cloudProvider: "none", // none | gemini | openai | anthropic | compatible
    cloudModel: "",
    cloudBaseUrl: "",
    allowPersonalNotesInAi: false,
  },
  catalog: {
    url: "",
    lastSyncedAt: null,
  },
};

function mergeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    ...DEFAULT_SETTINGS,
    ...src,
    security: { ...DEFAULT_SETTINGS.security, ...(src.security ?? {}) },
    storage: { ...DEFAULT_SETTINGS.storage, ...(src.storage ?? {}) },
    revision: { ...DEFAULT_SETTINGS.revision, ...(src.revision ?? {}) },
    ai: { ...DEFAULT_SETTINGS.ai, ...(src.ai ?? {}) },
    catalog: { ...DEFAULT_SETTINGS.catalog, ...(src.catalog ?? {}) },
  };
}

function atomicWriteJson(filePath, data, { restrict = false } = {}) {
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, `${path.basename(filePath)}.${process.pid}.tmp`);
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  renameSync(tmp, filePath);
  if (restrict) applyRestrictivePermissions(filePath);
}

export function readSettings(root = resolveDataDir()) {
  const paths = ensureDataStructure(root);
  if (!existsSync(paths.settingsFile)) {
    atomicWriteJson(paths.settingsFile, DEFAULT_SETTINGS);
    return structuredClone(DEFAULT_SETTINGS);
  }
  try {
    const parsed = JSON.parse(readFileSync(paths.settingsFile, "utf8"));
    return mergeSettings(parsed);
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function writeSettings(patch, root = resolveDataDir()) {
  const paths = ensureDataStructure(root);
  const current = readSettings(root);
  const next = mergeSettings({
    ...current,
    ...patch,
    security: { ...current.security, ...(patch?.security ?? {}) },
    storage: { ...current.storage, ...(patch?.storage ?? {}) },
    revision: { ...current.revision, ...(patch?.revision ?? {}) },
    ai: { ...current.ai, ...(patch?.ai ?? {}) },
    catalog: { ...current.catalog, ...(patch?.catalog ?? {}) },
  });
  atomicWriteJson(paths.settingsFile, next);
  return next;
}

/**
 * API keys and Ed25519 private signing keys live sealed inside .secrets.json
 * (excluded from portable backups and public exports).
 */
export function readSecrets(root = resolveDataDir()) {
  const paths = getStoragePaths(root);
  if (!existsSync(paths.secretsFile)) return {};
  try {
    const raw = JSON.parse(readFileSync(paths.secretsFile, "utf8"));
    return unsealSecretsObject(raw, paths.root);
  } catch {
    return {};
  }
}

export function writeSecrets(patch, root = resolveDataDir()) {
  const paths = ensureDataStructure(root);
  const current = readSecrets(root);
  const next = { ...current, ...patch };
  for (const [k, v] of Object.entries(next)) {
    if (!v) delete next[k];
  }
  const sealed = sealSecretsObject(next, paths.root);
  atomicWriteJson(paths.secretsFile, sealed, { restrict: true });
  return next;
}

export function hasCloudApiKey(root = resolveDataDir()) {
  const secrets = readSecrets(root);
  return Boolean(secrets.cloudApiKey || process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
}

export function getCloudApiKey(root = resolveDataDir()) {
  const secrets = readSecrets(root);
  return secrets.cloudApiKey || process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || "";
}

export function getAuthorSigningKey(root = resolveDataDir()) {
  const secrets = readSecrets(root);
  return secrets.authorSigningKey || null;
}

export function isOfflineMode(root = resolveDataDir()) {
  return Boolean(readSettings(root).offlineMode);
}

export function requiresSignedPacks(root = resolveDataDir()) {
  return Boolean(readSettings(root).security?.requireSignedPacks);
}
