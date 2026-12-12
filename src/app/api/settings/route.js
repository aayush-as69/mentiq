import { z } from "zod";
import { route } from "@/lib/http";
import { getStorageUsage } from "@/lib/storage";
import { getAuthorSigningKey, hasCloudApiKey, readSettings, writeSecrets, writeSettings } from "@/lib/settings";
import { getSecretProtectionSummary } from "@/lib/keychain";

const schema = z.object({
  offlineMode: z.boolean().optional(),
  theme: z.enum(["light", "dark"]).optional(),
  fontScale: z.enum(["sm", "md", "lg"]).optional(),
  reducedMotion: z.boolean().optional(),
  security: z
    .object({
      requireSignedPacks: z.boolean().optional(),
    })
    .optional(),
  storage: z
    .object({
      maxFileMb: z.coerce.number().int().min(1).max(100).optional(),
      autoBackupEnabled: z.boolean().optional(),
      backupRetention: z.coerce.number().int().min(1).max(30).optional(),
    })
    .optional(),
  revision: z
    .object({
      dailyNewLimit: z.coerce.number().int().min(1).max(200).optional(),
      dailyReviewLimit: z.coerce.number().int().min(5).max(500).optional(),
    })
    .optional(),
  ai: z
    .object({
      mode: z.enum(["offline", "local", "cloud"]).optional(),
      localEndpoint: z.string().trim().max(300).optional(),
      localModel: z.string().trim().max(120).optional(),
      cloudProvider: z.enum(["none", "gemini", "openai", "anthropic", "compatible"]).optional(),
      cloudModel: z.string().trim().max(120).optional(),
      cloudBaseUrl: z.string().trim().max(300).optional(),
      allowPersonalNotesInAi: z.boolean().optional(),
      cloudApiKey: z.string().max(300).optional(),
      clearApiKey: z.boolean().optional(),
    })
    .optional(),
  catalog: z
    .object({
      url: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export const GET = route(async () => {
  const settings = readSettings();
  const usage = getStorageUsage();
  const signingKey = getAuthorSigningKey();
  return {
    settings,
    hasCloudApiKey: hasCloudApiKey(),
    secretProtection: getSecretProtectionSummary(),
    authorKeyId: signingKey?.keyId ?? null,
    storage: usage,
  };
});

export const PATCH = route(async ({ body }) => {
  const parsed = schema.parse(body);
  const { ai, ...rest } = parsed;
  if (ai?.clearApiKey) {
    writeSecrets({ cloudApiKey: "" });
  } else if (ai?.cloudApiKey) {
    writeSecrets({ cloudApiKey: ai.cloudApiKey.trim() });
  }
  const cleanAi = ai
    ? (() => {
        const { cloudApiKey: _k, clearApiKey: _c, ...safeAi } = ai;
        return safeAi;
      })()
    : undefined;
  const settings = writeSettings({ ...rest, ...(cleanAi ? { ai: cleanAi } : {}) });
  return { settings, hasCloudApiKey: hasCloudApiKey() };
});
