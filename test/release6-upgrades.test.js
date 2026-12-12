import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel6-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { ensureReady, closeDb } = await import("../src/db/index.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { generateSigningKeyPair } = await import("../src/packs/signing.js");
const { signReleaseAttestation, verifyThresholdAttestations } = await import("../src/packs/multisig.js");
const { routhHurwitzTable, simulateSecondOrderStep } = await import("../src/engine/controlSystems.js");
const { balanceChemicalEquation, computeMolarMass } = await import("../src/engine/chemistryBalancer.js");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("2nd-order step response and Routh-Hurwitz criterion compute exact damping metrics and RHP poles", () => {
  const under = simulateSecondOrderStep(4, 0.5, 5, 61);
  assert.equal(under.regime, "Underdamped");
  assert.ok(Math.abs(under.overshootPct - 16.3) < 0.2);
  assert.equal(under.settlingTime, 2);
  assert.equal(under.points[0].y, 0);

  const crit = simulateSecondOrderStep(4, 1.0, 5, 61);
  assert.equal(crit.regime, "Critically Damped");
  assert.equal(crit.overshootPct, 0);

  const stable = routhHurwitzTable([1, 3, 2, 1]);
  assert.equal(stable.signChanges, 0);
  assert.equal(stable.status, "Asymptotically Stable");

  const unstable = routhHurwitzTable([1, 2, 1, 10]);
  assert.equal(unstable.signChanges, 2);
  assert.equal(unstable.status, "Unstable");
});

test("Chemical equation balancer & molar mass calculator solve redox equations and polyatomic formulas", () => {
  assert.equal(balanceChemicalEquation("Fe + O2 -> Fe2O3").balanced, "4 Fe + 3 O2 -> 2 Fe2O3");
  assert.equal(balanceChemicalEquation("C3H8 + O2 -> CO2 + H2O").balanced, "C3H8 + 5 O2 -> 3 CO2 + 4 H2O");
  assert.equal(
    balanceChemicalEquation("KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2").balanced,
    "2 KMnO4 + 16 HCl -> 2 KCl + 2 MnCl2 + 8 H2O + 5 Cl2",
  );

  assert.ok(Math.abs(computeMolarMass("H2SO4").molarMass - 98.08) < 0.05);
  assert.ok(Math.abs(computeMolarMass("Ca(OH)2").molarMass - 74.09) < 0.05);
});

test("Multi-maintainer threshold signatures enforce k-of-n trusted attestations and reject forgeries", () => {
  const digest = "ab".repeat(32);
  const m1 = generateSigningKeyPair();
  const m2 = generateSigningKeyPair();
  const rogue = generateSigningKeyPair();
  const trusted = { [m1.keyId]: m1.publicKey, [m2.keyId]: m2.publicKey };

  const att1 = signReleaseAttestation(digest, m1);
  const att2 = signReleaseAttestation(digest, m2);
  const attRogue = signReleaseAttestation(digest, rogue);

  const oneOnly = verifyThresholdAttestations(digest, [att1, attRogue], { threshold: 2, trustedKeys: trusted });
  assert.equal(oneOnly.approved, false);
  assert.equal(oneOnly.validCount, 1);

  const twoValid = verifyThresholdAttestations(digest, [att1, att2], { threshold: 2, trustedKeys: trusted });
  assert.equal(twoValid.approved, true);
  assert.equal(twoValid.validCount, 2);
});

test("Bundled Control Systems and Class 12 Mathematics packs co-install in isolated subjects", async () => {
  await ensureReady();
  const cs = parsePack(JSON.parse(readFileSync(new URL("../packs/control-systems-btech.json", import.meta.url), "utf8")));
  const m12 = parsePack(JSON.parse(readFileSync(new URL("../packs/class12-mathematics.json", import.meta.url), "utf8")));
  assert.ok(cs.concepts.length >= 15 && cs.questions.length >= 25);
  assert.ok(m12.concepts.length >= 15 && m12.questions.length >= 25);

  const r1 = await installBundledPack("control-systems-btech");
  const r2 = await installBundledPack("class12-mathematics");
  assert.ok(r1.subjectId && r2.subjectId);
  assert.notEqual(r1.subjectId, r2.subjectId);
});
