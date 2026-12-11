import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { audienceFit, audienceLabel } from "../src/packs/audience.js";
import { crossCheck, parsePack } from "../src/packs/schema.js";

const load = (id) => JSON.parse(readFileSync(new URL(`../packs/${id}.json`, import.meta.url), "utf8"));
const catalog = JSON.parse(readFileSync(new URL("../packs/catalog.json", import.meta.url), "utf8"));

test("every bundled pack in the catalogue parses and passes its checks", () => {
  assert.ok(catalog.packs.length >= 2);
  for (const entry of catalog.packs) {
    const pack = parsePack(load(entry.id));
    assert.equal(pack.id, entry.id);
    assert.equal(pack.version, entry.version);
    assert.equal(pack.questions.length, entry.counts.questions);
  }
});

test("slugs and codes are unique across packs, so two packs can be installed together", () => {
  const packs = catalog.packs.map((e) => parsePack(load(e.id)));
  const all = (pick) => packs.flatMap(pick);
  for (const [label, values] of [["concept", all((p) => p.concepts.map((c) => c.slug))], ["question", all((p) => p.questions.map((q) => q.code))], ["misconception", all((p) => p.misconceptions.map((m) => m.code))]]) {
    assert.equal(new Set(values).size, values.length, `a ${label} appears in two packs`);
  }
});

test("the Data Structures pack gives every topic check-up questions and spreads its answers", () => {
  const pack = parsePack(load("data-structures-btech"));
  for (const c of pack.concepts) assert.ok(pack.questions.some((q) => q.concept === c.slug && q.diag), `${c.slug} has no check-up question`);
  const answers = pack.questions.filter((q) => q.options).map((q) => q.answer);
  for (const letter of ["A", "B", "C", "D"]) assert.ok(answers.filter((a) => a === letter).length >= 5, `few answers are ${letter}`);
});

test("cross-check catches broken references", () => {
  const pack = parsePack(load("data-structures-btech"));
  const broken = structuredClone(pack);
  broken.questions[0].concept = "nowhere";
  broken.concepts[0].prereq = ["missing-topic"];
  broken.notes.push({ ...broken.notes[0], title: "Stray", concept: "also-missing" });
  const problems = crossCheck(broken);
  assert.ok(problems.some((p) => p.includes("unknown concept \"nowhere\"")));
  assert.ok(problems.some((p) => p.includes("missing-topic")));
  assert.ok(problems.some((p) => p.includes("also-missing")));
  assert.throws(() => parsePack(broken), /problems/);
});

test("the schema refuses unsafe or malformed packs", () => {
  const pack = load("data-structures-btech");
  assert.throws(() => parsePack({ ...pack, links: [{ title: "x", url: "http://example.com" }] }), /https/);
  assert.throws(() => parsePack({ ...pack, id: "Bad Id" }), /valid Mentiq pack/);
  assert.throws(() => parsePack({ ...pack, format: 99 }), /valid Mentiq pack/);
});

test("audience fit prefers packs for the same course and branch", () => {
  const ds = { level: "college", course: "B.Tech", branch: "CSE", year: 2 };
  const physics = { level: "school", board: "CBSE", grade: 10 };
  const cse = { studyLevel: "college", course: "b.tech", branch: "CSE", year: 2 };
  assert.ok(audienceFit(ds, cse) > audienceFit(ds, { ...cse, branch: "ME" }));
  assert.equal(audienceFit(physics, cse), 0);
  assert.ok(audienceFit(physics, { studyLevel: "school", board: "CBSE", grade: 10 }) > audienceFit(physics, { studyLevel: "school", grade: 9 }));
  assert.equal(audienceLabel(ds), "B.Tech · CSE · Year 2");
  assert.equal(audienceLabel(physics), "CBSE · Class 10");
});
