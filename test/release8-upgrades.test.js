import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel8-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { ensureReady, closeDb } = await import("../src/db/index.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { buildMentiqArchive } = await import("../src/packs/archive.js");
const { generateSigningKeyPair } = await import("../src/packs/signing.js");
const { computeTransferFingerprint, verifyPeerTransferArchive } = await import("../src/packs/exchange.js");
const { computeHardyWeinberg, computePunnettSquare, getVseprGeometry } = await import("../src/engine/bioChemLab.js");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Punnett Square, Hardy-Weinberg equilibrium, and VSEPR geometries compute exact biological & molecular values", () => {
  const cross = computePunnettSquare("Tt", "Tt");
  assert.deepEqual(cross.counts, { TT: 1, Tt: 2, tt: 1 });
  assert.equal(cross.phenotypicRatio, "3:1");

  const hw = computeHardyWeinberg(0.7);
  assert.equal(hw.q, 0.3);
  assert.equal(hw.p2, 0.49);
  assert.equal(hw.pq2, 0.42);
  assert.equal(hw.q2, 0.09);

  const tet = getVseprGeometry("tetrahedral");
  assert.equal(tet.shape, "Tetrahedral");
  assert.equal(tet.angle, "109.5°");
  assert.equal(tet.atoms.length, 5);

  const water = getVseprGeometry("bent-water");
  assert.equal(water.lonePairs, 2);
  assert.equal(water.angle, "104.5°");
});

test("Peer-to-peer .mentiqpack transfer bundle verifies 6-char pairing fingerprint and rejects mismatches", async () => {
  const raw = JSON.parse(readFileSync(new URL("../packs/distributed-systems-btech.json", import.meta.url), "utf8"));
  const pack = parsePack(raw);
  const kp = generateSigningKeyPair();
  const archive = await buildMentiqArchive(pack, { signingKey: kp });

  const fp = computeTransferFingerprint(archive);
  assert.match(fp.pairingCode, /^[0-9A-F]{3}-[0-9A-F]{3}$/);

  const verified = await verifyPeerTransferArchive(archive, fp.pairingCode);
  assert.equal(verified.packId, "distributed-systems-btech");
  assert.equal(verified.signature.status, "signed_author");
  assert.equal(verified.signature.valid, true);

  await assert.rejects(() => verifyPeerTransferArchive(archive, "000-000"), /pairing code mismatch/i);
});

test("Bundled Digital Signal Processing and Distributed Systems packs co-install in isolated subjects", async () => {
  await ensureReady();
  const dsp = parsePack(JSON.parse(readFileSync(new URL("../packs/digital-signal-processing-btech.json", import.meta.url), "utf8")));
  const dsys = parsePack(JSON.parse(readFileSync(new URL("../packs/distributed-systems-btech.json", import.meta.url), "utf8")));
  assert.ok(dsp.concepts.length >= 15 && dsp.questions.length >= 25);
  assert.ok(dsys.concepts.length >= 15 && dsys.questions.length >= 25);

  const r1 = await installBundledPack("digital-signal-processing-btech");
  const r2 = await installBundledPack("distributed-systems-btech");
  assert.ok(r1.subjectId && r2.subjectId);
  assert.notEqual(r1.subjectId, r2.subjectId);
});
