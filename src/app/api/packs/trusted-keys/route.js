import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ApiError, route } from "@/lib/http";
import { ensureDataStructure } from "@/lib/storage";
import { TRUSTED_OFFICIAL_KEYS, addTrustedKey, computeKeyId, loadTrustedKeys } from "@/packs/signing";

export const GET = route(async () => {
  const keys = loadTrustedKeys();
  let labels = {};
  try {
    const file = path.join(ensureDataStructure().catalogue, "trusted-keys.json");
    if (existsSync(/*turbopackIgnore: true*/ file)) {
      labels = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")) || {};
    }
  } catch {}
  return {
    keys: Object.entries(keys).map(([keyId, publicKey]) => ({
      keyId,
      publicKey,
      label: labels[`${keyId}.label`] || (TRUSTED_OFFICIAL_KEYS[keyId] ? "Official Mentiq Release Key" : "Pinned Publisher"),
      builtin: Boolean(TRUSTED_OFFICIAL_KEYS[keyId]),
    })),
  };
});

const postSchema = z.object({
  publicKey: z.string().min(20).max(2000),
  label: z.string().trim().min(1).max(120).default("Custom Publisher"),
});

export const POST = route(async ({ body }) => {
  const { publicKey, label } = postSchema.parse(body);
  try {
    const added = addTrustedKey(publicKey, label);
    return { ok: true, ...added, label };
  } catch (err) {
    throw new ApiError(400, err?.message || "Invalid Ed25519 public key.");
  }
});

export const DELETE = route(async ({ request }) => {
  const keyId = new URL(request.url).searchParams.get("keyId");
  if (!keyId) throw new ApiError(400, "Missing keyId.");
  if (TRUSTED_OFFICIAL_KEYS[keyId]) throw new ApiError(403, "Built-in official keys cannot be removed.");
  const file = path.join(ensureDataStructure().catalogue, "trusted-keys.json");
  if (!existsSync(/*turbopackIgnore: true*/ file)) return { ok: true };
  try {
    const existing = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")) || {};
    if (existing[keyId]) {
      const resolvedId = computeKeyId(existing[keyId]);
      delete existing[resolvedId];
      delete existing[`${resolvedId}.label`];
    }
    delete existing[keyId];
    delete existing[`${keyId}.label`];
    writeFileSync(file, JSON.stringify(existing, null, 2) + "\n", "utf8");
  } catch {}
  return { ok: true };
});
