import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel5-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { ensureReady, closeDb } = await import("../src/db/index.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { generateSigningKeyPair } = await import("../src/packs/signing.js");
const { unpackMentiqArchive, cleanStagingDir } = await import("../src/packs/archive.js");
const { verifyReleaseLog } = await import("../src/packs/transparency.js");
const { buildStaticCommunityHub } = await import("../src/packs/hub.js");
const {
  computeDftSpectrum,
  computeFirstOrderBode,
  computeSecondOrderBode,
  sampleCompositeSignal,
} = await import("../src/engine/signalProcessing.js");
const { simulateSequentialWaveforms } = await import("../src/engine/sequentialLogic.js");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("DFT Spectrum & Bode Frequency Response compute accurate spectral bins, -3 dB cutoff, and RLC resonance", () => {
  const sig = sampleCompositeSignal(
    [
      { amp: 1.0, freq: 3 },
      { amp: 0.6, freq: 7 },
    ],
    32,
    32,
  );
  const dft = computeDftSpectrum(sig.samples, sig.fs);
  const bin3 = dft.find((b) => Math.round(b.freqHz) === 3);
  const bin7 = dft.find((b) => Math.round(b.freqHz) === 7);
  const bin5 = dft.find((b) => Math.round(b.freqHz) === 5);

  assert.ok(Math.abs(bin3.amplitude - 1.0) < 0.02);
  assert.ok(Math.abs(bin7.amplitude - 0.6) < 0.02);
  assert.ok(bin5.amplitude < 0.01);

  const bode1 = computeFirstOrderBode(100, 0, 4, 41);
  const atCutoff = bode1.find((p) => Math.abs(p.freqHz - 100) < 1);
  const atDecade = bode1.find((p) => Math.abs(p.freqHz - 1000) < 5);
  assert.ok(Math.abs(atCutoff.magDb - -3.01) < 0.05);
  assert.ok(Math.abs(atDecade.magDb - -20.04) < 0.15);

  const bode2 = computeSecondOrderBode(100, 0.2, 0, 4, 41);
  const peak = bode2.find((p) => Math.abs(p.freqHz - 100) < 1);
  assert.ok(peak.magDb > 6);
});

test("Sequential flip-flop and 4-bit ripple counter waveforms evaluate clock edges deterministically", () => {
  const dSim = simulateSequentialWaveforms("d-ff", [1, 0, 1, 1]);
  assert.deepEqual(
    dSim.cycles.map((c) => c.q),
    [1, 0, 1, 1],
  );

  const jkSim = simulateSequentialWaveforms("jk-ff", [1, 1, 0, 0], [0, 1, 0, 1]);
  assert.deepEqual(
    jkSim.cycles.map((c) => c.q),
    [1, 0, 0, 0],
  );

  const srInvalid = simulateSequentialWaveforms("sr", [1], [1]);
  assert.equal(srInvalid.cycles[0].invalid, true);

  const ripple = simulateSequentialWaveforms("ripple-4bit", [0, 0, 0, 0, 0]);
  assert.deepEqual(
    ripple.cycles.map((c) => c.count),
    [1, 2, 3, 4, 5],
  );
});

test("Static Community Hub builds signed .mentiqpack catalog, verified release-log, and static index.html", async () => {
  const srcSubset = path.join(tmpDir, "src-packs");
  const hubOut = path.join(tmpDir, "out-hub");
  const kp = generateSigningKeyPair();

  // Test with signals-systems-btech subset for fast deterministic hub generation
  const sigJson = readFileSync(new URL("../packs/signals-systems-btech.json", import.meta.url), "utf8");
  const fsMod = await import("node:fs");
  fsMod.mkdirSync(srcSubset, { recursive: true });
  writeFileSync(path.join(srcSubset, "signals-systems-btech.json"), sigJson, "utf8");

  const summary = await buildStaticCommunityHub(srcSubset, hubOut, {
    baseUrl: "https://hub.example.org/mentiq",
    signingKey: kp,
  });
  assert.equal(summary.packCount, 1);
  assert.ok(existsSync(path.join(hubOut, "index.html")));

  const catalog = JSON.parse(readFileSync(path.join(hubOut, "catalog.json"), "utf8"));
  assert.equal(catalog.packs[0].url, "https://hub.example.org/mentiq/packs/signals-systems-btech-v1.0.0.mentiqpack");
  assert.equal(catalog.packs[0].signed, true);

  const log = JSON.parse(readFileSync(path.join(hubOut, "release-log.json"), "utf8"));
  const check = verifyReleaseLog(log);
  assert.equal(check.valid, true);

  const archiveBytes = readFileSync(path.join(hubOut, "packs", "signals-systems-btech-v1.0.0.mentiqpack"));
  const unpacked = await unpackMentiqArchive(archiveBytes);
  cleanStagingDir(unpacked.stagingDir);
  assert.equal(unpacked.signatureVerification.status, "signed_author");
  assert.equal(unpacked.signatureVerification.valid, true);
});

test("Bundled Signals & Systems and Class 12 Chemistry packs co-install in isolated subjects", async () => {
  await ensureReady();
  const ss = parsePack(JSON.parse(readFileSync(new URL("../packs/signals-systems-btech.json", import.meta.url), "utf8")));
  const ch = parsePack(JSON.parse(readFileSync(new URL("../packs/class12-chemistry.json", import.meta.url), "utf8")));
  assert.ok(ss.concepts.length >= 15 && ss.questions.length >= 25);
  assert.ok(ch.concepts.length >= 15 && ch.questions.length >= 25);

  const r1 = await installBundledPack("signals-systems-btech");
  const r2 = await installBundledPack("class12-chemistry");
  assert.ok(r1.subjectId && r2.subjectId);
  assert.notEqual(r1.subjectId, r2.subjectId);
});
