#!/usr/bin/env node
// One command to run Mentiq on this computer: `npm start`.
// Installs dependencies if they are missing, builds the app when the build is missing or older than the
// code, then serves it on http://127.0.0.1:3000 (this computer only). Data lives in ./data.
import { spawnSync, spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const host = process.env.HOST || "127.0.0.1";
const port = process.env.PORT || "3000";
const loopback = ["127.0.0.1", "localhost", "::1"].includes(host);

function run(command, args, { shell = false } = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", shell });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function newestChange(entries) {
  let newest = 0;
  const visit = (p) => {
    if (!existsSync(p)) return;
    const stat = statSync(p);
    if (stat.isDirectory()) for (const name of readdirSync(p)) visit(path.join(p, name));
    else newest = Math.max(newest, stat.mtimeMs);
  };
  entries.forEach((e) => visit(path.join(root, e)));
  return newest;
}

const [major] = process.versions.node.split(".").map(Number);
if (major < 20) {
  console.error(`Mentiq needs Node.js 20 or newer (you have ${process.versions.node}). Get it from https://nodejs.org.`);
  process.exit(1);
}

if (!existsSync(nextBin)) {
  console.log("Installing dependencies (first run only)…");
  run(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--no-audit", "--no-fund"], { shell: process.platform === "win32" });
}
run(process.execPath, [path.join(root, "scripts", "sync-assets.mjs")]);

const buildId = path.join(root, ".next", "BUILD_ID");
const builtAt = existsSync(buildId) ? statSync(buildId).mtimeMs : 0;
const changedAt = newestChange(["src", "drizzle", "public", "package-lock.json", "next.config.mjs", "postcss.config.mjs"]);
if (!builtAt || changedAt > builtAt) {
  console.log(builtAt ? "The code changed since the last build, rebuilding…" : "Building Mentiq (first run only, about a minute)…");
  run(process.execPath, [nextBin, "build"]);
}

if (!loopback) {
  console.warn(`\nWarning: HOST=${host} makes Mentiq reachable from other devices, and it has no login.`);
  console.warn("Only do this on a network you trust, and list the address you'll use in MENTIQ_ALLOWED_HOSTS.\n");
}
console.log(`\nMentiq is starting at http://${host === "::1" ? "[::1]" : host}:${port}  (press Ctrl+C to stop)\n`);

const server = spawn(process.execPath, [nextBin, "start", "-H", host, "-p", port], { cwd: root, stdio: "inherit" });
const stop = (signal) => server.kill(signal);
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", (code) => process.exit(code ?? 0));
