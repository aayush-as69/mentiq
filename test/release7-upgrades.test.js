import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel7-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { ensureReady, closeDb } = await import("../src/db/index.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { buildStaticCommunityHub, verifyStaticCommunityHub } = await import("../src/packs/hub.js");
const { simulatePidLoop } = await import("../src/engine/controlSystems.js");
const { computeConfusionMetrics, fitGradientDescent } = await import("../src/engine/mlLab.js");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("ML Gradient Descent converges on linear targets, applies L2 shrinkage, and computes F1 metrics", () => {
  const pts = [
    { x: 1, y: 3 },
    { x: 2, y: 5 },
    { x: 3, y: 7 },
    { x: 4, y: 9 },
  ];
  const ols = fitGradientDescent(pts, { lr: 0.05, epochs: 120, l2: 0 });
  assert.ok(ols.history[0].mse > ols.finalMse);
  assert.ok(Math.abs(ols.w - 2) < 0.15);
  assert.ok(Math.abs(ols.b - 1) < 0.35);

  const ridge = fitGradientDescent(pts, { lr: 0.05, epochs: 120, l2: 1.5 });
  assert.ok(ridge.w < ols.w);

  const cm = computeConfusionMetrics({ tp: 40, fp: 10, fn: 10, tn: 40 });
  assert.equal(cm.accuracy, 80);
  assert.equal(cm.precision, 80);
  assert.equal(cm.recall, 80);
  assert.equal(cm.specificity, 80);
  assert.equal(cm.f1, 80);
});

test("Closed-loop PID tuner tracks unit step with integral zero steady-state offset", () => {
  const pid = simulatePidLoop({ kp: 2.0, ki: 1.5, kd: 0.3, wn: 3, zeta: 0.5, duration: 8 });
  assert.ok(pid.points.length > 20);
  assert.ok(pid.steadyStateError < 0.05);
});

test("Static Community Hub mirror verifier validates archives and rejects corrupted .mentiqpack bytes", async () => {
  const srcSubset = path.join(tmpDir, "hub-src");
  const hubOut = path.join(tmpDir, "hub-out");
  mkdirSync(srcSubset, { recursive: true });
  writeFileSync(
    path.join(srcSubset, "machine-learning-btech.json"),
    readFileSync(new URL("../packs/machine-learning-btech.json", import.meta.url), "utf8"),
    "utf8",
  );

  await buildStaticCommunityHub(srcSubset, hubOut, {});
  const ok = await verifyStaticCommunityHub(hubOut);
  assert.equal(ok.valid, true);
  assert.equal(ok.packCount, 1);

  const archivePath = path.join(hubOut, "packs", "machine-learning-btech-v1.0.0.mentiqpack");
  const bytes = Buffer.from(readFileSync(archivePath));
  bytes[bytes.length - 10] ^= 0xff;
  writeFileSync(archivePath, bytes);
  await assert.rejects(() => verifyStaticCommunityHub(hubOut), /SHA-256 mismatch/i);
});

test("Bundled Machine Learning Foundations and Class 12 Biology packs co-install in isolated subjects", async () => {
  await ensureReady();
  const ml = parsePack(JSON.parse(readFileSync(new URL("../packs/machine-learning-btech.json", import.meta.url), "utf8")));
  const bio = parsePack(JSON.parse(readFileSync(new URL("../packs/class12-biology.json", import.meta.url), "utf8")));
  assert.ok(ml.concepts.length >= 15 && ml.questions.length >= 25);
  assert.ok(bio.concepts.length >= 15 && bio.questions.length >= 25);

  const r1 = await installBundledPack("machine-learning-btech");
  const r2 = await installBundledPack("class12-biology");
  assert.ok(r1.subjectId && r2.subjectId);
  assert.notEqual(r1.subjectId, r2.subjectId);
});
