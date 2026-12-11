import assert from "node:assert/strict";
import test from "node:test";
import { emptyRecord, updateMastery } from "../src/engine/mastery.js";
import { nextReview } from "../src/engine/spaced.js";

const evidence = (over) => ({ isCorrect: true, difficulty: 2, selfConfidence: 0.6, hintsUsed: 0, timeSeconds: 30, expectedSeconds: 60, ...over });

test("mastery rises on a clean correct answer and falls on a misconception", () => {
  const start = emptyRecord();
  const up = updateMastery(start, evidence());
  assert.ok(up.mastery > start.mastery);
  const down = updateMastery(up, evidence({ isCorrect: false, errorType: "misconception" }));
  assert.ok(down.mastery < up.mastery);
  assert.equal(down.attempts, 2);
});

test("mastery stays within bounds and a full solution reveal earns nothing", () => {
  let record = emptyRecord();
  for (let i = 0; i < 50; i += 1) record = updateMastery(record, evidence({ difficulty: 4 }));
  assert.ok(record.mastery <= 0.98);
  const revealed = updateMastery(record, evidence({ hintsUsed: 4 }));
  assert.equal(revealed.delta, 0);
});

test("spaced review: success grows the interval, failure shortens it", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const first = nextReview(null, { isCorrect: true, mastery: 0.5, now });
  assert.equal(first.intervalDays, 1);
  const second = nextReview(first, { isCorrect: true, mastery: 0.6, now: new Date("2026-01-02T12:00:00Z") });
  assert.equal(second.intervalDays, 3);
  const failed = nextReview(second, { isCorrect: false, mastery: 0.4, now: new Date("2026-01-06T00:00:00Z") });
  assert.ok(failed.intervalDays < second.intervalDays);
  assert.equal(failed.lastResult, "failed");
});
