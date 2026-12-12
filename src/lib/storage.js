import { existsSync, lstatSync, mkdirSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Resolves the root workspace data directory.
 * Defaults to ./data next to package.json for local checkout runs,
 * or OS app-data when MENTIQ_USE_APPDATA=1 (desktop distribution).
 */
export function resolveDataDir() {
  if (process.env.MENTIQ_DATA_DIR) {
    return path.resolve(/*turbopackIgnore: true*/ process.env.MENTIQ_DATA_DIR);
  }
  if (process.env.MENTIQ_USE_APPDATA === "1") {
    const base =
      process.platform === "win32"
        ? process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
        : process.platform === "darwin"
          ? path.join(os.homedir(), "Library", "Application Support")
          : process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
    return path.resolve(base, "mentiq");
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data");
}

export function getStoragePaths(root = resolveDataDir()) {
  // Preserve legacy PGlite placement if root/PG_VERSION already exists from v0.1.0.
  const legacyDbExists = existsSync(path.join(root, "PG_VERSION"));
  return {
    root,
    database: legacyDbExists ? root : path.join(root, "database"),
    packs: path.join(root, "packs"),
    packsInstalled: path.join(root, "packs", "installed"),
    packsDownloads: path.join(root, "packs", "downloads"),
    packsStaging: path.join(root, "packs", "staging"),
    library: path.join(root, "library"),
    libraryDocuments: path.join(root, "library", "documents"),
    libraryImages: path.join(root, "library", "images"),
    libraryAttachments: path.join(root, "library", "attachments"),
    legacyFiles: path.join(root, "files"),
    catalogue: path.join(root, "catalogue"),
    exports: path.join(root, "exports"),
    backups: path.join(root, "backups"),
    logs: path.join(root, "logs"),
    ocr: path.join(root, "ocr"),
    settingsFile: path.join(root, "settings.json"),
    secretsFile: path.join(root, ".secrets.json"),
    lockFile: path.join(root, "mentiq.lock"),
  };
}

export function ensureDataStructure(root = resolveDataDir()) {
  const paths = getStoragePaths(root);
  const dirs = [
    paths.root,
    paths.database,
    paths.packsInstalled,
    paths.packsDownloads,
    paths.packsStaging,
    paths.libraryDocuments,
    paths.libraryImages,
    paths.libraryAttachments,
    paths.catalogue,
    paths.exports,
    paths.backups,
    paths.logs,
    paths.ocr,
  ];
  for (const dir of dirs) {
    mkdirSync(dir, { recursive: true });
  }
  return paths;
}

/**
 * Resolves a path strictly inside `baseDir`. Rejects traversal, null bytes, and escaping paths.
 */
export function safeJoin(baseDir, ...segments) {
  const base = path.resolve(baseDir);
  for (const seg of segments) {
    const s = String(seg ?? "");
    if (!s || s.includes("\0")) throw new Error("Invalid path segment.");
  }
  const target = path.resolve(base, ...segments);
  const rel = path.relative(base, target);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Path escapes permitted storage directory.");
  }
  return target;
}

function directoryBytes(dir) {
  if (!existsSync(dir)) return 0;
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      try {
        const stat = lstatSync(full);
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) stack.push(full);
        else if (stat.isFile()) total += stat.size;
      } catch {
        // ignore transient files
      }
    }
  }
  return total;
}

export function getStorageUsage(root = resolveDataDir()) {
  const paths = getStoragePaths(root);
  const legacyDb = paths.database === paths.root;
  const databaseBytes = legacyDb
    ? ["PG_VERSION", "base", "global", "pg_wal", "pg_xact", "pg_multixact", "pg_stat"].reduce(
        (sum, sub) => {
          const p = path.join(paths.root, sub);
          if (!existsSync(p)) return sum;
          try {
            const st = lstatSync(p);
            return sum + (st.isDirectory() ? directoryBytes(p) : st.size);
          } catch {
            return sum;
          }
        },
        0,
      )
    : directoryBytes(paths.database);

  const packsBytes = directoryBytes(paths.packs);
  const libraryBytes = directoryBytes(paths.library) + directoryBytes(paths.legacyFiles);
  const backupsBytes = directoryBytes(paths.backups);
  const exportsBytes = directoryBytes(paths.exports);
  const logsBytes = directoryBytes(paths.logs);
  const catalogueBytes = directoryBytes(paths.catalogue);

  return {
    root: paths.root,
    databaseBytes,
    packsBytes,
    libraryBytes,
    backupsBytes,
    exportsBytes,
    logsBytes,
    catalogueBytes,
    totalBytes: databaseBytes + packsBytes + libraryBytes + backupsBytes + exportsBytes + logsBytes + catalogueBytes,
  };
}
