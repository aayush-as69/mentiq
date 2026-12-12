#!/usr/bin/env node
/**
 * Signs a validated .json pack into a signed .mentiqpack archive using Ed25519.
 * Usage: node scripts/sign-pack.mjs <pack.json> [--out <signed.mentiqpack>] [--key <private.pem>] [--pub <public.pem>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildMentiqArchive } from "../src/packs/archive.js";
import { parsePack } from "../src/packs/schema.js";
import { generateSigningKeyPair } from "../src/packs/signing.js";

const args = process.argv.slice(2);
const inputFile = args[0];
if (!inputFile) {
  console.error("Usage: node scripts/sign-pack.mjs <pack.json> [--out file.mentiqpack] [--key private.pem --pub public.pem]");
  process.exit(1);
}

const argVal = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : null;
};

const raw = JSON.parse(readFileSync(path.resolve(inputFile), "utf8"));
const pack = parsePack(raw);

const privPath = argVal("--key");
const pubPath = argVal("--pub");
let keyPair;
if (privPath && pubPath) {
  keyPair = {
    privateKey: readFileSync(path.resolve(privPath), "utf8"),
    publicKey: readFileSync(path.resolve(pubPath), "utf8"),
  };
} else {
  keyPair = generateSigningKeyPair();
  console.log(`Generated ephemeral Ed25519 keyId: ${keyPair.keyId}`);
  console.log(keyPair.publicKey.trim());
}

const outPath = path.resolve(argVal("--out") || `${pack.id}-v${pack.version}.mentiqpack`);
const bytes = await buildMentiqArchive(pack, { signingKey: keyPair });
writeFileSync(outPath, bytes);
console.log(`Signed archive written cleanly to ${outPath} (${bytes.length} bytes)`);
