import assert from "node:assert/strict";
import test from "node:test";
import { gradeAnswer, isHedged, mentionsWithoutNegation, parseNumber } from "../src/engine/grading.js";

const numeric = { correctAnswer: "1.5", tolerance: 0.02, unit: "A" };
const keyword = { keywords: [["increase", "increases"], ["resistance"]], correctAnswer: "Resistance increases." };
const choice = { options: [{ id: "A", text: "x" }, { id: "B", text: "y" }], correctAnswer: "B", distractorMap: { A: "MC1" } };

test("numbers: plain, fraction, scientific, minus signs", () => {
  assert.equal(parseNumber("3/4"), 0.75);
  assert.equal(parseNumber("2.5 x 10^3"), 2500);
  assert.equal(parseNumber("−20"), -20);
  assert.equal(parseNumber("9.8 m/s2"), 9.8);
  assert.equal(parseNumber("abc"), null);
});

test("numbers: a decimal comma is read as a decimal, a thousands comma is not", () => {
  assert.equal(parseNumber("1,5"), 1.5);
  assert.equal(parseNumber("0,25 A"), 0.25);
  assert.equal(parseNumber("1,500"), 1500);
  assert.equal(parseNumber("12,000"), 12000);
  assert.equal(gradeAnswer(numeric, "1,5").isCorrect, true);
});

test("numbers: an answer that offers two values is marked wrong", () => {
  for (const hedge of ["1.5 or -1.5", "1.5 and 2", "±1.5", "1.5 +/- 0.1"]) {
    assert.equal(isHedged(hedge), true, hedge);
    const g = gradeAnswer(numeric, hedge);
    assert.equal(g.isCorrect, false, hedge);
    assert.equal(g.blank, false, hedge);
  }
  assert.equal(gradeAnswer(numeric, "1.5 A").isCorrect, true);
  assert.equal(gradeAnswer(numeric, "").blank, true);
});

test("keywords: a negated keyword does not count", () => {
  assert.equal(mentionsWithoutNegation("it does not increase", "increase"), false);
  assert.equal(mentionsWithoutNegation("it doesn't increase", "increase"), false);
  assert.equal(mentionsWithoutNegation("it increases", "increase"), true);
  assert.equal(mentionsWithoutNegation("not the speed. it does increase", "increase"), true);
  assert.equal(mentionsWithoutNegation("current does not change", "does not change"), true);
  assert.equal(gradeAnswer(keyword, "The resistance increases").isCorrect, true);
  assert.equal(gradeAnswer(keyword, "The resistance does not increase").isCorrect, false);
});

test("choice: graded by option id, distractor reported", () => {
  assert.equal(gradeAnswer(choice, "b").isCorrect, true);
  const wrong = gradeAnswer(choice, "A");
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.distractorCode, "MC1");
  assert.equal(gradeAnswer(choice, "Z").blank, true);
});
