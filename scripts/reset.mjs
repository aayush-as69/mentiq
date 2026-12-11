#!/usr/bin/env node
// Deletes Mentiq's local data folder, so the next start begins with a fresh learner and sample class.
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.resolve(root, process.env.MENTIQ_DATA_DIR || "data");

if (!existsSync(dataDir)) {
  console.log(`Nothing to reset: ${dataDir} doesn't exist yet.`);
  process.exit(0);
}
const lock = path.join(dataDir, "mentiq.lock");
if (existsSync(lock)) {
  const pid = Number(readFileSync(lock, "utf8").trim());
  let running = false;
  try { process.kill(pid, 0); running = true; } catch (error) { running = error.code === "EPERM"; }
  if (running) {
    console.error(`Mentiq is still running (pid ${pid}). Stop it with Ctrl+C first, then run the reset again.`);
    process.exit(1);
  }
}
if (!process.argv.includes("--yes")) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`This deletes all your Mentiq progress, notes and files in ${dataDir}. Type "yes" to continue: `);
  rl.close();
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Nothing was deleted.");
    process.exit(0);
  }
}
rmSync(dataDir, { recursive: true, force: true });
console.log("Deleted. The next `npm start` sets up a fresh learner profile.");
