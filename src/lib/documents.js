import path from "node:path";
import yauzl from "yauzl";

const DOC_EXTS = new Set([".pdf", ".txt", ".md", ".markdown", ".csv", ".json", ".doc", ".docx", ".ppt", ".pptx", ".rtf", ".tex"]);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp"]);
const TEXT_MIMES = new Set(["text/plain", "text/markdown", "text/csv", "application/json"]);
const TEXT_EXTS = new Set([".txt", ".md", ".markdown", ".csv", ".json", ".tex"]);
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

export const ALLOWED_UPLOAD_HINT = "PDF, PNG, JPG, GIF, WEBP, TXT, Markdown, CSV, JSON, DOCX, PPTX";

export function classifyUploadFolder(mime, fileName) {
  const ext = path.extname(String(fileName || "")).toLowerCase();
  if (mime?.startsWith("image/") || IMAGE_EXTS.has(ext)) return "images";
  if (mime === "application/pdf" || TEXT_MIMES.has(mime) || DOC_EXTS.has(ext)) return "documents";
  return "attachments";
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => {
      const code = Number.parseInt(h, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

function stripOfficeXml(xml, kind) {
  const normalized = xml
    .replace(kind === "pptx" ? /<\/a:p>/g : /<\/w:p>/g, "\n")
    .replace(/<w:tab\s*\/>/g, "\t")
    .replace(/<(?:w|a):br\s*\/>/g, "\n");
  const stripped = normalized.replace(/<[^>]+>/g, " ");
  return decodeXmlEntities(stripped)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function extractOfficeXmlText(buffer, kind) {
  return new Promise((resolve) => {
    const matcher =
      kind === "docx"
        ? /^word\/(?:document|header\d+|footer\d+)\.xml$/i
        : /^ppt\/(?:slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/i;

    yauzl.fromBuffer(buffer, { lazyEntries: true }, (err, zipfile) => {
      if (err || !zipfile) return resolve(null);
      const chunksMap = new Map();
      let entries = 0;
      let totalBytes = 0;
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        try {
          zipfile.close();
        } catch {}
        resolve(val);
      };

      zipfile.readEntry();
      zipfile.on("entry", (entry) => {
        entries += 1;
        if (entries > 400 || entry.fileName.includes("..")) return done(null);
        const name = String(entry.fileName || "").replace(/\\/g, "/");
        if (!matcher.test(name) || entry.uncompressedSize > 6 * 1024 * 1024) {
          zipfile.readEntry();
          return;
        }
        totalBytes += entry.uncompressedSize;
        if (totalBytes > 15 * 1024 * 1024) return done(null);

        zipfile.openReadStream(entry, (sErr, stream) => {
          if (sErr || !stream) {
            zipfile.readEntry();
            return;
          }
          const parts = [];
          stream.on("data", (c) => parts.push(c));
          stream.on("error", () => zipfile.readEntry());
          stream.on("end", () => {
            chunksMap.set(name, Buffer.concat(parts).toString("utf8"));
            zipfile.readEntry();
          });
        });
      });
      zipfile.on("error", () => done(null));
      zipfile.on("end", () => {
        const sortedNames = [...chunksMap.keys()].sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true }),
        );
        const sections = sortedNames.map((n) => stripOfficeXml(chunksMap.get(n), kind)).filter(Boolean);
        const joined = sections.join("\n\n").slice(0, 200_000).trim();
        done(joined || null);
      });
    });
  });
}

/**
 * Extracts searchable text from supported local documents (TXT, MD, CSV, JSON, TEX, DOCX, PPTX, PDF).
 * For scanned PDFs or images with no extractable text, sets `ocrRequired: true` honestly instead
 * of pretending the file is searchable; users can then run opt-in local OCR.
 */
export async function extractDocumentText(buffer, mime, fileName) {
  const ext = path.extname(String(fileName || "")).toLowerCase();
  if (TEXT_MIMES.has(mime) || TEXT_EXTS.has(ext)) {
    const text = buffer.toString("utf8").replace(/\u0000/g, "").slice(0, 250_000).trim();
    return { extractedText: text || null, ocrRequired: false };
  }

  if (mime === DOCX_MIME || ext === ".docx") {
    const text = await extractOfficeXmlText(buffer, "docx");
    return { extractedText: text, ocrRequired: false };
  }

  if (mime === PPTX_MIME || ext === ".pptx") {
    const text = await extractOfficeXmlText(buffer, "pptx");
    return { extractedText: text, ocrRequired: false };
  }

  if (mime?.startsWith("image/") || IMAGE_EXTS.has(ext)) {
    return { extractedText: null, ocrRequired: true };
  }

  if (mime === "application/pdf" || ext === ".pdf") {
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(buffer),
        verbosity: 0,
        useWorkerFetch: false,
        isEvalSupported: false,
      }).promise;
      const pages = Math.min(doc.numPages || 0, 80);
      const chunks = [];
      let totalLen = 0;
      for (let p = 1; p <= pages && totalLen < 200_000; p += 1) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const line = content.items.map((item) => item.str || "").join(" ").replace(/\s+/g, " ").trim();
        if (line) {
          chunks.push(line);
          totalLen += line.length;
        }
      }
      if (typeof doc.cleanup === "function") await doc.cleanup();
      const text = chunks.join("\n").slice(0, 200_000).trim();
      if (text.length < 20) {
        return { extractedText: null, ocrRequired: true };
      }
      return { extractedText: text, ocrRequired: false };
    } catch {
      return { extractedText: null, ocrRequired: false };
    }
  }

  return { extractedText: null, ocrRequired: false };
}
