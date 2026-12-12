#!/usr/bin/env node
/**
 * Verifies packs/release-log.json hash-chain integrity and ensures every pack in packs/catalog.json is recorded.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { verifyReleaseLog } from "../src/packs/transparency.js";

const root = process.cwd();
const catalogPath = path.join(root, "packs", "catalog.json");
const logPath = path.join(root, "packs", "release-log.json");

const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const log = JSON.parse(readFileSync(logPath, "utf8"));

const check = verifyReleaseLog(log);
if (!check.valid) {
  console.error("Release transparency log verification FAILED:", check.errors.join("; "));
  process.exit(1);
}

for (const pack of catalog.packs) {
  const entry = check.verifiedPackMap[`${pack.id}@${pack.version}`];
  if (!entry || entry.sha256 !== pack.sha256) {
    console.error(`Catalog pack ${pack.id}@${pack.version} missing or SHA-256 mismatch in packs/release-log.json.`);
    process.exit(1);
  }
}

console.log(`PASS release-log.json (${check.totalEntries} entries verified, head=${check.headHash.slice(0, 16)}...)`);
