import { existsSync } from "node:fs";
import path from "node:path";

export function getLocalOcrPaths() {
  const ocrDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "ocr");
  const trainedData = path.join(ocrDir, "eng.traineddata.gz");
  const workerScript = path.join(ocrDir, "worker.min.js");
  return {
    ocrDir,
    trainedData,
    workerScript,
    available: existsSync(/*turbopackIgnore: true*/ trainedData) && existsSync(/*turbopackIgnore: true*/ workerScript),
  };
}

export function getOcrStatus() {
  const info = getLocalOcrPaths();
  return {
    available: info.available,
    engine: "tesseract.js-offline",
    language: "eng",
  };
}

/**
 * Recognizes text from a local PNG/JPG/WEBP image buffer offline using bundled traineddata
 * (`public/ocr/eng.traineddata.gz`) without making network calls.
 */
export async function recognizeImageBuffer(buffer, { lang = "eng" } = {}) {
  const { ocrDir, available } = getLocalOcrPaths();
  if (!available) {
    throw new Error("Offline OCR language assets are missing from public/ocr/.");
  }
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(lang, 1, {
    langPath: ocrDir,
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
