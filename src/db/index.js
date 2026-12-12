// Local, file-backed Postgres (PGlite: Postgres compiled to WebAssembly). There is no database server to
// install: everything lives in one folder on this computer, by default ./data next to package.json.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { ensureDataStructure, resolveDataDir } from "../lib/storage.js";
import { logError, logInfo } from "../lib/logger.js";

export const dataDir = resolveDataDir();
const migrationsFolder = path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle");

// One instance per process, kept on globalThis so dev-server reloads and Next's module layers share it.
const store = (globalThis.__mentiqDb ??= { client: null, db: null, ready: null, paths: null });

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** Two processes writing one data folder would corrupt it, so the first to open it holds a lock file. */
function acquireLock(paths) {
  if (existsSync(paths.lockFile)) {
    const pid = Number(readFileSync(paths.lockFile, "utf8").trim());
    if (pid && pid !== process.pid && isRunning(pid)) {
      throw new Error(`Mentiq's data folder (${paths.root}) is already in use by another Mentiq process (pid ${pid}). Stop that one first.`);
    }
  }
  writeFileSync(paths.lockFile, String(process.pid));
  const release = () => {
    try {
      if (readFileSync(paths.lockFile, "utf8").trim() === String(process.pid)) rmSync(paths.lockFile, { force: true });
    } catch {
      // already gone
    }
  };
  process.once("exit", release);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      const timer = setTimeout(() => process.exit(0), 3000);
      closeDb().catch(() => {}).finally(() => { clearTimeout(timer); process.exit(0); });
    });
  }
}

function open() {
  if (!store.db) {
    const paths = ensureDataStructure(dataDir);
    store.paths = paths;
    acquireLock(paths);
    store.client = new PGlite(paths.database);
    store.db = drizzle(store.client);
  }
  return store.db;
}

/** Opened lazily, so importing this module (for example during `next build`) never touches the disk. */
export const db = new Proxy({}, {
  get(_target, key) {
    const instance = open();
    const value = instance[key];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

/**
 * Startup crash recovery and database health checks.
 * Resets any exam attempt stuck in transient `grading` state if the process crashed mid-submit.
 */
export async function runStartupIntegrityChecks() {
  const database = open();
  await database.execute(sql`select 1`);
  await database.execute(sql`update "exam_attempts" set "status" = 'in_progress' where "status" = 'grading'`);
  await database.execute(sql`update "focus_sessions" set "status" = 'paused' where "status" = 'active'`);
}

/**
 * Opens the database, applies pending migrations, runs crash recovery and seeds the workspace.
 * Every request path awaits this (through getLocalUser) before its first query.
 */
export function ensureReady() {
  if (!store.ready) {
    store.ready = (async () => {
      const database = open();
      await migrate(database, { migrationsFolder });
      await runStartupIntegrityChecks();
      const { ensureSeeded } = await import("./seed/index.js");
      await ensureSeeded();
      logInfo("db", "Database ready", { databaseDir: store.paths?.database });
    })().catch((error) => {
      logError("db.ensureReady", error);
      store.ready = null;
      throw error;
    });
  }
  return store.ready;
}

export async function closeDb() {
  if (store.client) await store.client.close();
  Object.assign(store, { client: null, db: null, ready: null, paths: null });
}
