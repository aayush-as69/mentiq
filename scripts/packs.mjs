// Checks every study pack in ./packs and writes packs/catalog.json, the list the app and the
// online catalogue read. Run `npm run packs` after editing a pack; `npm run packs -- --check`
// fails if the catalogue is out of date (CI runs that).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parsePack, MAX_PACK_BYTES } from "../src/packs/schema.js";

const dir = path.join(process.cwd(), "packs");
const catalogPath = path.join(dir, "catalog.json");

export function buildCatalog() {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "catalog.json").sort();
  const packs = files.map((file) => {
    const bytes = readFileSync(path.join(dir, file));
    if (bytes.length > MAX_PACK_BYTES) throw new Error(`${file} is larger than ${MAX_PACK_BYTES} bytes`);
    let pack;
    try {
      pack = parsePack(JSON.parse(bytes.toString("utf8")));
    } catch (err) {
      throw new Error(`${file}: ${err.message}`);
    }
    if (file !== `${pack.id}.json`) throw new Error(`${file} should be named ${pack.id}.json`);
    return {
      id: pack.id,
      version: pack.version,
      name: pack.name,
      description: pack.description,
      audience: pack.audience,
      author: pack.author,
      licence: pack.licence,
      file,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
      counts: { chapters: pack.chapters.length, concepts: pack.concepts.length, questions: pack.questions.length, notes: pack.notes.length },
    };
  });
  return JSON.stringify({ format: 1, packs }, null, 2) + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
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
