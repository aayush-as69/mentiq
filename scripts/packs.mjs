// Checks every study pack in ./packs and writes packs/catalog.json, the list the app and the
// online catalogue read. Run `npm run packs` after editing a pack; `npm run packs -- --check`
// fails if the catalogue is out of date (CI runs that).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parsePack, MAX_PACK_BYTES, validatePackReport } from "../src/packs/schema.js";

const dir = path.join(process.cwd(), "packs");
const catalogPath = path.join(dir, "catalog.json");

export function buildCatalog() {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "catalog.json").sort();
  const packs = files.map((file) => {
    const bytes = readFileSync(path.join(dir, file));
    if (bytes.length > MAX_PACK_BYTES) throw new Error(`${file} is larger than ${MAX_PACK_BYTES} bytes`);
    let raw;
    try {
      raw = JSON.parse(bytes.toString("utf8"));
    } catch (err) {
      throw new Error(`${file}: invalid JSON (${err.message})`);
    }
    const report = validatePackReport(raw);
    if (!report.valid) {
      throw new Error(`${file}: ${report.errors.slice(0, 3).map((e) => e.message).join("; ")}`);
    }
    let pack;
    try {
      pack = parsePack(raw);
    } catch (err) {
      throw new Error(`${file}: ${err.message}`);
    }
    if (file !== `${pack.id}.json`) throw new Error(`${file} should be named ${pack.id}.json`);
    return {
      id: pack.id,
      version: pack.version,
      name: pack.name,
      description: pack.description,
      reviewStatus: pack.reviewStatus ?? "official",
      audience: pack.audience,
      author: pack.author,
      licence: pack.licence,
      file,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
      counts: {
        chapters: pack.chapters.length,
        concepts: pack.concepts.length,
        questions: pack.questions.length,
        notes: pack.notes.length,
        flashcards: (pack.flashcards ?? []).length,
      },
    };
  });
  return JSON.stringify({ format: 1, packs }, null, 2) + "\n";
}

const isEntrypoint = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  const next = buildCatalog();
  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(catalogPath, "utf8");
    } catch {}
    if (current !== next) {
      console.error("packs/catalog.json is out of date. Run `npm run packs` and commit the result.");
      process.exit(1);
    }
    console.log("packs/catalog.json is up to date.");
  } else {
    writeFileSync(catalogPath, next);
    console.log(`Wrote ${catalogPath}`);
  }
}
