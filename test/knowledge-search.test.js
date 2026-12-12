import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./register-aliases.mjs";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-know-"));
process.env.MENTIQ_DATA_DIR = tmpDir;
process.env.MENTIQ_SAMPLE_CLASS = "false";

const { db, ensureReady, closeDb } = await import("../src/db/index.js");
const { users } = await import("../src/db/schema.js");
const { saveOnboarding } = await import("../src/services/students.js");
const {
  createItem,
  updateItem,
  getItem,
  getNoteGraph,
  listNoteVersions,
  restoreNoteVersion,
  deleteItem,
  restoreItem,
  createFileItem,
  readItemFile,
  createAnnotation,
  listAnnotations,
  deleteAnnotation,
} = await import("../src/services/notes.js");
const { universalSearch } = await import("../src/services/search.js");
const { extractNoteLinks, parseMarkdown } = await import("../src/lib/markdown.js");
const { eq } = await import("drizzle-orm");

test.after(async () => {
  await closeDb();
  rmSync(tmpDir, { recursive: true, force: true });
});

test("Markdown extended parser supports tables, checklists, blockquotes, KaTeX math, and [[note links]]", () => {
  const md = [
    "# AVL Rotations",
    "",
    "> Balance factor must stay in $\\{-1, 0, +1\\}$.",
    "",
    "$$",
    "T(n) = O(\\log n)",
    "$$",
    "",
    "- [x] Implement LL rotation",
    "- [ ] Review [[Binary Search Trees]]",
    "",
    "| Case | Rotation |",
    "| --- | --- |",
    "| LL | Right |",
  ].join("\n");

  const blocks = parseMarkdown(md);
  const types = blocks.map((b) => b.type);
  assert.deepEqual(types, ["heading", "quote", "math", "list", "table"]);
  assert.equal(blocks[3].checklist, true);
  assert.equal(blocks[3].items[0].checked, true);
  assert.equal(blocks[3].items[1].checked, false);
  assert.deepEqual(extractNoteLinks(md), ["Binary Search Trees"]);
});

test("Knowledge workspace handles backlinks, versions, trash/restore, SHA-256 dedup, PDF OCR honesty, annotations, and universal search", async () => {
  await ensureReady();
  const [local] = await db.select().from(users).where(eq(users.isSample, false)).limit(1);
  assert.ok(local);

  await saveOnboarding(local.id, {
    name: "Knowledge Tester",
    studyLevel: "university",
    university: "Generic Technical University",
    programme: "B.Tech",
    branch: "CSE",
    academicYear: 2,
    semester: 3,
    packs: ["data-structures-btech"],
    skip: true,
    dailyMinutes: 50,
  });

  // 1. Create two linked notes
  const { id: bstNoteId } = await createItem(local.id, {
    kind: "note",
    title: "Binary Search Trees",
    body: "Inorder traversal yields sorted order.",
    tags: ["trees", "midsem"],
    collection: "Sem 3 Notes",
    isBookmarked: true,
  });

  const { id: avlNoteId } = await createItem(local.id, {
    kind: "note",
    title: "AVL Balance Notes",
    body: "Builds directly on [[Binary Search Trees]] using $h = O(\\log n)$.",
    tags: ["trees"],
    collection: "Sem 3 Notes",
  });

  const bst = await getItem(local.id, bstNoteId);
  const graph = await getNoteGraph(local.id, bst);
  assert.equal(graph.backlinks.length, 1);
  assert.equal(graph.backlinks[0].title, "AVL Balance Notes");

  // 2. Edit & restore note version
  await updateItem(local.id, avlNoteId, { body: "Updated AVL notes with LR rotation case." });
  const versions = await listNoteVersions(local.id, avlNoteId);
  assert.equal(versions.length, 1);
  assert.ok(versions[0].body.includes("[[Binary Search Trees]]"));

  await restoreNoteVersion(local.id, avlNoteId, versions[0].id);
  const restoredAvl = await getItem(local.id, avlNoteId);
  assert.ok(restoredAvl.body.includes("[[Binary Search Trees]]"));

  // 3. Soft trash & restore
  await deleteItem(local.id, bstNoteId);
  await assert.rejects(() => getItem(local.id, bstNoteId), /not in your notes|isn't in your notes/i);
  await restoreItem(local.id, bstNoteId);
  const unarchived = await getItem(local.id, bstNoteId);
  assert.equal(unarchived.title, "Binary Search Trees");

  // 4. Text file upload + SHA-256 duplicate detection
  const txtPayload = new Blob(["Kruskal minimum spanning tree disjoint union find uniqueness token xyzzy789"], { type: "text/plain" });
  txtPayload.name = "mst-handout.txt";
  const upload1 = await createFileItem(local.id, txtPayload, { title: "MST Handout", collection: "Graphs" });
  assert.equal(upload1.duplicateOf, null);

  const uploadDup = await createFileItem(local.id, txtPayload, { title: "MST Copy" });
  assert.ok(uploadDup.duplicateOf);
  assert.equal(uploadDup.duplicateOf.id, upload1.id);

  // Soft deleting hides file reads too
  await deleteItem(local.id, uploadDup.id);
  await assert.rejects(() => readItemFile(local.id, uploadDup.id), /404|isn't in your notes/);

  // 5. Minimal PDF without extractable text must honestly report ocrRequired: true
  const minimalBlankPdf = Buffer.from("%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n");
  const pdfBlob = new Blob([minimalBlankPdf], { type: "application/pdf" });
  pdfBlob.name = "scanned-lecture.pdf";
  const scannedUpload = await createFileItem(local.id, pdfBlob, { title: "Scanned Lecture" });
  assert.equal(scannedUpload.ocrRequired, true);

  // 6. Document annotations bound to page
  const ann = await createAnnotation(local.id, scannedUpload.id, { page: 3, quote: "Theorem 4", note: "Verify induction step", color: "forest" });
  const annList = await listAnnotations(local.id, scannedUpload.id);
  assert.equal(annList.length, 1);
  assert.equal(annList[0].page, 3);
  await deleteAnnotation(local.id, scannedUpload.id, ann.id);
  assert.equal((await listAnnotations(local.id, scannedUpload.id)).length, 0);

  // 7. Universal offline search finds pack concepts AND uploaded document text
  const conceptSearch = await universalSearch(local.id, "AVL Trees");
  assert.ok(conceptSearch.results.some((r) => r.kind === "concept" && /AVL/i.test(r.title)));

  const fileSearch = await universalSearch(local.id, "xyzzy789");
  assert.ok(fileSearch.results.some((r) => r.kind === "file" && r.title === "MST Handout"));
});
