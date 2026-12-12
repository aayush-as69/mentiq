import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import yauzl from "yauzl";
import yazl from "yazl";
import { ensureDataStructure, safeJoin } from "../lib/storage.js";
import { parsePack, validatePackReport } from "./schema.js";
import { signPackDigest, verifyPackSignature } from "./signing.js";

const MAX_ARCHIVE_ENTRIES = 500;
const MAX_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED = 25 * 1024 * 1024;
const MAX_BOMB_RATIO = 100;

const sha256Hex = (buf) => createHash("sha256").update(buf).digest("hex");

function isZipMagic(bytes) {
  return bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

export { isZipMagic };

function assertSafeEntryName(fileName) {
  if (!fileName || fileName.includes("\0")) throw new Error("Archive contains an invalid empty or null entry name.");
  if (fileName.startsWith("/") || fileName.startsWith("\\") || /^[a-zA-Z]:/.test(fileName)) {
    throw new Error(`Unsafe absolute archive path rejected: ${fileName}`);
  }
  const normalized = fileName.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  if (segments.some((s) => s === ".." || s === ".")) {
    throw new Error(`Path traversal archive entry rejected: ${fileName}`);
  }
  return normalized;
}

function isSymlinkEntry(entry) {
  const unixMode = (entry.externalFileAttributes >>> 16) & 0o170000;
  return unixMode === 0o120000;
}

/**
 * Extracts a .mentiqpack ZIP buffer safely into an isolated staging folder, rejecting
 * symlinks, path traversal, oversized entries, and decompression bombs.
 */
export function extractZipSafely(zipBuffer, stagingDir) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(zipBuffer, { lazyEntries: true, validateEntrySizes: true }, (err, zipfile) => {
      if (err) return reject(new Error("Invalid or corrupted .mentiqpack archive."));
      const files = new Map();
      let entryCount = 0;
      let totalUncompressed = 0;
      let failed = false;

      const fail = (error) => {
        if (failed) return;
        failed = true;
        try {
          zipfile.close();
        } catch {}
        reject(error);
      };

      zipfile.on("error", (e) => fail(new Error(`Archive read error: ${e.message}`)));
      zipfile.on("end", () => {
        if (!failed) resolve(files);
      });

      zipfile.on("entry", (entry) => {
        if (failed) return;
        entryCount += 1;
        if (entryCount > MAX_ARCHIVE_ENTRIES) {
          return fail(new Error(`Archive exceeds maximum ${MAX_ARCHIVE_ENTRIES} entries.`));
        }

        let safeRel;
        try {
          safeRel = assertSafeEntryName(entry.fileName);
        } catch (e) {
          return fail(e);
        }

        if (isSymlinkEntry(entry)) {
          return fail(new Error(`Symbolic link entry rejected for security: ${safeRel}`));
        }

        if (/\/$/.test(entry.fileName)) {
          zipfile.readEntry();
          return;
        }

        if (entry.uncompressedSize > MAX_ENTRY_BYTES) {
          return fail(new Error(`Archive entry "${safeRel}" exceeds 10 MB limit.`));
        }
        totalUncompressed += entry.uncompressedSize;
        if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED) {
          return fail(new Error("Archive exceeds 25 MB total uncompressed size limit."));
        }
        if (
          entry.uncompressedSize > 256 * 1024 &&
          entry.compressedSize > 0 &&
          entry.uncompressedSize / entry.compressedSize > MAX_BOMB_RATIO
        ) {
          return fail(new Error(`Suspicious compression ratio (possible zip bomb) in "${safeRel}".`));
        }

        zipfile.openReadStream(entry, (streamErr, stream) => {
          if (streamErr) return fail(new Error(`Could not read "${safeRel}": ${streamErr.message}`));
          const chunks = [];
          let actualBytes = 0;
          stream.on("data", (chunk) => {
            actualBytes += chunk.length;
            if (actualBytes > MAX_ENTRY_BYTES || totalUncompressed - entry.uncompressedSize + actualBytes > MAX_TOTAL_UNCOMPRESSED) {
              stream.destroy();
              fail(new Error(`Archive stream exceeded size limits while reading "${safeRel}".`));
              return;
            }
            chunks.push(chunk);
          });
          stream.on("error", (e) => fail(new Error(`Decompression error in "${safeRel}": ${e.message}`)));
          stream.on("end", () => {
            if (failed) return;
            const data = Buffer.concat(chunks);
            try {
              const outPath = safeJoin(stagingDir, safeRel);
              mkdirSync(path.dirname(outPath), { recursive: true });
              writeFileSync(outPath, data);
              files.set(safeRel, data);
              zipfile.readEntry();
            } catch (writeErr) {
              fail(writeErr);
            }
          });
        });
      });

      zipfile.readEntry();
    });
  });
}

function readJsonEntry(files, relPath, fallback = undefined) {
  const buf = files.get(relPath);
  if (!buf) return fallback;
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    throw new Error(`Archive entry "${relPath}" is not valid JSON.`);
  }
}

/**
 * Unpacks a .mentiqpack archive in a staging directory, verifies checksums.json if present,
 * assembles the normalized pack object, and validates it with Ajv + crossCheck.
 */
export async function unpackMentiqArchive(zipBuffer) {
  const paths = ensureDataStructure();
  const stageId = randomBytes(12).toString("hex");
  const stagingDir = path.join(paths.packsStaging, stageId);
  mkdirSync(stagingDir, { recursive: true });

  try {
    const files = await extractZipSafely(zipBuffer, stagingDir);

    // Optional checksums.json verification
    const checksums = readJsonEntry(files, "checksums.json", null);
    if (checksums && typeof checksums === "object") {
      for (const [rel, expectedHash] of Object.entries(checksums)) {
        const buf = files.get(rel);
        if (!buf) throw new Error(`Checksum manifest references missing file "${rel}".`);
        if (sha256Hex(buf) !== expectedHash) {
          throw new Error(`Checksum mismatch inside archive for "${rel}".`);
        }
      }
    }

    // Support either modular v2 structure (manifest.json + syllabus.json + concepts.json ...) or bundled pack.json
    const manifest = readJsonEntry(files, "manifest.json", null);
    if (!manifest) {
      const single = readJsonEntry(files, "pack.json", null);
      if (!single) throw new Error("Archive is missing manifest.json (or pack.json).");
      return { pack: parsePack(single), manifest: null, stagingDir, files };
    }

    const syllabus = readJsonEntry(files, "syllabus.json", {});
    const concepts = readJsonEntry(files, "concepts.json", []);
    const resources = readJsonEntry(files, "resources.json", {});

    // Collect questions/*.json, exams/*.json, flashcards/*.json, notes/*.md
    const collectJsonArray = (prefix) => {
      const items = [];
      const keys = [...files.keys()].filter((k) => k.startsWith(prefix) && k.endsWith(".json")).sort();
      for (const k of keys) {
        const parsed = readJsonEntry(files, k);
        if (Array.isArray(parsed)) items.push(...parsed);
        else if (parsed && typeof parsed === "object") items.push(parsed);
      }
      return items;
    };

    let questions = readJsonEntry(files, "questions.json", null);
    if (!questions) questions = collectJsonArray("questions/");

    let misconceptions = readJsonEntry(files, "misconceptions.json", null);
    if (!misconceptions) misconceptions = resources.misconceptions ?? [];

    let flashcards = readJsonEntry(files, "flashcards.json", null);
    if (!flashcards) flashcards = collectJsonArray("flashcards/");

    let exam = readJsonEntry(files, "exam.json", null);
    if (!exam) {
      const exams = collectJsonArray("exams/");
      exam = exams[0] ?? manifest.exam;
    }

    const notes = [...(resources.notes ?? [])];
    const mdNotes = [...files.keys()].filter((k) => k.startsWith("notes/") && k.endsWith(".md")).sort();
    for (const k of mdNotes) {
      const rawMd = files.get(k).toString("utf8");
      const titleMatch = rawMd.match(/^#\s+(.+)$/m);
      const conceptMatch = k.match(/^notes\/([a-z0-9-]+)\.md$/);
      notes.push({
        concept: conceptMatch && conceptMatch[1] !== "overview" ? conceptMatch[1] : null,
        title: titleMatch ? titleMatch[1].trim() : path.basename(k, ".md"),
        markdown: rawMd,
      });
    }

    const combined = {
      format: manifest.format ?? 2,
      schemaVersion: manifest.schemaVersion ?? "2.0.0",
      minAppVersion: manifest.minAppVersion,
      id: manifest.id,
      version: manifest.version,
      name: manifest.name,
      description: manifest.description,
      reviewStatus: manifest.reviewStatus ?? "community",
      provenance: manifest.provenance,
      audience: manifest.audience,
      author: manifest.author,
      licence: manifest.licence,
      subject: syllabus.subject ?? manifest.subject,
      chapters: syllabus.chapters ?? [],
      concepts,
      questions,
      misconceptions,
      exam,
      notes,
      links: resources.links ?? [],
      flashcards,
      migrations: manifest.migrations,
    };

    const availableAssets = new Set([...files.keys()].filter((k) => k.startsWith("assets/")));
    const report = validatePackReport(combined, { manifest, availableAssets });
    if (!report.valid) {
      throw new Error(`Archive validation failed: ${report.errors.slice(0, 3).map((e) => e.message).join("; ")}`);
    }

    // Optional cryptographic Ed25519 signature verification when signature.json is present
    const signatureObj = readJsonEntry(files, "signature.json", null) ?? manifest.signature ?? null;
    let signatureVerification = {
      status: "unsigned",
      valid: null,
      trusted: false,
      keyId: null,
      message: "No Ed25519 signature attached.",
    };
    if (signatureObj) {
      const checksumBuf = files.get("checksums.json");
      if (!checksumBuf) {
        throw new Error("Signed .mentiqpack archive is missing required checksums.json.");
      }
      const checksumDigest = sha256Hex(checksumBuf);
      if (signatureObj.checksumsDigest && signatureObj.checksumsDigest !== checksumDigest) {
        throw new Error("Archive checksum digest mismatch against signature.json.");
      }
      signatureVerification = verifyPackSignature(
        {
          id: combined.id,
          version: combined.version,
          sha256: signatureObj.checksumsDigest || checksumDigest,
          reviewStatus: combined.reviewStatus,
          author: combined.author,
        },
        signatureObj,
      );
      if (signatureVerification.status === "invalid") {
        throw new Error(signatureVerification.message);
      }
    }

    const pack = parsePack(combined, { manifest, availableAssets });
    return { pack, manifest, stagingDir, files, signatureVerification };
  } catch (error) {
    rmSync(stagingDir, { recursive: true, force: true });
    throw error;
  }
}

/**
 * Packages a canonical pack object into a standards-compliant .mentiqpack ZIP archive
 * with manifest.json, syllabus.json, concepts.json, questions/, exams/, flashcards/,
 * resources.json, LICENSE, and checksums.json.
 */
export function buildMentiqArchive(pack, { signingKey = null } = {}) {
  return new Promise((resolve, reject) => {
    const zip = new yazl.ZipFile();
    const entries = {};

    const addText = (relPath, content) => {
      const buf = Buffer.from(content, "utf8");
      entries[relPath] = sha256Hex(buf);
      zip.addBuffer(buf, relPath);
    };

    const manifest = {
      format: 2,
      schemaVersion: "2.0.0",
      minAppVersion: pack.minAppVersion ?? "2.0.0",
      id: pack.id,
      version: pack.version,
      name: pack.name,
      description: pack.description,
      reviewStatus: pack.reviewStatus ?? "personal",
      provenance: pack.provenance ?? { sourceType: "mentiq-pack" },
      audience: pack.audience,
      author: pack.author,
      licence: pack.licence,
      subject: pack.subject,
      migrations: pack.migrations,
    };

    addText("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
    addText("syllabus.json", JSON.stringify({ subject: pack.subject, chapters: pack.chapters }, null, 2) + "\n");
    addText("concepts.json", JSON.stringify(pack.concepts, null, 2) + "\n");
    addText("questions/questions.json", JSON.stringify(pack.questions, null, 2) + "\n");
    addText("exams/default-exam.json", JSON.stringify(pack.exam, null, 2) + "\n");
    addText("flashcards/flashcards.json", JSON.stringify(pack.flashcards ?? [], null, 2) + "\n");
    addText(
      "resources.json",
      JSON.stringify(
        {
          notes: pack.notes ?? [],
          links: pack.links ?? [],
          misconceptions: pack.misconceptions ?? [],
        },
        null,
        2,
      ) + "\n",
    );
    addText("LICENSE", `Licence: ${pack.licence}\nAuthor: ${pack.author}\n`);
    const checksumsBuf = Buffer.from(JSON.stringify(entries, null, 2) + "\n", "utf8");
    zip.addBuffer(checksumsBuf, "checksums.json");

    if (signingKey?.privateKey) {
      const checksumsDigest = sha256Hex(checksumsBuf);
      const sigEnvelope = {
        ...signPackDigest(
          {
            id: pack.id,
            version: pack.version,
            sha256: checksumsDigest,
            reviewStatus: pack.reviewStatus ?? "personal",
            author: pack.author,
          },
          signingKey.privateKey,
          signingKey.publicKey,
        ),
        checksumsDigest,
      };
      zip.addBuffer(Buffer.from(JSON.stringify(sigEnvelope, null, 2) + "\n", "utf8"), "signature.json");
    }

    const chunks = [];
    zip.outputStream.on("data", (c) => chunks.push(c));
    zip.outputStream.on("error", reject);
    zip.outputStream.on("end", () => resolve(Buffer.concat(chunks)));
    zip.end();
  });
}

export function cleanStagingDir(stagingDir) {
  if (stagingDir && existsSync(stagingDir)) {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}
