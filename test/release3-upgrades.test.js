import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { eq } from "drizzle-orm";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel3-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users } = await import("../src/db/schema.js");
const { sealSecretsObject, unsealSecretsObject } = await import("../src/lib/keychain.js");
const { getStoragePaths } = await import("../src/lib/storage.js");
const { readSecrets, writeSecrets, writeSettings } = await import("../src/lib/settings.js");
const { installCustomOcrLanguage, listOcrLanguages, readOcrTrainedData, sanitizeOcrLang } = await import("../src/lib/ocr.js");
const { addTrustedKey, generateSigningKeyPair } = await import("../src/packs/signing.js");
const { buildMentiqArchive, unpackMentiqArchive, cleanStagingDir } = await import("../src/packs/archive.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { addPackFromFile } = await import("../src/services/packs.js");
const { createStudioPack, exportStudioPack, generateAuthorSigningIdentity } = await import("../src/services/studio.js");
const { simulateCpuScheduling, simulatePageReplacement } = await import("../src/engine/osSimulators.js");
const { parseIpv4Subnet, splitCidrSubnets, traceBellmanFord } = await import("../src/engine/networkCalc.js");
const { bisectionMethod, evaluateMathExpr, newtonRaphson, simpsonIntegral } = await import("../src/engine/numericalMethods.js");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("AES-256-GCM secret vault seals secrets at rest and rejects tampering", () => {
  const payload = { cloudApiKey: "sk-local-vault-999111", customToken: "tok-secret" };
  const sealed = sealSecretsObject(payload, tmpDir);
  assert.equal(sealed.__enc, "aes-256-gcm-v1");
  const serialized = JSON.stringify(sealed);
  assert.equal(serialized.includes("sk-local-vault-999111"), false);

  const restored = unsealSecretsObject(sealed, tmpDir);
  assert.deepEqual(restored, payload);

  const tampered = { ...sealed, data: Buffer.from("corrupted-ciphertext").toString("base64") };
  assert.throws(() => unsealSecretsObject(tampered, tmpDir));

  writeSecrets({ cloudApiKey: "sk-disk-vault-777" }, tmpDir);
  const rawFile = readFileSync(getStoragePaths(tmpDir).secretsFile, "utf8");
  assert.equal(rawFile.includes("sk-disk-vault-777"), false);
  assert.equal(JSON.parse(rawFile).__enc, "aes-256-gcm-v1");
  assert.equal(readSecrets(tmpDir).cloudApiKey, "sk-disk-vault-777");
});

test("Strict signature policy blocks unsigned packs and accepts pinned Ed25519 exports from Pack Studio", async () => {
  await ensureReady();
  let [user] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  if (!user) {
    [user] = await db.insert(users).values({ name: "Release 3 Tester", isSample: false }).returning();
  }

  const project = await createStudioPack(user.id, {
    mode: "blank",
    packId: "rel3-signed-demo",
    title: "Release 3 Signed Demo",
    subjectName: "Distributed Systems",
    level: "university",
    author: "Test Maintainer",
  });

  const unsignedExport = await exportStudioPack(user.id, project.id, "mentiqpack", { signed: false });
  const identity = generateAuthorSigningIdentity();
  assert.ok(identity.keyId && identity.publicKey.includes("BEGIN PUBLIC KEY"));
  const signedExport = await exportStudioPack(user.id, project.id, "mentiqpack", { signed: true });
  const unpacked = await unpackMentiqArchive(signedExport.bytes);
  cleanStagingDir(unpacked.stagingDir);
  assert.equal(unpacked.signatureVerification.status, "signed_author");
  assert.equal(unpacked.signatureVerification.valid, true);

  writeSettings({ security: { requireSignedPacks: true } }, tmpDir);
  try {
    await assert.rejects(() => addPackFromFile(user.id, unsignedExport.bytes), /Strict Signature Policy/i);

    // Self-signed without pinned trust key must also fail under strict policy
    await assert.rejects(() => addPackFromFile(user.id, signedExport.bytes), /Strict Signature Policy/i);

    // Once author key is pinned trusted, signed export installs cleanly
    addTrustedKey(identity.publicKey, "Verified Studio Key", tmpDir);
    const installed = await addPackFromFile(user.id, signedExport.bytes);
    assert.ok(installed.subjectId && installed.installed === true);
    assert.equal(installed.signature?.status, "verified_trusted");
  } finally {
    writeSettings({ security: { requireSignedPacks: false } }, tmpDir);
  }
});

test("Multi-language OCR registry validates gzip .traineddata.gz files and blocks path traversal", () => {
  assert.equal(sanitizeOcrLang("hin.traineddata.gz"), "hin");
  assert.equal(sanitizeOcrLang("../../evil"), "eng");

  const validGz = gzipSync(randomBytes(2048));
  const installed = installCustomOcrLanguage("hin", validGz, tmpDir);
  assert.equal(installed.code, "hin");
  assert.equal(installed.custom, true);

  const langs = listOcrLanguages(tmpDir);
  assert.ok(langs.some((l) => l.code === "hin" && l.custom === true));
  const bytes = readOcrTrainedData("hin", tmpDir);
  assert.equal(Buffer.compare(bytes, validGz), 0);

  assert.throws(() => installCustomOcrLanguage("../evil", validGz, tmpDir), /Invalid OCR language code/i);
  assert.throws(() => installCustomOcrLanguage("fra", Buffer.alloc(2048, 0x20), tmpDir), /gzipped/i);
});

test("Bundled Computer Networks & Compiler Design packs co-install in isolated subjects", async () => {
  await ensureReady();
  const cn = parsePack(JSON.parse(readFileSync(new URL("../packs/computer-networks-btech.json", import.meta.url), "utf8")));
  const cd = parsePack(JSON.parse(readFileSync(new URL("../packs/compiler-design-btech.json", import.meta.url), "utf8")));
  assert.ok(cn.concepts.length >= 14 && cn.questions.length >= 20);
  assert.ok(cd.concepts.length >= 12 && cd.questions.length >= 20);

  const cnRes = await installBundledPack("computer-networks-btech");
  const cdRes = await installBundledPack("compiler-design-btech");
  assert.ok(cnRes.subjectId && cdRes.subjectId);
  assert.notEqual(cnRes.subjectId, cdRes.subjectId);
});

test("OS Scheduling & Page Replacement simulators compute accurate metrics", () => {
  const sample = [
    { pid: "P1", at: 0, bt: 7 },
    { pid: "P2", at: 2, bt: 4 },
    { pid: "P3", at: 4, bt: 1 },
    { pid: "P4", at: 5, bt: 4 },
  ];
  const fcfs = simulateCpuScheduling(sample, "fcfs");
  const srtf = simulateCpuScheduling(sample, "srtf");
  const rr = simulateCpuScheduling(sample, "rr", 2);

  assert.equal(fcfs.rows.length, 4);
  assert.ok(srtf.avgWt < fcfs.avgWt);
  assert.equal(rr.rows.find((r) => r.pid === "P1")?.ct, 16);

  const refs = "7 0 1 2 0 3 0 4 2 3 0 3 2";
  const fifo = simulatePageReplacement(refs, 3, "fifo");
  const opt = simulatePageReplacement(refs, 3, "opt");
  assert.equal(fifo.steps.length, 13);
  assert.ok(opt.totalFaults < fifo.totalFaults);
});

test("IPv4 CIDR calculator, VLSM splitter, and Bellman-Ford shortest-path tracer compute exact values", () => {
  const net = parseIpv4Subnet("192.168.10.75/26");
  assert.equal(net.mask, "255.255.255.192");
  assert.equal(net.networkId, "192.168.10.64");
  assert.equal(net.broadcastIp, "192.168.10.127");
  assert.equal(net.firstHost, "192.168.10.65");
  assert.equal(net.lastHost, "192.168.10.126");
  assert.equal(net.usableHosts, 62);

  const subs = splitCidrSubnets("192.168.10.0/24", 2);
  assert.deepEqual(
    subs.map((s) => `${s.networkId}/${s.prefix}`),
    ["192.168.10.0/26", "192.168.10.64/26", "192.168.10.128/26", "192.168.10.192/26"],
  );

  const rounds = traceBellmanFord(
    ["R0", "R1", "R2", "R3", "R4"],
    [
      { u: "R0", v: "R1", w: 2 },
      { u: "R0", v: "R2", w: 5 },
      { u: "R1", v: "R2", w: 2 },
      { u: "R1", v: "R3", w: 6 },
      { u: "R2", v: "R3", w: 1 },
      { u: "R3", v: "R4", w: 2 },
    ],
    "R0",
  );
  const last = rounds[rounds.length - 1];
  assert.equal(last.dist.R4, 7);
});

test("Numerical methods safe expression evaluator computes roots & integrals cleanly and blocks JS injection", () => {
  assert.equal(evaluateMathExpr("2*x^2 + cos(0)", 3), 19);
  const bi = bisectionMethod("x^3 - x - 2", 1, 2, 1e-4, 25);
  assert.ok(Math.abs(bi.root - 1.52138) < 1e-3);

  const nr = newtonRaphson("x^2 - 2", 1.5, 1e-6, 10);
  assert.ok(Math.abs(nr.root - Math.SQRT2) < 1e-5);

  const area = simpsonIntegral("x^2", 0, 3, 20);
  assert.ok(Math.abs(area - 9) < 1e-6);

  assert.throws(() => evaluateMathExpr("2; alert(1)", 0), /Unsupported mathematical symbol/i);
  assert.throws(() => evaluateMathExpr("process.exit(1)", 0), /Invalid number|Unknown identifier/i);
  assert.throws(() => evaluateMathExpr("globalThis", 0), /Unknown identifier/i);
});
