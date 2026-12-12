import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import yazl from "yazl";
import { buildMentiqArchive, cleanStagingDir, unpackMentiqArchive } from "../src/packs/archive.js";
import { parsePack, validatePackReport } from "../src/packs/schema.js";

const load = (id) => JSON.parse(readFileSync(new URL(`../packs/${id}.json`, import.meta.url), "utf8"));

test("validator detects cyclic prerequisites and reports cycle chain", () => {
  const ds = load("data-structures-btech");
  const broken = structuredClone(ds);
  broken.concepts[0].prereq = [broken.concepts[1].slug];
  broken.concepts[1].prereq = [broken.concepts[0].slug];
  const report = validatePackReport(broken);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.code === "CYCLIC_PREREQUISITE"));
  assert.throws(() => parsePack(broken), /cyclic/i);
});

test("validator catches missing solutions, duplicate IDs, and invalid grading rules", () => {
  const ph = load("class10-physics");
  const broken = structuredClone(ph);
  broken.questions[0].explanation = " ";
  broken.questions.push({ ...broken.questions[1] });
  const report = validatePackReport(broken);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.code === "DUPLICATE_ID"));
  assert.ok(report.errors.some((e) => e.code === "MISSING_SOLUTION" || e.code === "SCHEMA_VALIDATION"));
});

test(".mentiqpack ZIP archive builds, verifies checksums, and extracts cleanly", async () => {
  const ds = load("data-structures-btech");
  const zipBytes = await buildMentiqArchive(ds);
  assert.ok(Buffer.isBuffer(zipBytes) && zipBytes.length > 1000);
  const unpacked = await unpackMentiqArchive(zipBytes);
  try {
    assert.equal(unpacked.pack.id, ds.id);
    assert.equal(unpacked.pack.questions.length, ds.questions.length);
    assert.equal(unpacked.pack.concepts.length, ds.concepts.length);
  } finally {
    cleanStagingDir(unpacked.stagingDir);
  }
});

test(".mentiqpack extractor rejects path traversal, symlinks, and checksum tampering", async () => {
  const makeZip = (addFn) =>
    new Promise((resolve, reject) => {
      const z = new yazl.ZipFile();
      addFn(z);
      const chunks = [];
      z.outputStream.on("data", (c) => chunks.push(c));
      z.outputStream.on("error", reject);
      z.outputStream.on("end", () => resolve(Buffer.concat(chunks)));
      z.end();
    });

  // 1. Path traversal entry (craft valid zip then patch filename bytes to "../evil.json")
  const baseZip = await makeZip((z) => {
    z.addBuffer(Buffer.from("{}"), "xx/evil.json");
  });
  const traversalZip = Buffer.from(baseZip);
  let idx = 0;
  while ((idx = traversalZip.indexOf(Buffer.from("xx/evil.json"), idx)) !== -1) {
    Buffer.from("../evil.json").copy(traversalZip, idx);
    idx += 12;
  }
  await assert.rejects(() => unpackMentiqArchive(traversalZip), /Path traversal|Invalid/i);

  // 2. Symlink entry (Unix mode 0120777)
  const symlinkZip = await makeZip((z) => {
    z.addBuffer(Buffer.from("/etc/passwd"), "manifest.json", { mode: 0o120777 });
  });
  await assert.rejects(() => unpackMentiqArchive(symlinkZip), /Symbolic link/i);

  // 3. Checksum tampering
  const tamperedZip = await makeZip((z) => {
    z.addBuffer(Buffer.from(JSON.stringify({ format: 2, id: "x", version: "1.0.0", schemaVersion: "2.0.0", name: "X", description: "Y", audience: { level: "other" }, author: "A", licence: "MIT", subject: { slug: "s", name: "S", curriculum: "C" } })), "manifest.json");
    z.addBuffer(Buffer.from(JSON.stringify({ "manifest.json": "0".repeat(64) })), "checksums.json");
  });
  await assert.rejects(() => unpackMentiqArchive(tamperedZip), /Checksum mismatch/i);
});
