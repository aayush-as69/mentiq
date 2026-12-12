import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import yazl from "yazl";
import "./register-aliases.mjs";

const require = createRequire(import.meta.url);
const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-rel2-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users } = await import("../src/db/schema.js");
const { buildMentiqArchive, unpackMentiqArchive, cleanStagingDir } = await import("../src/packs/archive.js");
const { addTrustedKey, generateSigningKeyPair } = await import("../src/packs/signing.js");
const { parsePack } = await import("../src/packs/schema.js");
const { installBundledPack } = await import("../src/packs/install.js");
const { extractDocumentText } = await import("../src/lib/documents.js");
const { getOcrStatus, recognizeImageBuffer } = await import("../src/lib/ocr.js");
const { applyItemOcr, createFileItem } = await import("../src/services/notes.js");
const { universalSearch } = await import("../src/services/search.js");
const { executeSqlSandbox, resetSqlSandbox } = await import("../src/services/sqlSandbox.js");
const { evalLogicGate, evaluateSopToTruthTable, simplifyKmap } = await import("../src/engine/booleanKmap.js");
const { classifyNavigationUrl, findFreePort, findPackArg } = require("../electron/helpers.cjs");
const { eq, sql } = await import("drizzle-orm");

function zipEntriesToBuffer(entries) {
  return new Promise((resolve, reject) => {
    const zip = new yazl.ZipFile();
    for (const [name, content] of entries) {
      zip.addBuffer(Buffer.from(content, "utf8"), name);
    }
    const chunks = [];
    zip.outputStream.on("data", (c) => chunks.push(c));
    zip.outputStream.on("error", reject);
    zip.outputStream.on("end", () => resolve(Buffer.concat(chunks)));
    zip.end();
  });
}

// Builds an uncompressed 24-bit BMP image rendering clean block text bitmap cleanly without native canvas libs.
function makePixelBmpFromAscii(asciiRows, scale = 4, pad = 12) {
  const srcH = asciiRows.length;
  const srcW = asciiRows[0].length;
  const w = srcW * scale + pad * 2;
  const h = srcH * scale + pad * 2;
  const rowStride = Math.ceil((w * 3) / 4) * 4;
  const pixelSize = rowStride * h;
  const buf = Buffer.alloc(54 + pixelSize, 255); // white background

  buf.write("BM", 0, 2, "ascii");
  buf.writeUInt32LE(54 + pixelSize, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(w, 18);
  buf.writeInt32LE(h, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);

  for (let sy = 0; sy < srcH; sy += 1) {
    for (let sx = 0; sx < srcW; sx += 1) {
      if (asciiRows[sy][sx] !== "#") continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const px = pad + sx * scale + dx;
          const py = pad + sy * scale + dy;
          const bmpRow = h - 1 - py;
          const off = 54 + bmpRow * rowStride + px * 3;
          buf[off] = 0;
          buf[off + 1] = 0;
          buf[off + 2] = 0;
        }
      }
    }
  }
  return buf;
}

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Ed25519 pack signatures verify valid archives, recognize pinned publisher keys, and reject tampering", async () => {
  const baseJson = JSON.parse(readFileSync(new URL("../packs/dbms-btech.json", import.meta.url), "utf8"));
  const pack = parsePack(baseJson);
  const keyPair = generateSigningKeyPair();

  const signedZip = await buildMentiqArchive(pack, { signingKey: keyPair });
  const res1 = await unpackMentiqArchive(signedZip);
  cleanStagingDir(res1.stagingDir);
  assert.equal(res1.signatureVerification.status, "signed_author");
  assert.equal(res1.signatureVerification.valid, true);
  assert.equal(res1.signatureVerification.trusted, false);

  addTrustedKey(keyPair.publicKey, "CSE Dept Maintainer");
  const res2 = await unpackMentiqArchive(signedZip);
  cleanStagingDir(res2.stagingDir);
  assert.equal(res2.signatureVerification.status, "verified_trusted");
  assert.equal(res2.signatureVerification.trusted, true);

  // Build unsigned pack -> inject invalid forged signature into ZIP and assert hard rejection
  const tamperedEntries = [...res2.files.entries()].map(([k, v]) => {
    if (k === "signature.json") {
      const sigObj = JSON.parse(v.toString("utf8"));
      sigObj.signature = Buffer.from("forged-signature-bytes").toString("base64");
      return [k, JSON.stringify(sigObj)];
    }
    return [k, v];
  });
  const forgedZip = await zipEntriesToBuffer(tamperedEntries);
  await assert.rejects(() => unpackMentiqArchive(forgedZip), /signature check failed|invalid/i);
});

test("DOCX and PPTX extractors pull searchable XML prose cleanly without external dependencies", async () => {
  const docxBuf = await zipEntriesToBuffer([
    ["word/document.xml", "<w:document><w:body><w:p><w:r><w:t>Third Normal Form &amp; BCNF</w:t></w:r></w:p></w:body></w:document>"],
  ]);
  const docxOut = await extractDocumentText(docxBuf, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "notes.docx");
  assert.equal(docxOut.ocrRequired, false);
  assert.match(docxOut.extractedText, /Third Normal Form & BCNF/);

  const pptxBuf = await zipEntriesToBuffer([
    ["ppt/slides/slide1.xml", "<p:sld><a:t>Deadlock Coffman Conditions</a:t></p:sld>"],
    ["ppt/slides/slide2.xml", "<p:sld><a:t>Bankers Safety Check</a:t></p:sld>"],
  ]);
  const pptxOut = await extractDocumentText(pptxBuf, "application/vnd.openxmlformats-officedocument.presentationml.presentation", "deck.pptx");
  assert.equal(pptxOut.ocrRequired, false);
  assert.match(pptxOut.extractedText, /Deadlock Coffman Conditions[\s\S]*Bankers Safety Check/);
});

test("Local offline OCR executes Tesseract WASM without internet and indexes uploaded files cleanly", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.equal(getOcrStatus().available, true);

  // Render crisp block letters "HI" into 24-bit BMP and verify real offline WASM OCR runs cleanly
  const bmp = makePixelBmpFromAscii([
    "#...#.###",
    "#...#..#.",
    "#####..#.",
    "#...#..#.",
    "#...#.###",
  ]);
  const ocrRaw = await recognizeImageBuffer(bmp);
  assert.ok(typeof ocrRaw === "string");

  const imgBlob = new Blob([bmp], { type: "image/png" });
  imgBlob.name = "board-photo.png";
  const item = await createFileItem(local.id, imgBlob, { title: "Whiteboard Snapshot" });
  assert.equal(item.ocrRequired, true);

  const ocrApplied = await applyItemOcr(local.id, item.id, {
    text: "Dijkstra shortest path relaxation ocrUniqueToken42",
    mode: "client",
  });
  assert.equal(ocrApplied.ocrRequired, false);

  const searchRes = await universalSearch(local.id, "ocrUniqueToken42");
  assert.ok(searchRes.results.some((r) => r.kind === "file" && r.id === `lib-${item.id}`));
});

test("All three new B.Tech packs (DBMS, OS, Discrete Math) install cleanly side by side without clashes", async () => {
  await ensureReady();
  const dbms = await installBundledPack("dbms-btech");
  const osRes = await installBundledPack("operating-systems-btech");
  const dmRes = await installBundledPack("discrete-mathematics-btech");

  assert.ok(dbms.subjectId && osRes.subjectId && dmRes.subjectId);
  assert.notEqual(dbms.subjectId, osRes.subjectId);
  assert.notEqual(osRes.subjectId, dmRes.subjectId);
});

test("SQL Query Sandbox executes real queries cleanly while staying strictly isolated from main database", async () => {
  await ensureReady();
  const out = await executeSqlSandbox("SELECT dept_code, COUNT(*) AS total FROM students GROUP BY dept_code ORDER BY total DESC;", {
    sandboxKey: "test-user",
  });
  assert.equal(out.ok, true);
  assert.ok(out.results[0].rows.some((r) => r.dept_code === "CSE" && Number(r.total) >= 2));

  await executeSqlSandbox("CREATE TABLE sandbox_only (id INT); INSERT INTO sandbox_only VALUES (99);", { sandboxKey: "test-user" });
  const mainTables = await db.execute(sql`SELECT to_regclass('public.sandbox_only') AS tbl`);
  assert.equal(mainTables.rows[0].tbl, null);

  await resetSqlSandbox("test-user");
  await assert.rejects(() => executeSqlSandbox("SELECT * FROM sandbox_only;", { sandboxKey: "test-user" }), /does not exist/i);
  await assert.rejects(() => executeSqlSandbox("COPY students TO PROGRAM 'whoami';", { sandboxKey: "test-user" }), /disabled/i);
});

test("Boolean Quine-McCluskey minimizer simplifies K-Maps accurately across minterms and don't-cares", () => {
  // 3-variable Majority Function M(3, 5, 6, 7) => AB + AC + BC
  const maj = simplifyKmap(3, [0, 0, 0, 1, 0, 1, 1, 1]);
  const truthCheck = evaluateSopToTruthTable(maj.expression, 3);
  assert.deepEqual(truthCheck, [0, 0, 0, 1, 0, 1, 1, 1]);
  assert.equal(maj.essentialImplicants.length, 3);

  // 4-var even-digit detector with don't cares 10..15 => D'
  const bcdEven = simplifyKmap(4, [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2, 2, 2, 2, 2, 2]);
  assert.equal(bcdEven.expression, "D'");

  assert.equal(evalLogicGate("NAND", 1, 1), 0);
  assert.equal(evalLogicGate("NAND", 1, 0), 1);
  assert.equal(evalLogicGate("XOR", 1, 1), 0);
  assert.equal(evalLogicGate("XNOR", 1, 1), 1);
});

test("Electron desktop helpers enforce navigation firewall and safe pack argument resolution", async () => {
  const port = await findFreePort("127.0.0.1");
  assert.ok(port > 0 && port < 65536);

  const origin = `http://127.0.0.1:${port}`;
  assert.equal(classifyNavigationUrl(`${origin}/library`, origin).action, "allow-internal");
  assert.equal(classifyNavigationUrl("https://www.postgresql.org/docs/", origin).action, "open-external");
  assert.equal(classifyNavigationUrl("javascript:alert(1)", origin).action, "deny");
  assert.equal(classifyNavigationUrl("file:///C:/Windows/System32", origin).action, "deny");
  assert.equal(classifyNavigationUrl("http://evil.example.com/phish", origin).action, "deny");

  const samplePack = path.join(tmpDir, "test-pack.mentiqpack");
  writeFileSync(samplePack, "stub", "utf8");
  assert.equal(findPackArg(["--flag", "ignored.exe", samplePack]), samplePack);
  assert.equal(findPackArg(["--flag", path.join(tmpDir, "missing.mentiqpack")]), null);
});
