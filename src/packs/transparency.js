import { createHash, sign, verify } from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

export function computeReleaseEntryHash(entry) {
  const canonical = JSON.stringify({
    index: Number(entry.index),
    prevHash: String(entry.prevHash || GENESIS_HASH),
    packId: String(entry.packId || ""),
    version: String(entry.version || ""),
    sha256: String(entry.sha256 || ""),
    reviewStatus: String(entry.reviewStatus || "official"),
    author: String(entry.author || ""),
    keyId: entry.keyId ? String(entry.keyId) : null,
    timestamp: String(entry.timestamp || ""),
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function appendReleaseLogEntry(logObj, entryInput, signingKey = null) {
  const base = logObj && Array.isArray(logObj.entries) ? structuredClone(logObj) : { format: 1, entries: [] };
  const check = verifyReleaseLog(base);
  if (!check.valid) {
    throw new Error(`Cannot append to corrupted release log: ${check.errors[0]}`);
  }
  const prev = base.entries[base.entries.length - 1];
  const entry = {
    index: base.entries.length,
    prevHash: prev ? prev.entryHash : GENESIS_HASH,
    packId: String(entryInput.packId || ""),
    version: String(entryInput.version || ""),
    sha256: String(entryInput.sha256 || ""),
    reviewStatus: String(entryInput.reviewStatus || "official"),
    author: String(entryInput.author || ""),
    keyId: entryInput.keyId || signingKey?.keyId || null,
    timestamp: entryInput.timestamp || new Date().toISOString(),
  };
  entry.entryHash = computeReleaseEntryHash(entry);
  if (signingKey?.privateKey) {
    entry.signature = sign(null, Buffer.from(entry.entryHash, "utf8"), signingKey.privateKey).toString("base64");
    if (signingKey.publicKey) entry.publicKey = signingKey.publicKey;
  }
  base.entries.push(entry);
  return base;
}

export function verifyReleaseLog(logObj, { trustedKeys = null } = {}) {
  const errors = [];
  if (!logObj || logObj.format !== 1 || !Array.isArray(logObj.entries)) {
    return { valid: false, totalEntries: 0, headHash: GENESIS_HASH, errors: ["Invalid release log format."], verifiedPackMap: {} };
  }

  let expectedPrev = GENESIS_HASH;
  const verifiedPackMap = {};

  for (let i = 0; i < logObj.entries.length; i += 1) {
    const e = logObj.entries[i];
    if (Number(e.index) !== i) {
      errors.push(`Entry ${i} has out-of-order index ${e.index}.`);
      break;
    }
    if (e.prevHash !== expectedPrev) {
      errors.push(`Hash chain broken at index ${i} (${e.packId}): expected prevHash ${expectedPrev.slice(0, 12)}, got ${String(e.prevHash).slice(0, 12)}.`);
      break;
    }
    const recomputed = computeReleaseEntryHash(e);
    if (recomputed !== e.entryHash) {
      errors.push(`Tampered entryHash at index ${i} (${e.packId} v${e.version}).`);
      break;
    }
    if (e.signature) {
      const pub = e.publicKey || (trustedKeys && e.keyId ? trustedKeys[e.keyId] : null);
      if (!pub) {
        errors.push(`Entry ${i} (${e.packId}) carries a signature with no available public key.`);
        break;
      }
      const sigOk = verify(null, Buffer.from(e.entryHash, "utf8"), pub, Buffer.from(String(e.signature), "base64"));
      if (!sigOk) {
        errors.push(`Invalid Ed25519 signature at release log index ${i} (${e.packId}).`);
        break;
      }
    }
    expectedPrev = e.entryHash;
    verifiedPackMap[`${e.packId}@${e.version}`] = {
      index: i,
      sha256: e.sha256,
      entryHash: e.entryHash,
      signed: Boolean(e.signature),
    };
  }

  return {
    valid: errors.length === 0,
    totalEntries: logObj.entries.length,
    headHash: expectedPrev,
    errors,
    verifiedPackMap,
  };
}

/**
 * Updates an append-only release log cleanly from packs/catalog.json without mutating prior hashes.
 */
export function syncReleaseLogWithCatalog(catalogObj, existingLog = null) {
  let log = existingLog && Array.isArray(existingLog.entries) ? structuredClone(existingLog) : { format: 1, entries: [] };
  const initialCheck = verifyReleaseLog(log);
  if (!initialCheck.valid) {
    log = { format: 1, entries: [] };
  }
  const seen = new Set(log.entries.map((e) => `${e.packId}@${e.version}:${e.sha256}`));
  for (const pack of catalogObj?.packs ?? []) {
    const key = `${pack.id}@${pack.version}:${pack.sha256}`;
    if (!seen.has(key)) {
      log = appendReleaseLogEntry(log, {
        packId: pack.id,
        version: pack.version,
        sha256: pack.sha256,
        reviewStatus: pack.reviewStatus ?? "official",
        author: pack.author,
      });
      seen.add(key);
    }
  }
  return log;
}
