// Local, file-backed Postgres (PGlite: Postgres compiled to WebAssembly). There is no database server to
// install: everything lives in one folder on this computer, by default ./data next to package.json.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

export const dataDir = path.resolve(/*turbopackIgnore: true*/ process.env.MENTIQ_DATA_DIR || path.join(process.cwd(), "data"));
const migrationsFolder = path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle");
const lockFile = path.join(dataDir, "mentiq.lock");

// One instance per process, kept on globalThis so dev-server reloads and Next's module layers share it.
const store = (globalThis.__mentiqDb ??= { client: null, db: null, ready: null });

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** Two processes writing one data folder would corrupt it, so the first to open it holds a lock file. */
function acquireLock() {
  mkdirSync(dataDir, { recursive: true });
  if (existsSync(lockFile)) {
    const pid = Number(readFileSync(lockFile, "utf8").trim());
    if (pid && pid !== process.pid && isRunning(pid)) {
      throw new Error(`Mentiq's data folder (${dataDir}) is already in use by another Mentiq process (pid ${pid}). Stop that one first.`);
    }
  }
  writeFileSync(lockFile, String(process.pid));
  const release = () => {
    try {
      if (readFileSync(lockFile, "utf8").trim() === String(process.pid)) rmSync(lockFile, { force: true });
    } catch {
      // already gone
    }
  };
  process.once("exit", release);
  // Close the database cleanly on Ctrl+C or a stop, so nothing has to be recovered on the next start.
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      const timer = setTimeout(() => process.exit(0), 3000);
      closeDb().catch(() => {}).finally(() => { clearTimeout(timer); process.exit(0); });
    });
  }
}

function open() {
  if (!store.db) {
    acquireLock();
    store.client = new PGlite(dataDir);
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
 * Opens the database, applies pending migrations and seeds the syllabus on first run.
 * Every request path awaits this (through getLocalUser) before its first query.
 */
export function ensureReady() {
  if (!store.ready) {
    store.ready = (async () => {
      await migrate(open(), { migrationsFolder });
      const { ensureSeeded } = await import("./seed/index.js");
      await ensureSeeded();
    })().catch((error) => {
      store.ready = null;
      throw error;
    });
  }
  return store.ready;
}

export async function closeDb() {
  if (store.client) await store.client.close();
  Object.assign(store, { client: null, db: null, ready: null });
}
