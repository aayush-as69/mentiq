# mentiq

**Your syllabus. Your resources. Your pace.**

> A free, private, curriculum-aware academic operating system that runs on your own computer.

mentiq replaces fragmented study setups—disjointed note apps, static flashcard decks, random question PDFs, and cloud-locked dashboards—with a single local-first academic workspace built in JavaScript and JSX. Students can organize personal notes and PDFs alongside validated curriculum study packs, trace prerequisite graphs, practice adaptively, capture and resolve mistakes, schedule FSRS spaced revision, sit timed mock exams with autosave recovery, plan semesters, and optionally attach local or BYOK AI tutors—with zero mandatory accounts, zero cloud sync, and zero telemetry.

[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react)](https://react.dev/)
[![PGlite](https://img.shields.io/badge/Postgres-PGlite%20%2B%20Drizzle-336791?logo=postgresql)](https://pglite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38BDF8?logo=tailwindcss)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

---

## Screenshots

| Today Command Centre | Interactive Concept Atlas |
|---|---|
| ![Today Command Centre](docs/screenshots/today.png) | ![Interactive Concept Atlas](docs/screenshots/concept-atlas.png) |

| Adaptive Practice & Formula Workspace | Engineering DSA Visualizers |
|---|---|
| ![Adaptive Practice](docs/screenshots/practice.png) | ![Engineering Toolkit](docs/screenshots/toolkit.png) |

| Pack Studio Authoring Environment | Privacy, Offline & Backups |
|---|---|
| ![Pack Studio](docs/screenshots/studio.png) | ![Settings and Privacy](docs/screenshots/settings.png) |

| Multi-Facet Pack Library | SQL Query Practice Sandbox |
|---|---|
| ![Study Pack Library](docs/screenshots/library.png) | ![SQL Query Sandbox](docs/screenshots/sql-sandbox.png) |

| Boolean Algebra, K-Map & Circuits | OS CPU & Paging Timelines |
|---|---|
| ![Boolean Algebra, K-Map & Circuits](docs/screenshots/boolean-kmap.png) | ![OS Timelines & Page Replacement](docs/screenshots/os-timelines.png) |

| IPv4 CIDR & Bellman-Ford Lab | Numerical Methods Root Plotter |
|---|---|
| ![IPv4 CIDR & Routing Lab](docs/screenshots/subnet-lab.png) | ![Numerical Methods Plotter](docs/screenshots/numerical-plotter.png) |

| Signals, DFT & Bode Lab | Control, PID & Chemistry STEM Lab |
|---|---|
| ![Signals, DFT & Bode Lab](docs/screenshots/signals-bode.png) | ![Control, PID & Chemistry STEM Lab](docs/screenshots/stem-lab.png) |

| Machine Learning Gradient Descent Lab | |
|---|---|
| ![Machine Learning Lab](docs/screenshots/ml-lab.png) | |

---

## Product Philosophy

- **100% Local-First & Private:** All student profiles, syllabus data, mastery history, mistakes, flashcards, personal notes, annotations, and uploaded PDFs live on your own machine inside the workspace data folder (`./data` by default, or OS AppData with `MENTIQ_USE_APPDATA=1`).
- **Offline by Design:** Fonts (`@fontsource/inter`, `@fontsource/source-serif-4`, `@fontsource/jetbrains-mono`), mathematical typesetting (`katex`), PDF rendering (`pdfjs-dist`), database execution (`@electric-sql/pglite`), full-text search (PostgreSQL `GIN` FTS), and the deterministic learning engine all bundle locally and work without internet access.
- **Zero Mandatory Accounts or Keys:** No login screen, no telemetry, no advertising, and no required AI API keys. Cloud features (optional catalogue sync and bring-your-own-key AI) remain off until explicitly enabled, and a global **Offline Mode** kill-switch blocks all outbound requests.
- **Preserve & Ground Learning Intelligence:** Grading, mastery estimation, misconception detection, FSRS recall scheduling, and study planning run deterministically in pure JavaScript (`src/engine/`). Passive reading never inflates mastery; mistakes only clear upon verified reassessment.

---

## Integrated Modules

| Module | Route | Purpose |
|---|---|---|
| **Today** | `/dashboard` | Evidence-explained daily priorities, weak concepts, due reviews, upcoming exams, quick note capture, and study activity |
| **Subjects** | `/subjects/[slug]` | Subject-isolated syllabus overview, unit progress, mastery vs. coverage vs. retention breakdown, and Formula Vault (`#formulas`) |
| **Library** | `/library` | Multi-facet catalogue filters (`level`, `institution`, `branch`, `language`, `tier`), HTTP `Range` resumable downloads, hash-chained Release Transparency Log verification (`packs/release-log.json`), Ed25519 signature verification & key pinning, install/update/rollback/export `.mentiqpack` & `.json` |
| **Knowledge** | `/notes` | Local Markdown notes (`[[links]]`, backlinks, checklists, tables, KaTeX math), collections, version history, trash/restore, SHA-256 deduplication, DOCX/PPTX XML extraction, PDF.js canvas reader, and multi-language offline Tesseract OCR (`.traineddata.gz` registry) |
| **Topic Study** | `/topics/[slug]` | Split-screen study mode combining pack notes, personal notes, formulas, code examples, worked examples, flashcards, and practice per concept |
| **Concept Atlas** | `/concepts` | Interactive zoom/pan prerequisite & related-concept graph (`ConceptAtlas.jsx`), dependency focus chains, accessible list view toggle, and evidence-strength inspection |
| **Practice** | `/practice` | Adaptive, topic, weak-area, mistake-recovery, exam-style, challenge, quick, and custom drills across 13 question types (`mcq`, `multiple_select`, `numerical`, `short_answer`, `fill_blank`, `matching`, `ordering`, `true_false`, `code_tracing`, `algorithm_analysis`, etc.) |
| **Mistakes** | `/mistakes` | Automatic capture of wrong/flawed answers with evidence-based classification, personal annotations, bookmarking, FSRS deck forwarding, and reassessment-gated resolution |
| **Revision** | `/reviews` | Unified FSRS-4.5 spaced repetition deck (flashcards, formulas, conceptual cards, note-generated cards), daily limits, 7-day workload forecast, postpone, and Anki TSV export |
| **Exams** | `/exam` | Timed full mock, unit, sectional, and custom blueprint exams with negative/partial marking, autosave crash recovery, printable papers/keys, and detailed post-exam reports |
| **Planner** | `/plan` | Syllabus-aware scheduling for exam dates, deadlines, class timetables, realistic workload/capacity warnings, missed-task rescheduling, and `.ics` calendar export |
| **Focus Mode** | `/focus` | Distraction-free session timer with breaks, session goals, persistent notes, and subject-scoped session history |
| **Tutor** | `/tutor` | 3-level grounded tutor: Level 1 offline retrieval with citations, Level 2 local Ollama/llama.cpp, Level 3 opt-in Cloud BYOK (Gemini, OpenAI, Anthropic, Compatible) with prompt-injection guards |
| **Insights** | `/progress`, `/learner-model` | Subject-isolated mastery timelines, confidence/consistency metrics, active misconceptions, and difficulty calibration |
| **Toolkit** | `/toolkit` | Interactive DSA step visualizers, OS CPU scheduling & page-replacement timelines (`OsTimelineVisualizer`), IPv4 CIDR/Bellman-Ford router lab (`SubnetRoutingLab`), safe recursive-descent Numerical Plotter (`NumericalPlotter`), multi-tone **DFT Spectrum & Bode Plotter** (`SignalsBodeLab`), **Control Step/PID/Routh, Chemical Equation Balancer, Punnett/Hardy-Weinberg Genetics & VSEPR Molecular Lab** (`ControlChemistryLab`, `BioMolecularLab`), **Machine Learning Gradient Descent & Confusion Matrix Lab** (`MlMetricsLab`), isolated PostgreSQL **SQL Query Sandbox**, and Quine-McCluskey **Boolean K-Map, Combinational SVG Circuits & Sequential Timing Diagrams** |
| **Pack Studio** | `/studio` | Visual authoring studio to create or fork packs, edit units/concepts/prereqs/notes/questions/flashcards/blueprints, generate sealed Ed25519 signing identities, run live Ajv+DAG validation, and export signed or unsigned `.mentiqpack` & `.json` |
| **Settings** | `/settings` | Privacy dashboard, AES-256-GCM `.secrets.json` seal readout, `requireSignedPacks` Strict Signature Policy toggle, Offline Mode kill-switch, storage breakdown, integrity checker, secret-free `.zip` backup/restore, portable data export, and theme/accessibility controls |

*Legacy compatibility views preserved at `/teacher` (synthetic 42-student classroom demo `10A-PHY` for Class 10 Physics) and `/admin`.*

---

## Architecture

```mermaid
flowchart TB
  UI["Editorial React 19 UI (src/app, src/components)\nCmd+K Palette · Paper/Forest Light & Dark Themes · Accessible Landmarks"]
  API["Next.js App Router & Route Handlers (src/app/api/*)\nLoopback Proxy Guard · Origin/Host CSRF · Zod Body Validation"]
  SVC["Modular Services Layer (src/services/*)\nSubject-Isolated Learner, Practice, Mistakes, Revision, Exam, Notes, Planner, Tutor, Backup"]
  ENG["Deterministic Learning Engine (src/engine/*)\nElo Mastery · Grading · Reasoning · Adaptive Selector · FSRS-4.5 · SM-2"]
  PACK["Universal Study Pack Engine (src/packs/*)\nAjv v1/v2 Schemas · Cycle Detector · Safe Staging (.mentiqpack ZIP) · Curriculum Overlays"]
  AI["Optional Grounded AI Layer (src/lib/ai/*)\nLevel 1 Offline Citations · Level 2 Ollama/llama.cpp · Level 3 BYOK Cloud"]
  DB["Embedded PostgreSQL (@electric-sql/pglite) + Drizzle ORM\n36 Normalized Tables · PostgreSQL GIN Full-Text Search · Startup Recovery"]
  FS["Local Filesystem (data/ or OS AppData)\ndatabase/ · packs/ · library/ · backups/ · exports/ · logs/ · settings.json · .secrets.json"]

  UI --> API
  UI --> SVC
  API --> SVC
  SVC --> ENG
  SVC --> PACK
  SVC --> AI
  SVC --> DB
  PACK --> FS
  DB --> FS
```

Further technical details are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Technology Stack

- **Language:** 100% JavaScript & JSX (`type: "module"`, zero `.ts` or `.tsx` files)
- **Framework:** Next.js `16.4.6` (App Router, Turbopack), React `19.2.6`, Tailwind CSS `4.1.17`
- **Database:** Embedded WebAssembly PostgreSQL (`@electric-sql/pglite` `0.6.3`) + Drizzle ORM (`0.45.2`)
- **Validation & Packaging:** `ajv` + `ajv-formats` (Draft-07 JSON Schema), `zod`, `yauzl`, `yazl`
- **Academic & OCR Rendering:** `katex` (math notation), `pdfjs-dist` (local canvas PDF viewer & text extraction), `tesseract.js` + `@tesseract.js-data/eng` (bundled offline WASM OCR), `electron` + `electron-builder` (desktop app wrapper & installers)
- **Testing:** Node.js built-in test runner (`node --test`), custom HTTP smoke runner (`scripts/smoke.mjs`), Playwright (`@playwright/test`)

---

## Quick Start (One-Command Local Startup)

**Prerequisites:** [Node.js](https://nodejs.org/) `>= 20.9` and Git. No PostgreSQL install or API keys required.

```bash
git clone https://github.com/aayush-as69/mentiq.git
cd mentiq
npm start
```

`npm start` executes `scripts/start.mjs`, installing dependencies if missing, building if the source changed, and starting the server bound strictly to `http://127.0.0.1:3000`. Open that URL in your browser to complete flexible academic setup (or skip straight into an empty workspace).

### Bundled Official Study Packs

| Pack ID | Subject | Coverage | Size |
|---|---|---|---|
| `class10-physics` | Class 10 Physics (CBSE / NCERT) | 4 chapters, 27 concepts, 86 questions, 20 notes, 10 flashcards | ~130 KB |
| `class12-physics` | Class 12 Physics (CBSE / NCERT) | 5 chapters, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~48 KB |
| `class12-chemistry` | Class 12 Chemistry (CBSE / NCERT) | 5 chapters, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~49 KB |
| `class12-mathematics` | Class 12 Mathematics (CBSE / NCERT) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~45 KB |
| `class12-biology` | Class 12 Biology (CBSE / NCERT) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~50 KB |
| `data-structures-btech` | Data Structures (B.Tech CSE Year 2) | 5 units, 21 concepts, 93 questions, 22 notes, 10 flashcards | ~121 KB |
| `dbms-btech` | Database Management Systems (B.Tech CSE) | 5 units, 16 concepts, 62 questions, 16 notes, 12 flashcards | ~109 KB |
| `operating-systems-btech` | Operating Systems (B.Tech CSE) | 5 units, 16 concepts, 48 questions, 16 notes, 10 flashcards | ~89 KB |
| `discrete-mathematics-btech` | Discrete Mathematics (B.Tech CSE) | 5 units, 16 concepts, 32 questions, 16 notes, 11 flashcards | ~61 KB |
| `computer-networks-btech` | Computer Networks (B.Tech CSE) | 5 units, 15 concepts, 24 questions, 15 notes, 10 flashcards | ~58 KB |
| `compiler-design-btech` | Compiler Design (B.Tech CSE) | 5 units, 14 concepts, 22 questions, 14 notes, 10 flashcards | ~55 KB |
| `computer-architecture-btech` | Computer Organisation & Architecture (B.Tech CSE) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~48 KB |
| `engineering-mathematics-btech` | Engineering Mathematics (B.Tech) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~48 KB |
| `signals-systems-btech` | Signals & Systems (B.Tech ECE / CSE) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~47 KB |
| `control-systems-btech` | Control Systems (B.Tech ECE / EE) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~49 KB |
| `machine-learning-btech` | Machine Learning Foundations (B.Tech CSE / AI) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~48 KB |
| `digital-signal-processing-btech` | Digital Signal Processing (B.Tech ECE / CSE) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~49 KB |
| `distributed-systems-btech` | Cloud & Distributed Systems (B.Tech CSE) | 5 units, 15 concepts, 25 questions, 15 notes, 10 flashcards | ~52 KB |

---

## Development Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start hot-reloading Next.js development server on `127.0.0.1:3000` |
| `npm start` | Auto-build if needed and launch production server on `127.0.0.1:3000` |
| `npm run serve` | Serve prebuilt production bundle (`next start -H 127.0.0.1`) |
| `npm test` | Run all unit, integration, and security suites (`node --test test/*.test.js`) |
| `npm run packs` | Validate packs in `packs/` and regenerate `packs/catalog.json` |
| `npm run packs -- --check` | Strict CI check verifying packs match `packs/catalog.json` checksums |
| `node scripts/validate-pack.mjs packs` | Standalone JSON Schema + DAG cycle + ZIP safety + Ed25519 signature validator for `.json` and `.mentiqpack` files |
| `node scripts/verify-release-log.mjs` | Verify append-only SHA-256 hash chain in `packs/release-log.json` against `packs/catalog.json` |
| `node scripts/build-community-hub.mjs` | Generate & verify (`--verify`) static `index.html`, `catalog.json`, `release-log.json`, and signed `.mentiqpack` files for GitHub Pages/CDN hosting |
| `node scripts/sign-pack.mjs <pack.json>` | Sign a validated study pack into an Ed25519 signed `.mentiqpack` archive |
| `npm run smoke` | Run 41 HTTP end-to-end assertions against a running server (`BASE=http://127.0.0.1:3000`) |
| `npx playwright test` | Run headless Chromium browser end-to-end journeys (`test/e2e/academic-os.spec.js`) |
| `npm run electron` | Launch mentiq inside the Electron desktop shell with `.mentiqpack` file association hooks |
| `npm run desktop:dist` | Build Next.js production bundle and package Electron installers via `electron-builder` |
| `npm run lint` | Run ESLint across the repository |
| `npm run typecheck` | Run TypeScript path-alias verification (`checkJs: false`, 0 `.ts`/`.tsx` files) |
| `npm run db:generate` | Generate Drizzle SQL migrations after `src/db/schema.js` updates |
| `npm run reset` | Interactive confirmation prompt to delete local workspace data |

---

## Privacy, Storage & Backups

- **Loopback Isolation:** Binds to `127.0.0.1` by default. `src/proxy.js` and `src/lib/origin.js` reject untrusted `Host` headers and cross-site write `Origin`/`Referer` headers.
- **Public Deployments:** Opened on any other host, such as a public deployment, Mentiq shows a static page about the app and how to run it, and serves none of the app, its API or its data.
- **Directory Separation:** Data is stored outside source code (`./data` or `$APPDATA/mentiq` / `~/Library/Application Support/mentiq` / `~/.local/share/mentiq` when `MENTIQ_USE_APPDATA=1`), organized into `database/`, `packs/`, `library/`, `catalogue/`, `exports/`, `backups/`, `logs/`, `settings.json`, and `.secrets.json`.
- **Secret Isolation:** Cloud AI keys live exclusively in `.secrets.json` (or process env) and are stripped automatically from settings exports, study packs, and portable workspace backups.
- **Backups & Portability:** Visit **Settings (`/settings`)** to inspect storage usage, toggle strict **Offline Mode**, run DB/disk integrity checks, create retention-managed `.zip` workspace snapshots, preview and restore backups, or download a human-portable ZIP (`notes/*.md`, `documents/*`, `academic-plan.ics`, `learning-history.json`).

Detailed guides:
- [Privacy Model](docs/PRIVACY.md)
- [Security Controls](docs/SECURITY.md)
- [Backup & Recovery](docs/BACKUP_AND_RECOVERY.md)

---

## Study Pack Authoring & AI Configuration

- Author custom study packs visually without editing JSON via **Pack Studio (`/studio`)**, fork existing packs into personal editable copies, attach institutional curriculum overlays (`src/packs/overlays.js`), and export shareable `.mentiqpack` archives.
- Read [docs/STUDY_PACK_SPEC.md](docs/STUDY_PACK_SPEC.md) and [docs/CONTENT_GUIDELINES.md](docs/CONTENT_GUIDELINES.md) for manifest/schema rules and submission validation (`node scripts/validate-pack.mjs <file>`).
- Read [docs/AI_PROVIDERS.md](docs/AI_PROVIDERS.md) to configure Level 2 local models (Ollama, llama.cpp) or opt-in Level 3 cloud providers (Gemini, OpenAI, Anthropic, or OpenAI-compatible endpoints).

---

## Documentation Index

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Study Pack Specification (v1 & v2 `.mentiqpack`)](docs/STUDY_PACK_SPEC.md)
- [Deterministic Learner Model & FSRS](docs/LEARNER_MODEL.md)
- [Content & Community Pack Guidelines](docs/CONTENT_GUIDELINES.md)
- [Security Architecture](docs/SECURITY.md)
- [Privacy & Offline Mode](docs/PRIVACY.md)
- [Backup & Recovery](docs/BACKUP_AND_RECOVERY.md)
- [AI Providers & Grounding Guardrails](docs/AI_PROVIDERS.md)
- [Testing & Performance Verification](docs/TESTING.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
- [Contributing Guide](docs/CONTRIBUTING.md)
- [Roadmap & Known Limitations](docs/ROADMAP.md)

---

## Known Limitations

- **Offline OCR Scope:** Bundled offline Tesseract WASM ships English printed documents (`eng.traineddata.gz`) and supports uploading custom local `.traineddata.gz` language packs into `<dataDir>/ocr/`; stylized handwriting still benefits from manual transcription.
- **Desktop Installer Signing:** `npm run electron` and `electron-builder` packaging configs (`electron-builder.json`) ship cleanly; publisher Authenticode / Apple Gatekeeper certificates are configured during release signing CI.
- **Sandboxed Execution Scope:** DSA Visualizers and SQL Query Sandbox execute deterministically in JS and an ephemeral volatile PGlite instance rather than executing arbitrary native C/Python shell binaries.

---

## Contributing & License

Contributions are welcome — see [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

Released under the [MIT License](LICENSE).
