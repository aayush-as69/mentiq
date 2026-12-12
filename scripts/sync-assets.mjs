import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const publicDir = path.join(root, "public");
const ocrOut = path.join(publicDir, "ocr");

mkdirSync(publicDir, { recursive: true });
mkdirSync(ocrOut, { recursive: true });

function copyIfNewer(src, dest) {
  if (!existsSync(src)) return;
  if (existsSync(dest)) {
    const sStat = statSync(src);
    const dStat = statSync(dest);
    if (dStat.size === sStat.size && dStat.mtimeMs >= sStat.mtimeMs) return;
  }
  copyFileSync(src, dest);
}

// 1. Sync PDF.js web worker cleanly from installed dependency
const pdfWorkerSrc = path.join(root, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs");
const pdfWorkerAlt = path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
const workerSource = existsSync(pdfWorkerSrc) ? pdfWorkerSrc : existsSync(pdfWorkerAlt) ? pdfWorkerAlt : null;
if (workerSource) {
  copyIfNewer(workerSource, path.join(publicDir, "pdf.worker.min.mjs"));
}

// 2. Sync offline Tesseract.js worker, WASM cores, and English traineddata
const tessWorker = path.join(root, "node_modules", "tesseract.js", "dist", "worker.min.js");
copyIfNewer(tessWorker, path.join(ocrOut, "worker.min.js"));

const tessCoreDir = path.join(root, "node_modules", "tesseract.js-core");
if (existsSync(tessCoreDir)) {
  for (const name of readdirSync(tessCoreDir)) {
    if (name.startsWith("tesseract-core")) {
      copyIfNewer(path.join(tessCoreDir, name), path.join(ocrOut, name));
    }
  }
}

const engSrc = path.join(root, "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz");
copyIfNewer(engSrc, path.join(ocrOut, "eng.traineddata.gz"));
