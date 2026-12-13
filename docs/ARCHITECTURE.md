# mentiq — System Architecture

> Local-first academic workspace running on Node.js, Next.js 16 (App Router), React 19, Drizzle ORM, and embedded WebAssembly PostgreSQL (`@electric-sql/pglite`).

---

## 1. Architectural Principles

1. **Pure JavaScript & JSX:** The entire application (`src/`, `scripts/`, `test/`) uses ESM JavaScript and JSX with zero `.ts`/`.tsx` source files. `tsconfig.json` keeps `allowJs: true, checkJs: false` solely for `@/*` path resolution.
2. **Process & Storage Isolation:** Application code stays clean in `src/`, while all mutable student data lives in `MENTIQ_DATA_DIR` (`./data` by default, or OS AppData when `MENTIQ_USE_APPDATA=1`) guarded by a single-process PID lock (`mentiq.lock`).
3. **Subject Isolation by Construction:** Switching subjects scopes `learner_models`, `study_plans`, `tutor_messages`, `learning_sessions`, `exam_attempts`, mastery views, and practice selection strictly to the active subject without deleting sibling subjects.
4. **Deterministic Core Engine:** Question grading, Elo mastery, misconception matching, adaptive selection, FSRS recall memory scheduling, and blueprint exam assembly execute offline without LLMs.

---

## 2. Layered Component Diagram

```mermaid
flowchart LR
  subgraph Client["Browser Client (127.0.0.1)"]
    Shell["AppSidebarShell + Ctrl+K CommandPalette"]
    Pages["15 Student & Authoring Modules\n(Today, Subjects, Library, Notes, Concept Atlas, Practice,\nMistakes, Revision, Exams, Planner, Focus, Tutor, Toolkit, Studio, Settings)"]
    PDF["PDF.js Canvas Viewer (public/pdf.worker.min.mjs)"]
    SVG["Interactive Concept Atlas DAG & DSA Visualizers"]
  end

  subgraph Server["Local Next.js 16 Server"]
    Proxy["src/proxy.js + src/lib/origin.js\n(Host & Origin CSRF Filter,\nstatic info page for other hosts)"]
    Routes["src/app/api/* (wrapped by src/lib/http.js)"]
    Services["src/services/* (25 Orchestration Modules)"]
    Engine["src/engine/* (22 Pure Deterministic Modules)"]
    Packs["src/packs/* (Ajv v1/v2, Overlays, Safe Staging Archive,\nSigning, Release Log, Hub)"]
    AI["src/lib/ai/* (3-Level Tutor & Guardrails)"]
  end

  subgraph Persistence["Local Persistence Layer"]
    DB["PGlite (@electric-sql/pglite) + Drizzle ORM\n36 Tables · 4 Migrations · PostgreSQL GIN FTS"]
    FS["Managed Folders: database/ packs/ library/\ncatalogue/ exports/ backups/ logs/ settings.json"]
  end

  Client --> Proxy --> Routes --> Services
  Services --> Engine
  Services --> Packs
  Services --> AI
  Services --> DB
  Packs --> FS
  DB --> FS
```

---

## 3. Data Directory Structure

`src/lib/storage.js` (`ensureDataStructure()`, `getStoragePaths()`) initializes and manages the workspace tree:

```text
<dataDir>/
├── database/              # PGlite WASM Postgres files (or <root> if legacy PG_VERSION exists)
├── packs/
│   ├── installed/         # Installed study pack snapshots & .mentiqpack metadata
│   ├── downloads/         # Downloaded archive cache
│   └── staging/           # Ephemeral staging area verified before DB commit
├── library/
│   ├── documents/         # Imported PDFs, DOCX/PPTX/CSV, TXT/MD documents (content-addressed / sanitized names)
│   ├── images/            # Imported diagrams and study images
│   └── attachments/       # General note attachments
├── catalogue/             # Cached remote catalogue index for offline browsing
├── exports/               # Exported packs and portable student bundles
├── backups/               # Retention-managed secret-free workspace .zip snapshots
├── logs/                  # Structured JSON local error & diagnostic logs (mentiq.log)
├── ocr/                   # Extra Tesseract .traineddata.gz language files you upload
├── settings.json          # Theme, font scale, offline mode, AI mode, revision limits, storage config
├── .secrets.json          # Cloud API credentials only (excluded from backups/exports)
└── mentiq.lock            # Single-process PID lock preventing concurrent DB corruption
```

---

## 4. Database Schema Overview (`src/db/schema.js`)

Managed via Drizzle migrations (`drizzle/0000_init.sql` through `drizzle/0003_academic_os.sql`) with startup crash recovery (`runStartupIntegrityChecks()` in `src/db/index.js`):

| Domain | Tables |
|---|---|
| **Identity & Sample Class** | `users` (`isSample = false` enforces single local learner), `classrooms`, `enrolments`, `teacher_insights` |
| **Curriculum & Packs** | `subjects`, `chapters`, `concepts`, `concept_dependencies` (`prerequisite` / `related`), `questions`, `misconceptions`, `resources`, `installed_packs`, `pack_retained_progress`, `studio_packs` |
| **Knowledge & Reader** | `library_items` (notes, files, links, collections, trash flag, SHA-256 hash, `extracted_text`), `note_versions`, `document_annotations` |
| **Learner Intelligence** | `student_profiles`, `learner_models` (unique `(user_id, subject_id)`), `mastery_records`, `mastery_snapshots`, `learning_sessions`, `question_attempts`, `reasoning_attempts`, `student_misconceptions`, `mistake_entries` |
| **Revision & Exams** | `review_schedules` (SM-2 concept review), `flashcards`, `flashcard_reviews` (FSRS-4.5), `exams`, `exam_attempts` |
| **Planning & Tutor** | `study_plans`, `academic_events`, `focus_sessions`, `user_badges`, `tutor_messages` |

### Startup Integrity & Crash Recovery
On startup (`ensureReady()`):
1. Applies pending SQL migrations in `drizzle/`.
2. Verifies database health (`select 1`).
3. Recovers any `exam_attempts` left in transient `'grading'` back to `'in_progress'`.
4. Pauses any `focus_sessions` left `'active'` so timers do not inflate elapsed time across crashes.

---

## 5. Module Map (`src/`)

- **`src/engine/` (Pure, stateless):**
  - Learning: `mastery.js`, `difficulty.js`, `grading.js`, `reasoning.js`, `selector.js`, `spaced.js`, `fsrs.js`, `learnerModel.js`, `explain.js`, `plan.js`, `tutor.js`, `classInsights.js`
  - Toolkit simulators: `booleanKmap.js`, `sequentialLogic.js`, `osSimulators.js`, `networkCalc.js`, `numericalMethods.js`, `signalProcessing.js`, `controlSystems.js`, `chemistryBalancer.js`, `bioChemLab.js`, `mlLab.js`
- **`src/packs/` (Pack ecosystem):** `schema.js`, `validator.js` (Ajv + cycle detection), `archive.js` (`.mentiqpack` zip extraction/packaging), `install.js` (atomic staged install/update/rollback/uninstall, online catalogue), `overlays.js`, `audience.js`, `signing.js` (Ed25519), `multisig.js` (k-of-n attestations), `transparency.js` (release log hash chain), `exchange.js` (pairing fingerprints), `hub.js` (static community hub)
- **`src/services/` (DB + FS orchestration):** `students.js`, `syllabus.js`, `learning.js`, `learner.js`, `diagnostic.js`, `mistakes.js`, `revision.js`, `exam.js`, `examTiming.js`, `notes.js`, `search.js`, `planner.js`, `plan.js`, `focus.js`, `analytics.js`, `gamification.js`, `tutor.js`, `reasoningAi.js`, `studio.js`, `packs.js`, `backup.js`, `notifications.js`, `sqlSandbox.js`, `teacher.js`, `admin.js`
- **`src/app/api/`:** 44 Next.js Route Handlers enforcing same-origin checks (`isTrustedRequest`), strict Zod validation, and structured HTTP status mapping via `src/lib/http.js`.
- **`src/components/`:** Modular editorial UI components (`layout/`, `library/`, `student/`, `studio/`, `toolkit/`, `settings/`, `teacher/`, `admin/`, `ui/`).
- **`src/proxy.js` + `src/lib/landing.js`:** Every request passes the host/origin guard first. Page requests on a host that is not this computer (for example a public deployment) receive a static, script-free page explaining how to download and run mentiq; the API and all writes return `403` there.
