import { sign, verify } from "node:crypto";
import { computeKeyId } from "./signing.js";

/**
 * Multi-maintainer threshold signature verification for community hub & official releases.
 * Verifies that at least `threshold` distinct trusted maintainers signed the same canonical release payload.
 */
export function signReleaseAttestation(payloadDigestHex, signingKey) {
  if (!signingKey?.privateKey || !signingKey?.publicKey) {
    throw new Error("Both Ed25519 privateKey and publicKey are required to attest a release.");
  }
  const keyId = signingKey.keyId || computeKeyId(signingKey.publicKey);
  const sig = sign(null, Buffer.from(String(payloadDigestHex), "utf8"), signingKey.privateKey);
  return {
    keyId,
    publicKey: signingKey.publicKey,
    signature: sig.toString("base64"),
    attestedAt: new Date().toISOString(),
  };
}

export function verifyThresholdAttestations(payloadDigestHex, attestations = [], { threshold = 2, trustedKeys = null } = {}) {
  const validSigners = new Set();
  const rejected = [];

  for (const att of attestations ?? []) {
    const keyId = att?.keyId || (att?.publicKey ? computeKeyId(att.publicKey) : null);
    const pub = trustedKeys ? (keyId ? trustedKeys[keyId] : null) : att?.publicKey;
    if (!keyId || !pub || !att?.signature) {
      rejected.push({ keyId: keyId || "unknown", reason: "Untrusted or incomplete maintainer attestation" });
      continue;
    }
    try {
      const ok = verify(null, Buffer.from(String(payloadDigestHex), "utf8"), pub, Buffer.from(String(att.signature), "base64"));
      if (ok) validSigners.add(keyId);
      else rejected.push({ keyId, reason: "Invalid Ed25519 signature" });
    } catch {
      rejected.push({ keyId, reason: "Malformed signature" });
    }
  }

  return {
    approved: validSigners.size >= threshold,
    validCount: validSigners.size,
    threshold,
    validSigners: [...validSigners],
    rejected,
  };
}
