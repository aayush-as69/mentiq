# mentiq — Architecture Findings & Implementation Plan

> **Product:** mentiq — *Your syllabus. Your resources. Your pace.*  
> **Positioning:** A free, private, curriculum-aware local-first academic workspace in JavaScript and JSX.

---

## 1. Repository Reconnaissance Findings

Inspected the complete `mentiq` repository (`main` at commit `c072679`) and executed baseline checks before modifying source files.

### 1.1 Current Technology Stack
- **Runtime & Language:** Node.js (`>=20.9`, verified on `v26.13.0`), ESM (`"type": "module"`), 100% JavaScript & JSX (`src/**/*.js`, `src/**/*.jsx`, `scripts/*.mjs`, `test/*.test.js`). No `.ts` or `.tsx` source files exist; `tsconfig.json` (`allowJs: true, checkJs: false`) exists solely for `@/*` path resolution and `npm run typecheck`.
- **Frontend:** Next.js `16.4.6` (App Router, Turbopack), React `19.2.6`, Tailwind CSS `4.1.17` (`@tailwindcss/postcss`).
- **Backend / API:** Next.js Route Handlers (`src/app/api/*`) wrapped by `src/lib/http.js` (`route()` with `isTrustedRequest`, `getLocalUser`, Zod input parsing, and consistent error mapping) + `src/proxy.js` host/origin guard.
- **Database:** Embedded file-backed PostgreSQL via `@electric-sql/pglite` `0.6.3` + `drizzle-orm` `0.45.2` + SQL migrations in `drizzle/` (`0000_init.sql`, `0001_packs_and_library.sql`, `0002_study_details.sql`). Single-process PID lock (`mentiq.lock`) and graceful `SIGINT`/`SIGTERM` shutdown.
- **Validation:** `zod` (`^4.6.7`) for pack schema (`src/packs/schema.js`) and API payloads.
- **Testing & Quality:** `node --test` (`test/*.test.js`), `scripts/smoke.mjs`, `eslint .` (`eslint-config-next/core-web-vitals`), `tsc --noEmit`.

### 1.2 Baseline Verification Results (Pre-Upgrade)
- `npm run lint`: Passed (`0` errors, `6` React-hooks warnings in `HeroVisual.jsx`, `DiagnosticFlow.jsx`, `ExamRunner.jsx`, `PracticeSession.jsx`).
- `npm run typecheck`: Passed (`exit 0`).
- `npm test`: Passed (`17/17` tests across `grading.test.js`, `learning-engine.test.js`, `markdown.test.js`, `packs.test.js`).
- `npm run packs -- --check`: Exited `0`, **but silently skipped validation on Windows** because `scripts/packs.mjs:41` compares `import.meta.url === \`file://${process.argv[1]}\``, which never matches Windows backslashes (`file:///C:/...` vs `file://C:\...`).
- `npm run build`: **Failed** (`exit 1`) because `src/app/layout.js` imports `Bricolage_Grotesque` and `Hanken_Grotesk` from `next/font/google`, which attempts network requests to `fonts.googleapis.com` during `next build` (violating offline build & startup reliability).

### 1.3 Discovered Architectural Gaps, Subject-Isolation Bugs & Technical Debt
1. **Subject Isolation Gaps:**
   - `learner_models` is unique per `userId` (`learner_models_user_id_unique`), not `(userId, subjectId)`. Switching subjects overwrites the aggregate learner model instead of maintaining isolated per-subject state.
   - `study_plans` is unique per `(userId, planDate)` without `subjectId`.
   - `tutor_messages` has no `subjectId`, causing conversation history and `previousConceptSlugs` to bleed across subjects.
   - `learning_sessions` has no `subjectId`.
   - `getProgressAnalytics()` (`src/services/analytics.js`) and `getGamification()` (`src/services/gamification.js`) query `masterySnapshots`, `questionAttempts`, and `examAttempts` across *all* subjects combined rather than scoping to the active subject.
   - `listExamAttempts()` returns exam attempts across all subjects rather than the active subject.
2. **Storage & Data Layout:**
   - Everything writes flatly to `./data` (`dataDir`) with uploaded files in `./data/files`. Missing structured `database/`, `packs/{installed,downloads,staging}`, `library/{documents,images,attachments}`, `catalogue/`, `exports/`, `backups/`, `logs/`, and `settings.json`.
   - No local backup/restore, DB integrity check, crash-safe log rotation, or storage usage breakdown.
3. **Study Pack Engine Gaps:**
   - Supports only single JSON `format: 1` packs via Zod; lacks versioned JSON Schemas with Ajv, `.mentiqpack` ZIP archives with safe entry validation (zip-bomb, symlink, path traversal), cycle detection in `crossCheck()`, provenance/review-status (`official` / `reviewed` / `community` / `personal`), flashcards, exam blueprints, pack update with progress preservation, rollback, or uninstall-with-progress-retention.
   - `packs/class10-physics.json` has `0` pack notes (unlike `packs/data-structures-btech.json` which has `20`).
   - `packs/data-structures-btech.json` covers 19 concepts; needs explicit ADT/String/complexity sheet completeness, C & Python examples, viva questions, and flashcards.
4. **Learning Workspace & UI/UX Gaps:**
   - Generic indigo/slate top-bar SaaS layout (`AppShell.jsx`, `Sections.jsx`) instead of a calm editorial desktop academic shell (`Paper #F5F3ED`, `Forest #203D36`, `Sage #648B72`, `Ochre #C2A064`, `Graphite #232725` + Dark mode).
   - Missing modules: Today Command Centre, Dedicated Subject Workspaces, Interactive Concept Atlas (visual graph), Mistake Notebook, Revision Studio (flashcards + FSRS + recall ratings), Knowledge Workspace upgrades (backlinks, autosave, checklists, equations, collections, version history, trash, PDF.js reader with highlights/annotations/OCR detection, content-hash dedup), Global `Ctrl+K` Search (with FTS), Focus Mode, Engineering Visualizers (DSA), 3-Level Tutor (Offline + Local AI + Optional Cloud AI), Pack Studio, and Settings/Privacy.
5. **Security & Hardening Gaps:**
   - CSP uses basic headers; Markdown lacks KaTeX math, checklists, tables, and note-link support; no global offline-mode kill-switch enforcing zero outbound requests (`catalogue`, `cloud AI`, remote note images).
   - No automated browser E2E suite (Playwright) or security regression test suite.

---

## 2. Implementation Inventory

| Module / File | Classification | Rationale & Action |
|---|---|---|
| `src/engine/mastery.js`, `difficulty.js`, `explain.js`, `reasoning.js`, `selector.js`, `spaced.js`, `learnerModel.js`, `plan.js`, `tutor.js`, `classInsights.js` | **Preserve & Extend** | Pure, deterministic, tested core engine. Preserve Elo mastery, SM-2 review, reasoning analysis, and adaptive selection; extend with FSRS flashcard scheduling, concept graph readiness, mistake classification, rubric support, and grounded document retrieval. |
| `src/engine/grading.js` | **Extend** | Preserve deterministic numeric, choice, and negation-aware keyword grading; extend cleanly for `multiple_select`, `true_false`, `fill_blank`, `matching`, `ordering`, `code_tracing`, `algorithm_analysis`, and explicit rubric self-assessment. |
| `src/db/index.js`, `src/db/schema.js`, `drizzle/*` | **Extend** | Keep PGlite + Drizzle ORM (verified native Postgres `to_tsvector`/`GIN` FTS support; avoids rewriting 17 working services or requiring native C++ SQLite builds). Add structured data subdirectories (`packs/`, `library/`, `catalogue/`, `backups/`, `logs/`, `exports/`), legacy DB migration compatibility, `0003_*` + subsequent migrations for subject isolation, FTS indexes, mistakes, flashcards, planner, annotations, settings, and studio packs. |
| `src/packs/schema.js`, `src/packs/install.js`, `src/packs/audience.js` | **Extend / Refactor** | Add formal versioned JSON Schemas validated with `ajv` + `ajv-formats`, cyclic prerequisite detection, human-readable validation reports, `.mentiqpack` ZIP packaging/safe extraction, atomic staging, SHA-256 checksums, updates with ID migration & progress retention, and rollback. |
| `src/lib/origin.js`, `src/lib/http.js`, `src/proxy.js`, `src/lib/localUser.js` | **Preserve & Harden** | Preserve loopback host/origin CSRF checks and route wrapper; add strict offline-mode enforcement, path validation, structured local error logging, and secret redaction. |
| `src/lib/markdown.js`, `src/components/library/Markdown.jsx` | **Extend** | Add tables, checklists (`- [ ]`), `[[internal note links]]`, and offline KaTeX math (`$...$`, `$$...$$`) while remaining 100% XSS-safe (no raw HTML injection). |
| `src/lib/ai/provider.js`, `src/lib/ai/guardrails.js`, `src/services/tutor.js` | **Refactor & Extend** | Upgrade to 3-level provider-independent tutor: Level 1 (offline retrieval across packs + authorized personal notes/docs with citations), Level 2 (Ollama / llama.cpp local endpoints), Level 3 (optional BYOK Gemini / OpenAI / Anthropic, disabled by default and blocked in Offline Mode), with prompt-injection boundaries and explicit provenance tags. |
| `src/services/learner.js`, `analytics.js`, `gamification.js`, `plan.js`, `exam.js`, `notes.js`, `packs.js`, `students.js` | **Refactor & Extend** | Enforce strict per-subject isolation across `learnerModels`, `studyPlans`, `tutorMessages`, `learningSessions`, `examAttempts`, and `analytics`. Extend `notes.js` for collections, version history, soft-delete trash, SHA-256 deduplication, PDF/TXT/MD text extraction, FTS, and annotations. Extend `exam.js` for custom blueprints, sections, negative/partial marking, and post-exam time/unit breakdown. |
| `src/app/layout.js`, `src/app/globals.css`, `src/components/layout/*`, `src/components/ui/*` | **Replace** | Replace generic indigo/slate top-bar UI and build-breaking `next/font/google` with an editorial desktop sidebar workspace (`Paper #F5F3ED`, `Forest #203D36`, `Sage #648B72`, `Ochre #C2A064`, `Graphite #232725`, Dark theme), offline bundled `@fontsource` typography, collapsible sidebar, `Ctrl+K` command palette, and focus timer. |
| `src/app/(student)/*`, `src/app/(shelf)/*`, `src/components/student/*`, `src/components/library/*` | **Refactor & Extend** | Upgrade pages into the 14 integrated modules: Today (`/dashboard`), Subjects (`/subjects/[slug]`), Library (`/library`), Knowledge (`/notes` + PDF.js reader), Concept Atlas (`/concepts` interactive graph + list view), Practice (`/practice` + DSA Visualizers), Mistakes (`/mistakes`), Revision (`/reviews`), Exams (`/exam`), Planner (`/plan` + `.ics` export), Tutor (`/tutor`), Insights (`/progress`, `/learner-model`), Studio (`/studio`), Settings (`/settings` privacy/backups/offline). |
| `src/app/teacher/*`, `src/app/admin/*` | **Preserve / Integrate** | Preserve `/teacher` sample classroom view cleanly for backward compatibility without cluttering primary student sidebar; integrate `/admin` content workflows cleanly with `/studio` while preserving routes. |
| `scripts/packs.mjs` | **Fix & Extend** | Fix Windows `import.meta.url` entrypoint check (`pathToFileURL`), support validating both `.json` and `.mentiqpack` packs and Ajv schema validation in CI. |
| `src/app/page.js`, `src/components/marketing/*` | **Refactor** | Replace heavy marketing pitch with calm, offline-safe editorial Academic OS entry that directs students into Today / Onboarding without generic SaaS hype. |

---

## 3. Migration Strategy

1. **Backward-Compatible Data Directory & DB Upgrade:**
   - If `dataDir/PG_VERSION` already exists at root, mount PGlite there cleanly while creating structured subdirectories (`packs/`, `library/`, `catalogue/`, `exports/`, `backups/`, `logs/`) and `settings.json`. On fresh installations, mount PGlite inside `dataDir/database/` to keep database internals isolated from user documents and packs.
   - Add forward-only SQL migrations (`0003_academic_os_foundation.sql`, etc.) via Drizzle so existing databases migrate automatically on startup without data loss.
   - All existing `class10-physics` and `data-structures-btech` concept slugs, question codes, and misconception codes remain stable so historical `mastery_records`, `question_attempts`, and `review_schedules` are preserved.
2. **Incremental Subject-Isolation Rollout:**
   - Migrate `learner_models` to allow `(user_id, subject_id)` uniqueness (retaining `subject_id` scoping per active subject).
   - Add `subject_id` to `study_plans`, `tutor_messages`, and `learning_sessions`; backfill existing rows cleanly from the user's current `student_profiles.subject_id` or linked concepts.

---

## 4. Phased Implementation Plan & Acceptance Criteria

### Phase 1 (Release 1) — Local-First Foundation & Universal Study Pack Engine
- **Scope:** Offline bundled fonts & working offline `next build`; structured data directory (`packs/`, `library/`, `catalogue/`, `exports/`, `backups/`, `logs/`, `settings.json`); Windows-safe `scripts/packs.mjs`; SQL migrations for subject isolation, settings, logs, mistakes, flashcards, planner, annotations, note history/trash, and FTS `GIN` indexes; JSON Schema + Ajv (`pack.v1` and `pack.v2` / `.mentiqpack` ZIP) with cycle detection and human-readable validation reports; atomic staged ZIP extraction with zip-bomb/symlink/path-traversal rejection; pack updates with progress preservation, rollback, and uninstall-retain-progress; enriched `class10-physics` (with study notes, flashcards, verified corrections) and `data-structures-btech` (ADTs, strings, C/Python examples, complexity tables, viva, flashcards).
- **Acceptance Criteria:**
  - `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run packs -- --check` all pass offline.
  - Subject isolation tests verify switching subjects never overwrites `learner_models`, `study_plans`, `tutor_messages`, or mixes `analytics` / `examAttempts`.
  - Pack engine rejects cyclic prerequisites, path traversal, symlinks, oversized files, invalid checksums, and malformed JSON Schemas with clear errors.

### Phase 2 (Release 2) — Premium Editorial UI Shell, Onboarding, Today, Subjects, Library, Knowledge & Search
- **Scope:** Editorial Paper/Forest/Sage/Ochre/Graphite + Dark theme tokens; desktop collapsible sidebar shell with all 14 modules + storage indicator + theme switcher; `Ctrl+K` / `Cmd+K` Command Palette + PostgreSQL FTS global search across subjects, concepts, pack notes, personal notes, questions, worked solutions, formulas, document text, and mistakes; rich academic onboarding (school/university/exam/independent, university/board/programme/branch/year/semester, daily minutes, exam dates, skip/empty start, import file); Today command centre ("What should I study today, and why?" with real evidence explanations); Subject Workspaces (`/subjects/[slug]`) keeping mastery, coverage, and retention distinct; Topic Pages with split-screen study layout; Knowledge Workspace with autosave, checklists, tables, KaTeX math, `[[links]]`, backlinks, collections, version history, trash/recovery, SHA-256 deduplication, and TXT/MD/PDF text extraction.
- **Acceptance Criteria:**
  - Zero runtime/build network calls in Offline Mode.
  - All 14 sidebar routes render cleanly on desktop and mobile with WCAG 2.2 AA contrast and keyboard navigation.
  - `Ctrl+K` finds notes, pack notes, concepts, questions, and extracted PDF text offline.

### Phase 3 (Release 3) — Learning Intelligence (Concept Atlas, Adaptive Engine, Mistakes, Revision Studio)
- **Scope:** Interactive Concept Atlas SVG/Canvas graph (pan, zoom, unit/status filters, prerequisite & dependent highlighting, focus mode, recommended learning path, accessible list toggle, connected to learner model); extended question types (`multiple_select`, `true_false`, `fill_blank`, `matching`, `ordering`, `code_tracing`, `algorithm_analysis`, rubric self-assessment) & exposure tracking; custom/quick/weak-area/mistake-recovery practice modes; dedicated Mistake Notebook (`/mistakes`) with evidence-backed cause classification, notes, bookmarks, reattempt, and resolution on verified reassessment; Revision Studio (`/reviews`) with FSRS-inspired card scheduling, manual & note-generated flashcards, daily new/review limits, 4-button recall ratings, workload forecast, and Anki TSV/CSV export.
- **Acceptance Criteria:**
  - Concept Atlas highlights dependency chains and feeds real practice navigation.
  - Mistake Notebook captures errors automatically and only marks resolved after successful reassessment.
  - Revision Studio enforces limits and updates FSRS intervals accurately.

### Phase 4 (Release 4) — Examination Centre, Post-Exam Analysis, Planner, Focus Mode & Formula Vault
- **Scope:** Blueprint-validated Exam Engine supporting full mock, unit tests, sectional tests, custom generator, negative/partial marking, internal choices, autosave/recovery, printable question paper & answer sheet; detailed Post-Exam Analysis (marks, unit/concept/difficulty breakdown, time patterns, misconceptions, recovery plan, honest readiness estimate); Academic Planner (`/plan`) with exam dates, deadlines, timetable, capacity/overload warnings, missed-task rescheduling, and `.ics` export; distraction-free Focus Timer widget & session log; per-subject Formula Vault.
- **Acceptance Criteria:**
  - Insufficient question coverage fails explicitly rather than generating invalid exams.
  - Exam recovery survives refresh/restart without losing answers or violating timer deadlines.
  - Planner flags unrealistic workloads when required hours exceed available capacity.

### Phase 5 (Release 5) — PDF Reader, 3-Level Grounded Tutor & Engineering Visualizers
- **Scope:** Interactive PDF.js reader (`/notes/[id]` & topic split-screen) with page navigation, zoom, search, persistent reading position, bookmarks, text highlights, page annotations, linked notes, and honest OCR-required banner for scanned PDFs; 3-level Tutor (Offline grounded retrieval with citations across packs + authorized personal notes/docs; Local AI via Ollama/llama.cpp; Optional Cloud AI Gemini/OpenAI/Anthropic disabled by default with explicit privacy boundary & prompt-injection isolation + draft flashcard/guide generator); interactive DSA step-by-step Visualizers (Array, Linked List, Stack, Queue/Circular Queue, BST, Traversals, Heap, BFS/DFS, Sorting, Searching, Hash Table) with play/pause/step/reset/speed controls.
- **Acceptance Criteria:**
  - Tutor works completely offline and cites local notes/concepts without inventing references; Cloud AI stays disabled unless explicitly enabled and Offline Mode is off.
  - Scanned PDFs with no extractable text report that OCR is required.

### Phase 6 (Release 6) — Pack Studio & Community Distribution Tooling
- **Scope:** Visual Pack Studio (`/studio`) wizard & editors (metadata, curriculum units, concept prerequisite graph editor, Markdown+KaTeX notes, formula editor, question bank, misconceptions, flashcards, exam blueprints, live Ajv + graph validation report, student preview, fork/personal copy without overwriting official packs, version history, `.json` and `.mentiqpack` export); curriculum profile overlay architecture; documented community submission & CI validation scripts (`docs/CONTENT_GUIDELINES.md`, `scripts/packs.mjs`).
- **Acceptance Criteria:**
  - An author can create, validate, preview, install locally, and export a complete `.mentiqpack` pack from the UI without hand-editing JSON.

### Phase 7 (Release 7) — Security, Privacy, Backups, Performance, E2E QA & Documentation
- **Scope:** Privacy & Settings console (`/settings`) with Offline Mode switch, storage breakdown, OS data-dir visibility, and secret-free workspace backup/restore archive (`.zip` / verified manifest + restore preview + portable data export + DB integrity checks); security test suite (path traversal, zip bomb, symlink, CSRF, XSS, malformed packs, prompt-injection isolation, secret exclusion in backups); Playwright E2E suite covering all 20 end-to-end student journeys; complete documentation suite (`README.md` + 12 docs in `docs/`).
- **Acceptance Criteria:**
  - Backup + reset + restore round-trip recovers notes, documents, mastery, mistakes, flashcards, planner, and packs intact without leaking API keys.
  - All unit, integration, security, Playwright E2E, lint, typecheck, pack-check, and production build checks pass with real verified outputs.
