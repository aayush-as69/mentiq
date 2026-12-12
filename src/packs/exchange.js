import { createHash } from "node:crypto";
import { cleanStagingDir, unpackMentiqArchive } from "./archive.js";

/**
 * Deterministic short pairing verification code for peer-to-peer .mentiqpack archive exchange.
 * Allows two offline students to compare a 6-character checksum fingerprint + Ed25519 keyId before installing.
 */
export function computeTransferFingerprint(bytes) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const pairingCode = `${sha256.slice(0, 3)}-${sha256.slice(3, 6)}`.toUpperCase();
  return { sha256, pairingCode, bytes: buf.length };
}

export async function verifyPeerTransferArchive(bytes, expectedPairingCode = null) {
  const fp = computeTransferFingerprint(bytes);
  if (expectedPairingCode && String(expectedPairingCode).trim().toUpperCase() !== fp.pairingCode) {
    throw new Error(`Peer transfer pairing code mismatch (expected ${expectedPairingCode}, got ${fp.pairingCode}).`);
  }
  const unpacked = await unpackMentiqArchive(bytes);
  cleanStagingDir(unpacked.stagingDir);
  return {
    ...fp,
    packId: unpacked.pack.id,
    version: unpacked.pack.version,
    name: unpacked.pack.name,
    signature: unpacked.signatureVerification,
  };
}
