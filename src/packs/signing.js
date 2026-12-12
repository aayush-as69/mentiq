import { createHash, generateKeyPairSync, sign, verify } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ensureDataStructure, resolveDataDir } from "../lib/storage.js";

/**
 * Built-in trusted release public keys for official mentiq repositories.
 * Maintainers sign release bundles in CI using private keys never stored in source control.
 */
export const TRUSTED_OFFICIAL_KEYS = {};

export function canonicalSignaturePayload({ id, version, sha256, reviewStatus = "community", author = "" }) {
  return JSON.stringify({
    id: String(id || ""),
    version: String(version || ""),
    sha256: String(sha256 || ""),
    reviewStatus: String(reviewStatus || "community"),
    author: String(author || ""),
  });
}

export function computeKeyId(publicKeyPem) {
  return createHash("sha256").update(String(publicKeyPem || "").trim()).digest("hex").slice(0, 16);
}

export function generateSigningKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return {
    keyId: computeKeyId(publicKey),
    publicKey,
    privateKey,
    algorithm: "ed25519",
  };
}

export function signPackDigest(meta, privateKeyPem, publicKeyPem = null) {
  if (!privateKeyPem) throw new Error("Ed25519 private key is required to sign a pack.");
  const payload = Buffer.from(canonicalSignaturePayload(meta), "utf8");
  const sig = sign(null, payload, privateKeyPem);
  const resolvedPub = publicKeyPem || null;
  return {
    algorithm: "ed25519",
    keyId: resolvedPub ? computeKeyId(resolvedPub) : undefined,
    publicKey: resolvedPub || undefined,
    signature: sig.toString("base64"),
    signedAt: new Date().toISOString(),
  };
}

export function loadTrustedKeys(root = resolveDataDir()) {
  const keys = { ...TRUSTED_OFFICIAL_KEYS };
  try {
    const paths = ensureDataStructure(root);
    const file = path.join(paths.catalogue, "trusted-keys.json");
    if (existsSync(/*turbopackIgnore: true*/ file)) {
      const parsed = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && v.includes("PUBLIC KEY")) keys[k] = v;
        }
      }
    }
  } catch {}
  return keys;
}

export function addTrustedKey(publicKeyPem, label = "Custom Publisher", root = resolveDataDir()) {
  const trimmed = String(publicKeyPem || "").trim();
  if (!trimmed.includes("BEGIN PUBLIC KEY")) {
    throw new Error("Trusted key must be a valid PEM SPKI Ed25519 public key.");
  }
  const keyId = computeKeyId(trimmed);
  const paths = ensureDataStructure(root);
  const file = path.join(paths.catalogue, "trusted-keys.json");
  let existing = {};
  try {
    if (existsSync(/*turbopackIgnore: true*/ file)) {
      existing = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")) || {};
    }
  } catch {}
  existing[keyId] = trimmed;
  existing[`${keyId}.label`] = String(label).slice(0, 120);
  writeFileSync(file, JSON.stringify(existing, null, 2) + "\n", "utf8");
  return { keyId, publicKey: trimmed };
}

/**
 * Cryptographically verifies an Ed25519 pack signature envelope against payload metadata.
 * Returns { status: 'unsigned' | 'verified_trusted' | 'signed_author' | 'invalid', valid, trusted, keyId, message }.
 */
export function verifyPackSignature(meta, signatureObj, { root = resolveDataDir(), trustedKeys = null } = {}) {
  if (!signatureObj || !signatureObj.signature) {
    return {
      status: "unsigned",
      valid: null,
      trusted: false,
      keyId: null,
      message: "No Ed25519 signature attached.",
    };
  }

  if (signatureObj.algorithm && signatureObj.algorithm !== "ed25519") {
    return {
      status: "invalid",
      valid: false,
      trusted: false,
      keyId: signatureObj.keyId ?? null,
      message: `Unsupported signature algorithm "${signatureObj.algorithm}".`,
    };
  }

  const registry = trustedKeys ?? loadTrustedKeys(root);
  const candidatePub = (signatureObj.keyId && registry[signatureObj.keyId]) || signatureObj.publicKey;
  if (!candidatePub) {
    return {
      status: "invalid",
      valid: false,
      trusted: false,
      keyId: signatureObj.keyId ?? null,
      message: "Signature attached without an inspectable or pinned public key.",
    };
  }

  try {
    const payload = Buffer.from(canonicalSignaturePayload(meta), "utf8");
    const sigBuf = Buffer.from(String(signatureObj.signature), "base64");
    const ok = verify(null, payload, candidatePub, sigBuf);
    if (!ok) {
      return {
        status: "invalid",
        valid: false,
        trusted: false,
        keyId: computeKeyId(candidatePub),
        message: "Cryptographic Ed25519 signature check failed — file may be corrupted or tampered.",
      };
    }
    const keyId = computeKeyId(candidatePub);
    const pinned = Boolean(registry[keyId] && registry[keyId].trim() === candidatePub.trim());
    return {
      status: pinned ? "verified_trusted" : "signed_author",
      valid: true,
      trusted: pinned,
      keyId,
      message: pinned
        ? `Ed25519 signature verified by pinned trusted key (${keyId}).`
        : `Valid Ed25519 author signature (key ${keyId}).`,
    };
  } catch (err) {
    return {
      status: "invalid",
      valid: false,
      trusted: false,
      keyId: signatureObj.keyId ?? null,
      message: `Invalid Ed25519 signature data: ${err?.message || "verification error"}`,
    };
  }
}
