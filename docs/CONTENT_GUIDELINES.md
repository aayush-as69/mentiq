# mentiq — Study Pack Content & Community Guidelines

These guidelines apply to bundled packs, personal packs built in Pack Studio, and external community pack submissions.

---

## 1. Educational Integrity & Provenance Rules

1. **Be Honest About Origins (`reviewStatus` & `provenance`):**
   - `official`: Bundled and verified by core maintainers (`packs/*.json`).
   - `reviewed`: Verified against a published curriculum with clean CI validation.
   - `community`: Contributed externally; not yet syllabus-verified by core maintainers.
   - `personal`: Local custom or forked pack owned by an individual student.
2. **Never Fabricate University PYQs or Syllabi:**
   - Do not mark a pack as university-specific (e.g., `"AKTU"`, `"VTU"`, `"CBSE"`) unless its unit breakdown has been checked against that institution's authoritative published syllabus.
   - Clearly label original exam-style practice questions in `question.provenance` (`"original-exam-style"`) rather than claiming they are past official exam questions unless genuinely verified public papers.
3. **Attribution & Forking:**
   - When cloning or extending an existing pack in Pack Studio, preserve `sourcePackId` and original licensing attribution. Never overwrite an `official` pack silently.

---

## 2. Quality Requirements for Shared Packs

- **Acyclic Prerequisite Graph:** Every `concept.prereq` edge must reference an existing concept slug within the same pack and form a strict DAG (zero cycles).
- **Worked Explanations on Every Question:** Include clear step-by-step `explanation`, at least 1 progressive hint in `hints`, and realistic distractor mappings (`dm` / `wp` / `mis`) wherever diagnostic value applies.
- **Stable Entity Identifiers:** Never rename `concept.slug`, `chapter.slug`, or `question.code` lightly between patch releases; if a refactor requires renaming, declare explicit mappings under `migrations.renamedConcepts` and `migrations.renamedQuestions` so student progress migrates cleanly without loss.
- **Safe Media & Links:**
  - All external resource links (`links[]`) must use `https://` URLs pointing to reputable open educational sources (no shortened links, tracking URLs, paywalls, or affiliate links).
  - Never embed inline `<script>`, external font CSS imports, or executable code inside Markdown study notes.
- **Code & Math Examples:**
  - Use fenced language blocks (` ```c `, ` ```python `) tested for syntactic correctness.
  - Wrap equations in standard KaTeX delimiters (`$...$` inline, `$$...$$` display).

---

## 3. Licensing

Every pack must carry a clear open licence string (`licence`), such as `MIT`, `CC-BY-4.0`, `CC-BY-SA-4.0`, or `CC0-1.0`. Include a `LICENSE` file at the root of `.mentiqpack` archives. Proprietary copyrighted textbooks or commercial question banks must **not** be redistributed without explicit written permission.

---

## 4. Automated Validation Workflow (Pre-Submission & CI)

Before opening a pull request or sharing a `.json` / `.mentiqpack` archive:

```bash
# Validate individual pack or archive (Ajv v1/v2, DAG cycles, ref integrity, zip safety)
node scripts/validate-pack.mjs path/to/your-pack.mentiqpack

# If updating bundled packs in ./packs/, regenerate packs/catalog.json checksums:
npm run packs

# Verify catalog hashes match cleanly (what CI runs):
npm run packs -- --check
```

A pack is eligible for listing only when `validate-pack.mjs` exits `0` with zero schema, cross-reference, cycle, or security errors.
