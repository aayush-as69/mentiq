#!/usr/bin/env node
// End-to-end check against a running Mentiq with a fresh data folder:
//   npm run reset -- --yes && npm start      (in one terminal)
//   npm run smoke                             (in another; BASE=http://127.0.0.1:3000 by default)
// It onboards the local learner with the Class 10 Physics pack, takes the check-up, practises and runs a
// mock exam, checking the exam safeguards (no hints or answers during an open exam, one grading per
// submit) and the localhost-only request checks. Then it installs the Data Structures pack, switches to
// it, adds, reads and deletes notes, files and links, exports and imports packs, and removes a pack.
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://127.0.0.1:3000";
const results = [];

async function call(method, path, body, headers = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json", Origin: BASE } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* html or plain text */ }
  return { status: response.status, data };
}

async function check(name, fn) {
  try {
    const note = await fn();
    results.push(["ok", name, note ?? ""]);
  } catch (error) {
    results.push(["FAIL", name, error.message]);
  }
}

const idsIn = (html) => [...new Set([...html.matchAll(/\\"id\\":(\d+),\\"code\\"/g)].map((m) => Number(m[1])))];

await check("health", async () => assert.equal((await call("GET", "/api/health")).status, 200));
await check("a write from another site is refused (CSRF)", async () => {
  const r = await call("POST", "/api/practice/answer", { questionId: 1, answer: "A" }, { Origin: "https://evil.example" });
  assert.equal(r.status, 403);
});
await check("onboarding saves the learner's name", async () => {
  const none = await call("POST", "/api/onboarding", { name: "Smoke Test", studyLevel: "school", packs: [] });
  assert.equal(none.status, 400, "onboarding with no pack");
  const r = await call("POST", "/api/onboarding", { name: "Smoke Test", studyLevel: "school", board: "CBSE", grade: 10, packs: ["class10-physics"], exam: "Board exam", confidence: 3, pace: "steady", dailyMinutes: 30 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

await check("diagnostic is taken once", async () => {
  const page = await call("GET", "/diagnostic");
  const ids = idsIn(page.data);
  assert.ok(ids.length >= 5, `found ${ids.length} diagnostic questions`);
  const answers = ids.map((questionId) => ({ questionId, answer: "A", confidence: 0.5, timeSeconds: 20 }));
  const first = await call("POST", "/api/diagnostic/submit", { answers });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  const again = await call("POST", "/api/diagnostic/submit", { answers });
  assert.equal(again.status, 409, "second diagnostic submit");
  return `${first.data.answered} answers`;
});

let practised;
await check("practice: next question, answer, hint", async () => {
  const next = await call("GET", "/api/practice/next");
  assert.equal(next.status, 200, JSON.stringify(next.data));
  practised = next.data.question.id;
  const answer = await call("POST", "/api/practice/answer", { questionId: practised, answer: "1", timeSeconds: 30 });
  assert.equal(answer.status, 200, JSON.stringify(answer.data));
  assert.equal(typeof answer.data.mastery.after, "number");
  const hint = await call("POST", "/api/practice/hint", { questionId: practised, level: 1 });
  assert.equal(hint.status, 200);
});

await check("bad ids get 400, not a server error", async () => {
  assert.equal((await call("PATCH", "/api/exam/abc", { answers: {}, marked: [] })).status, 400);
  assert.equal((await call("POST", "/api/exam/-1/submit", { answers: {} })).status, 400);
});

let attemptId;
let examIds = [];
await check("mock exam starts, and starting again resumes it", async () => {
  const start = await call("POST", "/api/exam/start");
  assert.equal(start.status, 200, JSON.stringify(start.data));
  attemptId = start.data.attemptId;
  assert.equal((await call("POST", "/api/exam/start")).data.attemptId, attemptId);
  examIds = idsIn((await call("GET", `/exam/${attemptId}`)).data);
  assert.ok(examIds.length > 0);
  return `${examIds.length} questions`;
});

await check("open exam: hints, answer checking and AI notes are refused", async () => {
  const q = examIds[0];
  assert.equal((await call("POST", "/api/practice/hint", { questionId: q, level: 4 })).status, 409);
  assert.equal((await call("POST", "/api/practice/answer", { questionId: q, answer: "A" })).status, 409);
  assert.equal((await call("POST", "/api/practice/feedback", { questionId: q, answer: "A", errorType: "x", mastery: 0.5 })).status, 409);
});

await check("open exam: practice never serves an exam question", async () => {
  for (let i = 0; i < 15; i += 1) {
    const next = await call("GET", "/api/practice/next");
    assert.equal(examIds.includes(next.data.question.id), false, `practice served exam question ${next.data.question.id}`);
  }
});

await check("progress saves while the exam is open", async () => {
  const answers = Object.fromEntries(examIds.map((id) => [String(id), "A"]));
  const r = await call("PATCH", `/api/exam/${attemptId}`, { answers, marked: [examIds[0]] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

await check("two submits at once grade the exam once", async () => {
  const answers = Object.fromEntries(examIds.map((id) => [String(id), "A"]));
  const [a, b] = await Promise.all([
    call("POST", `/api/exam/${attemptId}/submit`, { answers }),
    call("POST", `/api/exam/${attemptId}/submit`, { answers }),
  ]);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(b.status, 200, JSON.stringify(b.data));
  const graded = [a, b].filter((r) => typeof r.data.score === "number").length;
  assert.equal(graded, 1, "exactly one submit should grade");
  const page = await call("GET", `/exam/results/${attemptId}`);
  assert.equal(page.status, 200);
});

await check("after submit: saving is refused and hints unlock", async () => {
  assert.equal((await call("PATCH", `/api/exam/${attemptId}`, { answers: {}, marked: [] })).status, 409);
  assert.equal((await call("POST", "/api/practice/hint", { questionId: examIds[0], level: 1 })).status, 200);
});

// ── Several subjects, packs and My notes ──
async function upload(path, fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string") form.append(key, value);
    else form.append(key, value.blob, value.name);
  }
  const response = await fetch(BASE + path, { method: "POST", headers: { Origin: BASE }, body: form });
  return { status: response.status, data: await response.json().catch(() => null) };
}

let dsSubject;
let physicsSubject;
await check("library: install the Data Structures pack", async () => {
  const before = await call("GET", "/api/subjects");
  physicsSubject = before.data.activeSubjectId;
  assert.ok(physicsSubject, JSON.stringify(before.data));
  const r = await call("POST", "/api/packs", { packId: "data-structures-btech" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  dsSubject = r.data.subjectId;
  const again = await call("POST", "/api/packs", { packId: "data-structures-btech" });
  assert.equal(again.status, 200);
  assert.equal(again.data.installed, false, "installing twice is a no-op");
  assert.equal((await call("POST", "/api/packs", { packId: "no-such-pack" })).status, 404);
});
await check("switching subject scopes practice to the open subject", async () => {
  assert.equal((await call("POST", "/api/subjects/active", { subjectId: 99999 })).status, 404);
  assert.equal((await call("POST", "/api/subjects/active", { subjectId: dsSubject })).status, 200);
  const page = await call("GET", "/diagnostic");
  assert.match(page.data, /Data Structures/);
  const ids = idsIn(page.data);
  assert.ok(ids.length >= 5, `found ${ids.length} check-up questions`);
  const answers = ids.map((questionId) => ({ questionId, answer: "A", confidence: 0.5, timeSeconds: 20 }));
  assert.equal((await call("POST", "/api/diagnostic/submit", { answers })).status, 200);
  const next = await call("GET", "/api/practice/next");
  assert.equal(next.status, 200, JSON.stringify(next.data));
  assert.match(next.data.question.conceptSlug ?? "", /^ds-/, "practice question comes from the open subject");
  const subjects = await call("GET", "/api/subjects");
  assert.equal(subjects.data.activeSubjectId, dsSubject);
  assert.equal(subjects.data.subjects.length, 2);
  return `${ids.length} questions`;
});

let noteId;
let fileId;
await check("my notes: add, edit and search a note", async () => {
  const bad = await call("POST", "/api/notes", { kind: "note", title: "x", conceptSlug: "not-a-topic" });
  assert.equal(bad.status, 400);
  const r = await call("POST", "/api/notes", { kind: "note", title: "Unit 2 class notes", body: "## Stacks\n- **LIFO**: last in, first out", conceptSlug: "ds-stacks", tags: "unit-2, Class Notes" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  noteId = r.data.id;
  assert.equal((await call("PATCH", `/api/notes/${noteId}`, { title: "Unit 2 stacks", tags: ["unit-2"] })).status, 200);
  const list = await call("GET", "/notes?q=stacks");
  assert.match(list.data, /Unit 2 stacks/);
  const topic = await call("GET", "/topics/ds-stacks");
  assert.equal(topic.status, 200);
  assert.match(topic.data, /Unit 2 stacks/, "the note shows on its topic page");
  const link = await call("POST", "/api/notes", { kind: "link", title: "Script link", url: "javascript:alert(1)" });
  assert.equal(link.status, 400, "only http and https links");
});
await check("my notes: upload, view and download files", async () => {
  const pdf = "%PDF-1.4\n% smoke test\n";
  const r = await upload("/api/notes", { file: { blob: new Blob([pdf], { type: "application/pdf" }), name: "lab manual.pdf" }, subjectId: String(dsSubject), tags: "lab" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  fileId = r.data.id;
  const view = await fetch(`${BASE}/api/notes/${fileId}/file`);
  assert.equal(view.status, 200);
  assert.equal(await view.text(), pdf);
  assert.match(view.headers.get("content-disposition"), /^inline/);
  const html = await upload("/api/notes", { file: { blob: new Blob(["<script>alert(1)</script>"], { type: "text/html" }), name: "page.html" } });
  assert.equal(html.status, 200);
  const served = await fetch(`${BASE}/api/notes/${html.data.id}/file`);
  assert.match(served.headers.get("content-disposition"), /^attachment/, "HTML is downloaded, never shown");
  assert.match(served.headers.get("content-security-policy") ?? "", /sandbox/);
  assert.equal((await call("DELETE", `/api/notes/${html.data.id}`)).status, 200);
  assert.equal((await fetch(`${BASE}/api/notes/${html.data.id}/file`)).status, 404);
  const empty = await upload("/api/notes", { title: "no file" });
  assert.equal(empty.status, 400);
});
await check("packs: export, import and the online catalogue switch", async () => {
  const exported = await fetch(`${BASE}/api/packs/data-structures-btech`);
  assert.equal(exported.status, 200);
  const pack = await exported.json();
  assert.equal(pack.id, "data-structures-btech");
  const junk = await upload("/api/packs/import", { file: { blob: new Blob(["not json"], { type: "application/json" }), name: "pack.json" } });
  assert.equal(junk.status, 422);
  const changed = await upload("/api/packs/import", { file: { blob: new Blob([JSON.stringify({ ...pack, version: "9.9.9" })], { type: "application/json" }), name: "pack.json" } });
  assert.equal(changed.status, 409, "a different version of an installed pack is refused");
  const catalog = await call("GET", "/api/packs/catalog");
  if (process.env.MENTIQ_CATALOG_URL === "off") assert.equal(catalog.status, 403, JSON.stringify(catalog.data));
  return `catalogue ${catalog.status}`;
});
for (const page of ["/library", "/library/data-structures-btech", "/notes", "/notes?kind=file", `/notes/${noteId}`, `/notes/${fileId}`, "/topics/ds-bst", "/topics/ohms-law"]) {
  await check(`page ${page}`, async () => assert.equal((await call("GET", page)).status, 200));
}
await check("removing the open pack keeps your notes and falls back to another subject", async () => {
  const r = await call("DELETE", "/api/packs/data-structures-btech");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const note = await call("GET", `/notes/${noteId}`);
  assert.equal(note.status, 200, "the note survives");
  assert.match(note.data, /Not filed under a subject yet/);
  assert.equal((await call("GET", "/dashboard")).status, 200);
  const next = await call("GET", "/api/practice/next");
  assert.equal(next.status, 200);
  assert.doesNotMatch(next.data.question.conceptSlug ?? "", /^ds-/);
  assert.equal((await call("POST", "/api/subjects/active", { subjectId: physicsSubject })).status, 200);
  assert.equal((await call("DELETE", `/api/notes/${fileId}`)).status, 200);
});

for (const page of ["/", "/dashboard", "/practice", "/reviews", "/progress", "/plan", "/learner-model", "/concepts", "/tutor?q=hello", "/exam", "/teacher", "/teacher/analytics", "/admin", "/admin/questions", "/admin/syllabus"]) {
  await check(`page ${page}`, async () => assert.equal((await call("GET", page)).status, 200));
}

for (const [state, name, note] of results) console.log(`${state.padEnd(4)} ${name}${note ? ` (${note})` : ""}`);
const failed = results.filter((r) => r[0] === "FAIL").length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
