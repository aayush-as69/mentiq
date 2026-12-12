import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildMentiqArchive, cleanStagingDir, unpackMentiqArchive } from "./archive.js";
import { parsePack, validatePackReport } from "./schema.js";
import { appendReleaseLogEntry, verifyReleaseLog } from "./transparency.js";

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a static, account-free study pack distribution directory:
 *   <outDir>/packs/*.mentiqpack
 *   <outDir>/catalog.json
 *   <outDir>/release-log.json
 *   <outDir>/index.html
 */
export async function buildStaticCommunityHub(sourcePacksDir, outDir, { baseUrl = "", signingKey = null } = {}) {
  const packsOutDir = path.join(outDir, "packs");
  mkdirSync(packsOutDir, { recursive: true });

  const files = readdirSync(sourcePacksDir)
    .filter((f) => f.endsWith(".json") && f !== "catalog.json" && f !== "release-log.json")
    .sort();

  const catalogEntries = [];
  let releaseLog = { format: 1, entries: [] };

  for (const file of files) {
    const raw = JSON.parse(readFileSync(path.join(sourcePacksDir, file), "utf8"));
    const report = validatePackReport(raw);
    if (!report.valid) {
      throw new Error(`Cannot publish invalid pack ${file}: ${report.errors[0]?.message || report.errors[0]}`);
    }
    const pack = parsePack(raw);
    const archiveBytes = await buildMentiqArchive(pack, { signingKey });
    const archiveName = `${pack.id}-v${pack.version}.mentiqpack`;
    writeFileSync(path.join(packsOutDir, archiveName), archiveBytes);
    const sha256 = createHash("sha256").update(archiveBytes).digest("hex");

    const entry = {
      id: pack.id,
      version: pack.version,
      name: pack.name,
      description: pack.description,
      reviewStatus: pack.reviewStatus ?? "community",
      audience: pack.audience,
      author: pack.author,
      licence: pack.licence,
      file: archiveName,
      url: baseUrl ? `${baseUrl.replace(/\/+$/, "")}/packs/${archiveName}` : `packs/${archiveName}`,
      sha256,
      bytes: archiveBytes.length,
      signed: Boolean(signingKey?.privateKey),
      keyId: signingKey?.keyId ?? null,
      counts: {
        chapters: pack.chapters.length,
        concepts: pack.concepts.length,
        questions: pack.questions.length,
        notes: pack.notes.length,
        flashcards: (pack.flashcards ?? []).length,
      },
    };
    catalogEntries.push(entry);
    releaseLog = appendReleaseLogEntry(
      releaseLog,
      {
        packId: pack.id,
        version: pack.version,
        sha256,
        reviewStatus: entry.reviewStatus,
        author: pack.author,
      },
      signingKey,
    );
  }

  writeFileSync(path.join(outDir, "catalog.json"), JSON.stringify({ format: 1, packs: catalogEntries }, null, 2) + "\n", "utf8");
  writeFileSync(path.join(outDir, "release-log.json"), JSON.stringify(releaseLog, null, 2) + "\n", "utf8");

  const rows = catalogEntries
    .map(
      (p) =>
        `<tr><td><strong>${escapeHtml(p.name)}</strong><br><small>${escapeHtml(p.id)} v${escapeHtml(p.version)}</small></td><td>${escapeHtml(p.reviewStatus)}</td><td>${p.counts.concepts} concepts · ${p.counts.questions} questions</td><td><a href="packs/${escapeHtml(p.file)}">${escapeHtml(p.file)}</a> (${Math.round(p.bytes / 1024)} KB)</td><td><code>${p.sha256.slice(0, 16)}…</code></td></tr>`,
    )
    .join("\n");

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>mentiq Static Study Pack Hub</title><style>body{font-family:system-ui,sans-serif;max-width:960px;margin:2rem auto;padding:0 1rem;background:#f5f3ed;color:#232725}table{width:100%;border-collapse:collapse;background:#fcfbf7}th,td{padding:.65rem;border:1px solid #dcd6c8;text-align:left;font-size:.9rem}a{color:#203d36;font-weight:600}</style></head><body><h1>mentiq Static Study Pack Hub</h1><p>Point <code>MENTIQ_CATALOG_URL</code> to <code>catalog.json</code> or download <code>.mentiqpack</code> archives directly. Transparency log entries: <strong>${releaseLog.entries.length}</strong>.</p><table><thead><tr><th>Pack</th><th>Tier</th><th>Coverage</th><th>Archive</th><th>SHA-256</th></tr></thead><tbody>${rows}</tbody></table></body></html>\n`;
  writeFileSync(path.join(outDir, "index.html"), html, "utf8");

  return {
    outDir,
    packCount: catalogEntries.length,
    releaseEntries: releaseLog.entries.length,
    headHash: releaseLog.entries[releaseLog.entries.length - 1]?.entryHash ?? null,
  };
}

/**
 * Verifies a static hub mirror directory: release-log hash chain, catalog SHA-256 digests, and .mentiqpack archive integrity.
 */
export async function verifyStaticCommunityHub(hubDir) {
  const catalogPath = path.join(hubDir, "catalog.json");
  const logPath = path.join(hubDir, "release-log.json");
  if (!existsSync(catalogPath) || !existsSync(logPath)) {
    throw new Error("Hub directory must contain catalog.json and release-log.json.");
  }
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  const log = JSON.parse(readFileSync(logPath, "utf8"));
  const logCheck = verifyReleaseLog(log);
  if (!logCheck.valid) {
    throw new Error(`Hub release-log invalid: ${logCheck.errors[0]}`);
  }

  for (const entry of catalog.packs ?? []) {
    const archivePath = path.join(hubDir, "packs", entry.file);
    if (!existsSync(archivePath)) {
      throw new Error(`Missing hub archive: ${entry.file}`);
    }
    const bytes = readFileSync(archivePath);
    const sha = createHash("sha256").update(bytes).digest("hex");
    if (sha !== entry.sha256) {
      throw new Error(`SHA-256 mismatch for hub archive ${entry.file}.`);
    }
    if (logCheck.verifiedPackMap[`${entry.id}@${entry.version}`]?.sha256 !== sha) {
      throw new Error(`Hub release-log does not match ${entry.id}@${entry.version}.`);
    }
    const unpacked = await unpackMentiqArchive(bytes);
    cleanStagingDir(unpacked.stagingDir);
  }

  return {
    valid: true,
    packCount: (catalog.packs ?? []).length,
    headHash: logCheck.headHash,
  };
}
