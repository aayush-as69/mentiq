#!/usr/bin/env node
/**
 * Builds a static, account-free community pack hub (index.html + catalog.json + release-log.json + packs/*.mentiqpack).
 * Usage: node scripts/build-community-hub.mjs [--src packs] [--out dist-hub] [--base-url https://example.github.io/hub] [--key priv.pem --pub pub.pem]
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildStaticCommunityHub, verifyStaticCommunityHub } from "../src/packs/hub.js";
import { computeKeyId } from "../src/packs/signing.js";

const args = process.argv.slice(2);
const argVal = (flag, fallback = null) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

if (args.includes("--verify")) {
  const targetDir = path.resolve(argVal("--verify", "dist-hub"));
  const res = await verifyStaticCommunityHub(targetDir);
  console.log(`PASS hub mirror at ${targetDir}: ${res.packCount} archives verified, head=${res.headHash.slice(0, 16)}...`);
  process.exit(0);
}

const srcDir = path.resolve(argVal("--src", "packs"));
const outDir = path.resolve(argVal("--out", "dist-hub"));
const baseUrl = argVal("--base-url", "");
const privPath = argVal("--key");
const pubPath = argVal("--pub");

let signingKey = null;
if (privPath && pubPath) {
  const privateKey = readFileSync(path.resolve(privPath), "utf8");
  const publicKey = readFileSync(path.resolve(pubPath), "utf8");
  signingKey = { privateKey, publicKey, keyId: computeKeyId(publicKey) };
}

const summary = await buildStaticCommunityHub(srcDir, outDir, { baseUrl, signingKey });
console.log(`Built static community hub at ${summary.outDir}: ${summary.packCount} packs, head=${summary.headHash?.slice(0, 16)}...`);
