import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel4-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { ensureReady, closeDb } = await import("../src/db/index.js");
const { getSecretProtectionSummary, sealSecretsObject, unsealSecretsObject } = await import("../src/lib/keychain.js");
const { generateSigningKeyPair } = await import("../src/packs/signing.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { appendReleaseLogEntry, verifyReleaseLog } = await import("../src/packs/transparency.js");

test.after(async () => {
  delete process.env.MENTIQ_KEYCHAIN_MASTER;
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("OS Keychain master secret upgrades AES-256-GCM envelope to v2 while preserving v1 backward compatibility", () => {
  delete process.env.MENTIQ_KEYCHAIN_MASTER;
  const legacyV1 = sealSecretsObject({ cloudApiKey: "sk-legacy-v1" }, tmpDir);
  assert.equal(legacyV1.__enc, "aes-256-gcm-v1");
  assert.equal(getSecretProtectionSummary().electronSafeStorageActive, false);

  process.env.MENTIQ_KEYCHAIN_MASTER = "a".repeat(64);
  assert.equal(getSecretProtectionSummary().electronSafeStorageActive, true);
  assert.equal(unsealSecretsObject(legacyV1, tmpDir).cloudApiKey, "sk-legacy-v1");

  const v2 = sealSecretsObject({ cloudApiKey: "sk-keychain-v2" }, tmpDir);
  assert.equal(v2.__enc, "aes-256-gcm-v2-keychain");
  assert.equal(JSON.stringify(v2).includes("sk-keychain-v2"), false);
  assert.equal(unsealSecretsObject(v2, tmpDir).cloudApiKey, "sk-keychain-v2");

  // Wrong master key or missing master key must refuse decryption
  process.env.MENTIQ_KEYCHAIN_MASTER = "b".repeat(64);
  assert.throws(() => unsealSecretsObject(v2, tmpDir));
  delete process.env.MENTIQ_KEYCHAIN_MASTER;
  assert.throws(() => unsealSecretsObject(v2, tmpDir), /desktop keychain/i);
});

test("Hash-chained release transparency log verifies Ed25519 entries, catalog inclusion, and detects tampering", () => {
  const kp = generateSigningKeyPair();
  let log = { format: 1, entries: [] };
  log = appendReleaseLogEntry(log, { packId: "pack-a", version: "1.0.0", sha256: "11".repeat(32), author: "Team A" }, kp);
  log = appendReleaseLogEntry(log, { packId: "pack-b", version: "1.0.0", sha256: "22".repeat(32), author: "Team B" }, kp);

  const ok = verifyReleaseLog(log);
  assert.equal(ok.valid, true);
  assert.equal(ok.totalEntries, 2);

  // Tamper entry 0 sha256 without updating hashes -> chain verification must fail
  const tampered = structuredClone(log);
  tampered.entries[0].sha256 = "ff".repeat(32);
  const bad = verifyReleaseLog(tampered);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors[0].includes("Tampered entryHash"));

  // Real repository packs/release-log.json matches packs/catalog.json across all 10 packs
  const catalog = JSON.parse(readFileSync(new URL("../packs/catalog.json", import.meta.url), "utf8"));
  const repoLog = JSON.parse(readFileSync(new URL("../packs/release-log.json", import.meta.url), "utf8"));
  const repoCheck = verifyReleaseLog(repoLog);
  assert.equal(repoCheck.valid, true);
  assert.ok(catalog.packs.length >= 10);
  for (const p of catalog.packs) {
    assert.equal(repoCheck.verifiedPackMap[`${p.id}@${p.version}`]?.sha256, p.sha256);
  }
});

test("Bundled Engineering Mathematics, COA, and Class 12 Physics packs co-install in isolated subjects", async () => {
  await ensureReady();
  const em = parsePack(JSON.parse(readFileSync(new URL("../packs/engineering-mathematics-btech.json", import.meta.url), "utf8")));
  const coa = parsePack(JSON.parse(readFileSync(new URL("../packs/computer-architecture-btech.json", import.meta.url), "utf8")));
  const p12 = parsePack(JSON.parse(readFileSync(new URL("../packs/class12-physics.json", import.meta.url), "utf8")));

  assert.ok(em.concepts.length >= 15 && em.questions.length >= 25);
  assert.ok(coa.concepts.length >= 15 && coa.questions.length >= 25);
  assert.ok(p12.concepts.length >= 15 && p12.questions.length >= 25);

  const r1 = await installBundledPack("engineering-mathematics-btech");
  const r2 = await installBundledPack("computer-architecture-btech");
  const r3 = await installBundledPack("class12-physics");
  assert.ok(r1.subjectId && r2.subjectId && r3.subjectId);
  assert.equal(new Set([r1.subjectId, r2.subjectId, r3.subjectId]).size, 3);
});
