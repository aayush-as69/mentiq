# mentiq — Study Pack Specification (v1 JSON & v2 `.mentiqpack`)

mentiq distributes curriculum content as self-contained, cryptographically verifiable study packs rather than hardcoding subjects into source code.

---

## 1. Supported Formats

### Format 1 — Single JSON Pack (`*.json`)
Lightweight standalone JSON file containing metadata, chapters/units, concepts, prerequisite DAG edges, questions, misconceptions, exam template, notes, links, and flashcards. Bundled packs live in `packs/*.json`.

### Format 2 — Extended `.mentiqpack` Archive (`*.mentiqpack`)
Standard ZIP container (`format: 2`, `schemaVersion: "2.0.0"`) designed for multi-file authoring, bundled diagrams/assets, modular topic markdown, and institutional overlays.

```text
subject.mentiqpack
├── manifest.json       # Required v2 metadata + checksums/assets/overlays declarations
├── pack.json           # Normalized unified payload (or split modular directories below)
├── syllabus.json       # Chapters / units + weightages
├── concepts.json       # Concept graph + objectives + worked/code examples
├── questions/          # Question bank chunks or questions.json
├── notes/              # Study notes (*.md or notes.json)
├── flashcards/         # Flashcard decks (flashcards.json)
├── exams/              # Exam blueprints
├── assets/             # Local diagrams / figures (verified against asset list)
├── resources.json      # Verified HTTPS external references
├── overlays/           # Optional curriculum profile overlays
├── checksums.json      # Per-entry SHA-256 checksums
└── LICENSE             # Content licence text
```

---

## 2. Schema Validation (`src/packs/`)

Every imported or installed pack is checked sequentially before any write reaches PGlite:

1. **JSON Schema (`ajv` + `ajv-formats`):**
   - `src/packs/schemas/pack.v1.schema.json` (JSON Draft-07) for format `1`.
   - `src/packs/schemas/pack.v2.schema.json` (JSON Draft-07) for `.mentiqpack` `manifest.json`.
2. **Zod Normalization (`src/packs/schema.js`):** Strict size caps (`MAX_PACK_BYTES = 15 MB`), string lengths, regex validation on misconception trigger patterns, HTTPS-only URL rules, and SemVer formatting (`^\d+\.\d+\.\d+$`).
3. **Graph & Reference Cross-Checking (`src/packs/validator.js` `validatePackReport()` + `schema.js` `crossCheck()`):**
   - **Duplicate identifiers:** Rejects duplicate chapter slugs, concept slugs, question codes, misconception codes, or subject-slug collisions.
   - **Reference integrity:** Ensures every concept maps to a declared chapter, every prerequisite/related slug exists, every question/note/flashcard/misconception resolves to an existing concept/code, and every question points to valid misconception codes.
   - **Cycle detection (`detectPrerequisiteCycles()`):** DFS traversal over `prereq` edges rejects cyclic dependencies (e.g., `a -> b -> a`) with readable cycle traces.
   - **Grading & Exam Blueprint Checks:** Validates supported `type` enums, MCQ/multiple-select options match `answer`, and exam `difficulty` distributions/counts remain consistent.
   - **App Compatibility:** Checks `minAppVersion` against `APP_VERSION` (`3.0.0`).
   - **Archive Asset Verification:** When loading a `.mentiqpack`, confirms declared assets exist in the ZIP archive.

---

## 3. Core Entity Specification

### Pack Top-Level Fields
| Field | Required | Description |
|---|---|---|
| `format` | Yes | `1` (JSON) or `2` (`.mentiqpack`) |
| `schemaVersion` | v2 Yes | Schema semver (e.g., `"2.0.0"`) |
| `minAppVersion` | Optional | Minimum compatible mentiq version |
| `id` | Yes | Stable slug (`^[a-z0-9][a-z0-9-]{1,58}$`) |
| `version` | Yes | Pack semver (`x.y.z`) |
| `name` | Yes | Human-readable display title |
| `description` | Yes | Summary shown in Library & Pack Studio |
| `reviewStatus` | Recommended | `"official"` \| `"reviewed"` \| `"community"` \| `"personal"` (defaults to `"community"` when omitted) |
| `provenance` | Optional | Source metadata (`sourceType`, `curriculum`, `verifiedBy`, `notes`) |
| `audience` | Yes | `{ level, board, university, grade, course, programme, branch, year, semester, language }` |
| `author` | Yes | Author or maintainer credit |
| `licence` | Yes | SPDX/clear licence string (e.g., `"MIT"`, `"CC-BY-4.0"`) |
| `subject` | Yes | `{ slug, name, grade, curriculum, description }` |
| `chapters` | Yes | Ordered syllabus units with optional `examWeightage`, `estimatedMinutes`, `learningObjectives` |
| `concepts` | Yes | Stable `slug`, `chapter`, `topic`, `d` (`1..4`), `summary`, `ideas`, `formulas`, `intuition`, `subs`, `kw`, `prereq`, `related`, `workedExamples`, `codeExamples` |
| `questions` | Yes | Stable `code` (`^[A-Z0-9][A-Z0-9-]{1,38}$`), `concept`, `d` (`1..4`), `type`, `prompt`, `options`, `answer`, `tol`, `unit`, `keywords`, `explanation`, `hints` (up to 3), `mis`, `dm` (distractor map), `wp` (wrong paths), `rubric`, `marks`, `negativeMarks`, `provenance`, `diag` |
| `misconceptions` | Recommended | Stable `code`, `concept`, `name`, `description`, `triggers` (regex patterns), `severity` (`1..3`), `correct` (remediation), `steps`, `related` |
| `exam` | Yes | `{ title, durationMinutes, questionCount, distribution: { "1": ..., "2": ..., "3": ..., "4": ... }, negativeMarking, partialMarking }` |
| `notes` | Optional | `{ concept, title, markdown }` |
| `links` | Optional | `{ concept, title, url }` (`https://` only) |
| `flashcards` | Optional | `{ concept, cardType, front, back, hint }` (`basic`, `definition`, `formula`, `diagram`, `conceptual`, `viva`) |
| `migrations` | Optional | Explicit rename map `{ renamedConcepts, renamedQuestions }` for non-destructive pack updates |

### Supported Question Types (`question.type`)
`mcq`, `multiple_select`, `numerical`, `short_answer`, `fill_blank`, `matching`, `ordering`, `true_false`, `code_tracing`, `algorithm_analysis`, `conceptual`, `assertion_reasoning`, `application`.

---

## 4. Lifecycle & Safety Guarantees (`src/packs/archive.js`, `src/packs/install.js`)

- **Archive Defenses:** Limits archives to 500 entries, 10 MB per uncompressed entry, 25 MB total uncompressed size, and compression ratio `<= 100:1`; rejects symlinks (`0o120000`), null bytes, leading slashes, Windows drive paths, and `..` traversal before writing anything to staging.
- **Atomic Staged Install:** Packs stage inside `<dataDir>/packs/staging/` and run full Ajv + cross-check validation prior to entering transactional SQL inserts.
- **Updates, Migrations & Progress Retention:** Updating a pack preserves historical `mastery_records`, `question_attempts`, and `review_schedules` using stable `slug`/`code` identifiers plus explicit `migrations.renamedConcepts` / `renamedQuestions`. Deprecated concept records are archived in `pack_retained_progress` instead of deleting evidence or silently reassigning it.
- **Rollback & Uninstall:** Previous installed pack snapshots remain retrievable in `installed_packs` for rollback; uninstalling offers an option (`retainProgress`) to keep historical learning evidence isolated until reinstalled.
- **Resumable Downloads (`src/packs/install.js`):** Catalogue fetches stream into `packs/downloads/<file>.part`, support HTTP `Range` resumption (`206 Partial Content`), verify `sha256`, and preserve partial chunks on cancellation or network drops.

---

## 5. Curriculum Composition Overlays (`src/packs/overlays.js`)

Packs can adapt base core subjects to institutional profiles cleanly without duplicating questions or concepts:
- Built-in templates (`PRESET_OVERLAYS`): `generic-btech-ds`, `custom-university-template`.
- Capabilities: override unit titles/descriptions/`examWeightage`/`estimatedMinutes`, tag `optionalConcepts` vs `requiredConcepts`, adjust `exam` blueprints (`durationMinutes`, `questionCount`, `negativeMarking`, `partialMarking`), and append institutional links/notes while keeping base pack attribution intact.

---

## 6. Ed25519 Pack Signatures (`src/packs/signing.js`)

Optional cryptographic signatures allow institutions and trusted authors to sign archives cleanly using Node native Ed25519 keys:
- **Canonical Digest Payload:** `{ id, version, sha256, reviewStatus, author }` signed cleanly (inside `.mentiqpack` `signature.json` over `checksums.json`, or `signature` metadata inside catalogued entries).
- **Trust Levels:**
  - `verified_trusted`: Valid Ed25519 signature matching a pinned key in `<dataDir>/catalogue/trusted-keys.json` or built-in keys.
  - `signed_author`: Valid Ed25519 signature matching the embedded author key (`keyId` shown in Library).
  - `unsigned`: Unverified unsigned pack / local personal draft.
  - `invalid`: Corrupted or forged signature — **strictly rejected** before installation or unpack (`validate-pack.mjs`, `archive.js`, `install.js`).
- **Signing, Transparency, Multi-Sig, P2P Fingerprints & Static Hub Workflows:** Generate a sealed author keypair in Pack Studio (`/studio` -> Validate & Export) to download `&signed=1` `.mentiqpack` bundles, or sign via CLI (`node scripts/sign-pack.mjs <pack.json>`). Multi-maintainer threshold attestations (`src/packs/multisig.js`) verify `k-of-n` trusted release signers, and `src/packs/exchange.js` computes 6-character SHA-256 pairing fingerprints for peer-to-peer offline `.mentiqpack` transfers. Enable `security.requireSignedPacks` in Settings (`/settings`) to reject unsigned external packs. Bundled releases are anchored in an append-only SHA-256 hash chain (`packs/release-log.json`, verified via `node scripts/verify-release-log.mjs` and `.github/workflows/verify-packs.yml`), and static hubs can be exported and mirror-verified via `node scripts/build-community-hub.mjs` and `node scripts/build-community-hub.mjs --verify`.
