#!/usr/bin/env node
// End-to-end check against a running Mentiq with a fresh data folder:
//   npm run reset -- --yes && npm start      (in one terminal)
//   npm run smoke                             (in another; BASE=http://127.0.0.1:3000 by default)
// It onboards the local learner, takes the diagnostic, practises, and runs a mock exam, checking the
// exam safeguards (no hints or answers during an open exam, one grading per submit) and the
// localhost-only request checks along the way.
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
  const r = await call("POST", "/api/onboarding", { name: "Smoke Test", exam: "Board exam", confidence: 3, pace: "steady", dailyMinutes: 30 });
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

for (const page of ["/", "/dashboard", "/practice", "/reviews", "/progress", "/plan", "/learner-model", "/concepts", "/tutor?q=hello", "/exam", "/teacher", "/teacher/analytics", "/admin", "/admin/questions", "/admin/syllabus"]) {
  await check(`page ${page}`, async () => assert.equal((await call("GET", page)).status, 200));
}

for (const [state, name, note] of results) console.log(`${state.padEnd(4)} ${name}${note ? ` (${note})` : ""}`);
const failed = results.filter((r) => r[0] === "FAIL").length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
