import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ensureDataStructure, resolveDataDir, safeJoin } from "./storage.js";

const VALID_LANG_CODE = /^[a-z]{3}(?:_[a-z0-9]{2,8})?$/;

const LANGUAGE_LABELS = {
  eng: "English",
  hin: "Hindi (हिन्दी)",
  fra: "French",
  deu: "German",
  spa: "Spanish",
  jpn: "Japanese",
  chi_sim: "Chinese (Simplified)",
  tam: "Tamil",
  ben: "Bengali",
};

export function sanitizeOcrLang(raw) {
  const clean = String(raw || "eng")
    .trim()
    .replace(/\.traineddata\.gz$/i, "")
    .toLowerCase();
  if (!VALID_LANG_CODE.test(clean)) return "eng";
  return clean;
}

export function getLocalOcrPaths(root = resolveDataDir()) {
  const ocrDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "ocr");
  const customOcrDir = ensureDataStructure(root).ocr;
  const trainedData = path.join(ocrDir, "eng.traineddata.gz");
  const workerScript = path.join(ocrDir, "worker.min.js");
  return {
    ocrDir,
    customOcrDir,
    trainedData,
    workerScript,
    available: existsSync(/*turbopackIgnore: true*/ trainedData) && existsSync(/*turbopackIgnore: true*/ workerScript),
  };
}

export function listOcrLanguages(root = resolveDataDir()) {
  const { ocrDir, customOcrDir } = getLocalOcrPaths(root);
  const found = new Map();
  const scan = (dir, custom) => {
    if (!existsSync(/*turbopackIgnore: true*/ dir)) return;
    for (const entry of readdirSync(/*turbopackIgnore: true*/ dir)) {
      const m = entry.match(/^([a-z]{3}(?:_[a-z0-9]{2,8})?)\.traineddata\.gz$/i);
      if (!m) continue;
      const code = m[1].toLowerCase();
      found.set(code, {
        code,
        label: LANGUAGE_LABELS[code] || code.toUpperCase(),
        custom,
      });
    }
  };
  scan(ocrDir, false);
  scan(customOcrDir, true);
  if (!found.has("eng")) {
    found.set("eng", { code: "eng", label: "English", custom: false });
  }
  return [...found.values()].sort((a, b) => (a.code === "eng" ? -1 : b.code === "eng" ? 1 : a.code.localeCompare(b.code)));
}

export function readOcrTrainedData(codeRaw, root = resolveDataDir()) {
  const code = sanitizeOcrLang(codeRaw);
  const { ocrDir, customOcrDir } = getLocalOcrPaths(root);
  const customFile = safeJoin(customOcrDir, `${code}.traineddata.gz`);
  if (existsSync(/*turbopackIgnore: true*/ customFile)) {
    return readFileSync(/*turbopackIgnore: true*/ customFile);
  }
  const bundledFile = safeJoin(ocrDir, `${code}.traineddata.gz`);
  if (existsSync(/*turbopackIgnore: true*/ bundledFile)) {
    return readFileSync(/*turbopackIgnore: true*/ bundledFile);
  }
  return null;
}

export function installCustomOcrLanguage(codeRaw, bytes, root = resolveDataDir()) {
  const raw = String(codeRaw || "").trim().replace(/\.traineddata\.gz$/i, "").toLowerCase();
  if (!VALID_LANG_CODE.test(raw)) {
    throw new Error("Invalid OCR language code (expected ISO code like hin, spa, deu, chi_sim).");
  }
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buf.length < 1024 || buf.length > 35 * 1024 * 1024) {
    throw new Error("Language pack must be a gzip-compressed .traineddata.gz file under 35 MB.");
  }
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) {
    throw new Error("Uploaded language file must be gzipped (.traineddata.gz).");
  }
  const { customOcrDir } = getLocalOcrPaths(root);
  const dest = safeJoin(customOcrDir, `${raw}.traineddata.gz`);
  writeFileSync(dest, buf);
  return { code: raw, label: LANGUAGE_LABELS[raw] || raw.toUpperCase(), bytes: buf.length, custom: true };
}

export function getOcrStatus(root = resolveDataDir()) {
  const info = getLocalOcrPaths(root);
  return {
    available: info.available,
    engine: "tesseract.js-offline",
    language: "eng",
    languages: listOcrLanguages(root),
  };
}

/**
 * Recognizes text from a local PNG/JPG/WEBP/BMP image buffer offline using bundled or
 * locally installed traineddata without making network calls.
 */
export async function recognizeImageBuffer(buffer, { lang = "eng", root = resolveDataDir() } = {}) {
  const { ocrDir, customOcrDir, available } = getLocalOcrPaths(root);
  if (!available) {
    throw new Error("Offline OCR language assets are missing from public/ocr/.");
  }
  const safeLang = sanitizeOcrLang(lang);
  const customFile = safeJoin(customOcrDir, `${safeLang}.traineddata.gz`);
  const langDir = existsSync(/*turbopackIgnore: true*/ customFile) ? customOcrDir : ocrDir;
  if (!existsSync(/*turbopackIgnore: true*/ safeJoin(langDir, `${safeLang}.traineddata.gz`))) {
    throw new Error(`OCR language "${safeLang}" is not installed locally.`);
  }

  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(safeLang, 1, {
    langPath: langDir,
    cacheMethod: "none",
    gzip: true,
    logger: () => {},
  });
  try {
    const result = await worker.recognize(buffer);
    return String(result?.data?.text ?? "")
      .replace(/\u0000/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, 250_000);
  } finally {
    await worker.terminate().catch(() => {});
  }
}
