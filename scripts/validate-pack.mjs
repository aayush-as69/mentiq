#!/usr/bin/env node
/**
 * Standalone CI & community contributor study pack validator.
 * Validates .json packs or .mentiqpack archives (including checksum, path safety, JSON Schema, DAG cycles, and answer integrity).
 *
 * Usage: node scripts/validate-pack.mjs <file-or-directory>
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { isZipMagic, unpackMentiqArchive } from "../src/packs/archive.js";
import { validatePackReport } from "../src/packs/schema.js";

const target = process.argv[2] || "packs";

function collectTargets(p) {
  const st = statSync(p);
  if (st.isFile()) return [p];
  return readdirSync(p)
    .filter((f) => (f.endsWith(".json") && f !== "catalog.json" && f !== "release-log.json") || f.endsWith(".mentiqpack"))
    .map((f) => path.join(p, f));
}

async function verifyFile(filePath) {
  const bytes = readFileSync(filePath);
  let pack;
  let sigInfo = null;
  if (isZipMagic(bytes)) {
    const unpacked = await unpackMentiqArchive(bytes);
    pack = unpacked.pack;
    sigInfo = unpacked.signatureVerification;
  } else {
    pack = JSON.parse(bytes.toString("utf8"));
  }
  const report = validatePackReport(pack);
  if (!report.valid) {
    console.error(`FAIL ${filePath}:`);
    for (const err of report.errors) console.error(`  - ${err?.message ?? err}`);
    return false;
  }
  const sigNote = sigInfo && sigInfo.status !== "unsigned" ? ` [sig: ${sigInfo.status}]` : "";
  console.log(`PASS ${filePath} (${pack.id} v${pack.version}: ${pack.concepts.length} concepts, ${pack.questions.length} questions)${sigNote}`);
  if (report.warnings?.length) {
    for (const w of report.warnings) console.warn(`  WARN: ${w?.message ?? w}`);
  }
  return true;
}

const files = collectTargets(path.resolve(target));
if (!files.length) {
  console.error(`No .json or .mentiqpack files found in ${target}`);
  process.exit(1);
}

let allPass = true;
for (const f of files) {
  try {
    const ok = await verifyFile(f);
    if (!ok) allPass = false;
  } catch (err) {
    console.error(`FAIL ${f}: ${err.message}`);
    allPass = false;
  }
}

process.exit(allPass ? 0 : 1);
