import assert from "node:assert/strict";
import test from "node:test";
import { gradeAnswer } from "../src/engine/grading.js";

test("multiple_select: grades exact and computes safe partial credit", () => {
  const q = {
    type: "multiple_select",
    options: [
      { id: "A", text: "Stack is LIFO" },
      { id: "B", text: "Queue is LIFO" },
      { id: "C", text: "Queue is FIFO" },
    ],
    correctAnswer: "A,C",
  };
  const exact = gradeAnswer(q, "C, A");
  assert.equal(exact.isCorrect, true);
  assert.equal(exact.partialCredit, 1);

  const partial = gradeAnswer(q, "A");
  assert.equal(partial.isCorrect, false);
  assert.equal(partial.partialCredit, 0.5);

  const wrong = gradeAnswer(q, "A, B");
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.partialCredit, 0);
});

test("true_false, fill_blank, ordering, matching, and algorithm_analysis grade deterministically", () => {
  assert.equal(gradeAnswer({ type: "true_false", correctAnswer: "true" }, "True").isCorrect, true);
  assert.equal(gradeAnswer({ type: "true_false", correctAnswer: "false" }, "True").isCorrect, false);

  assert.equal(gradeAnswer({ type: "fill_blank", correctAnswer: "Quick Sort,Quicksort" }, "quicksort").isCorrect, true);
  assert.equal(gradeAnswer({ type: "algorithm_analysis", correctAnswer: "O(n log n)" }, "O(nlogn)").isCorrect, true);

  const ord = { type: "ordering", correctAnswer: '["Parse","Validate","Install"]' };
  assert.equal(gradeAnswer(ord, "parse, validate, install").isCorrect, true);
  assert.equal(gradeAnswer(ord, "validate, parse, install").isCorrect, false);
  assert.ok(gradeAnswer(ord, "parse, install, validate").partialCredit > 0);

  const match = { type: "matching", correctAnswer: '{"Stack":"LIFO","Queue":"FIFO"}' };
  assert.equal(gradeAnswer(match, '{"Stack":"lifo","Queue":"fifo"}').isCorrect, true);
  assert.equal(gradeAnswer(match, '{"Stack":"lifo","Queue":"lifo"}').partialCredit, 0.5);
});

test("short_answer with rubric flags selfAssessable transparently", () => {
  const q = {
    type: "short_answer",
    correctAnswer: "Explain LIFO and pointer updates.",
    rubric: { criteria: ["Mentions top pointer", "Mentions O(1) push/pop"] },
  };
  const g = gradeAnswer(q, "Uses top pointer in O(1)");
  assert.equal(g.selfAssessable, true);
  assert.ok(g.rubric);
});
