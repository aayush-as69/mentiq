import assert from "node:assert/strict";
import test from "node:test";
import { markdownToText, parseInline, parseMarkdown } from "../src/lib/markdown.js";

test("headings, lists, code and paragraphs", () => {
  const blocks = parseMarkdown("## Stacks\n\n- push\n- pop\n\n1. first\n2. second\n\n```\nint x;\n```\nA plain line\nthat continues.");
  assert.deepEqual(blocks.map((b) => b.type), ["heading", "list", "list", "code", "paragraph"]);
  assert.equal(blocks[0].level, 2);
  assert.equal(blocks[2].ordered, true);
  assert.equal(blocks[3].text, "int x;");
});

test("inline bold, code and only https links", () => {
  const parts = parseInline("**LIFO** uses `push` [docs](https://example.com) [bad](javascript:alert(1))");
  assert.ok(parts.some((p) => p.t === "bold" && p.v === "LIFO"));
  assert.ok(parts.some((p) => p.t === "code" && p.v === "push"));
  assert.ok(parts.some((p) => p.t === "link" && p.href === "https://example.com"));
  assert.ok(!parts.some((p) => p.t === "link" && p.href.startsWith("javascript")));
});

test("plain text for previews and search", () => {
  assert.equal(markdownToText("## Title\n- **a** and `b`"), "Title a and b");
});
