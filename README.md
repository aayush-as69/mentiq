# mentiq

**Your syllabus. Your resources. Your pace.**

A free, private study app that runs on your own computer: install study packs for your course, keep your own notes and files next to them, and practise with an adaptive tutor. No account, no login, no cloud.

[![CI](https://github.com/aayush-as69/mentiq/actions/workflows/ci.yml/badge.svg)](https://github.com/aayush-as69/mentiq/actions/workflows/ci.yml)
[![Verify Study Packs](https://github.com/aayush-as69/mentiq/actions/workflows/verify-packs.yml/badge.svg)](https://github.com/aayush-as69/mentiq/actions/workflows/verify-packs.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
![Version](https://img.shields.io/badge/version-0.8.0-blue)
![Node.js](https://img.shields.io/badge/node-%3E%3D20.9-339933?logo=nodedotjs)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2-20232A?logo=react)](https://react.dev/)
[![PGlite](https://img.shields.io/badge/Postgres-PGlite%20%2B%20Drizzle-336791?logo=postgresql)](https://pglite.dev/)

## Table of contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Bundled study packs](#bundled-study-packs)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Testing and CI](#testing-and-ci)
- [Desktop app (Electron)](#desktop-app-electron)
- [Hosting and the public page](#hosting-and-the-public-page)
- [Privacy, storage and backups](#privacy-storage-and-backups)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [License](#license)

## Overview

mentiq replaces a scattered study setup (a notes app, a flashcard app, random question PDFs and a cloud dashboard) with one local-first workspace. You say what you study (for example B.Tech CSE or Class 12), install the matching study packs, and keep your own notes, PDFs, photos of handwritten pages and links filed next to them.

From there mentiq runs a short diagnostic, then picks practice questions from what you know and the mistakes you make. It schedules spaced revision, runs timed mock exams, plans your semester, and offers an optional AI tutor. Everything is stored in a folder on your computer and works offline. Grading, mastery and scheduling are deterministic JavaScript; AI is never required.

## Screenshots

| Today | Concept Atlas |
|---|---|
| ![Today](docs/screenshots/today.png) | ![Concept Atlas](docs/screenshots/concept-atlas.png) |

| Adaptive practice | Library |
|---|---|
| ![Adaptive practice](docs/screenshots/practice.png) | ![Library](docs/screenshots/library.png) |

| Pack Studio | Settings, privacy and backups |
|---|---|
| ![Pack Studio](docs/screenshots/studio.png) | ![Settings](docs/screenshots/settings.png) |

<details>
<summary>Toolkit screenshots</summary>

| DSA visualizers | SQL sandbox |
|---|---|
| ![DSA visualizers](docs/screenshots/toolkit.png) | ![SQL sandbox](docs/screenshots/sql-sandbox.png) |

| Boolean algebra, K-maps and circuits | OS scheduling and paging timelines |
|---|---|
| ![Boolean K-map](docs/screenshots/boolean-kmap.png) | ![OS timelines](docs/screenshots/os-timelines.png) |

| IPv4 CIDR and Bellman-Ford lab | Numerical methods plotter |
|---|---|
| ![Subnet lab](docs/screenshots/subnet-lab.png) | ![Numerical plotter](docs/screenshots/numerical-plotter.png) |

| Signals, DFT and Bode lab | Control, PID and chemistry lab |
|---|---|
| ![Signals and Bode](docs/screenshots/signals-bode.png) | ![STEM lab](docs/screenshots/stem-lab.png) |

| Machine learning lab | |
|---|---|
| ![ML lab](docs/screenshots/ml-lab.png) | |

</details>

## Features

### Principles

- **Local-first and private.** Profiles, mastery history, mistakes, flashcards, notes, annotations and uploaded files live in a data folder on your machine (`./data` by default).
- **Offline by design.** Fonts (`@fontsource/*`), maths typesetting (KaTeX), the PDF reader (pdf.js), OCR (Tesseract WASM with bundled English data), the database (PGlite) and full-text search are all bundled.
- **No accounts or keys.** No login, telemetry or ads. The online pack catalogue and cloud AI stay off until you use them, and an **Offline Mode** switch in Settings blocks all outbound requests.
- **Evidence-based learning.** Grading, mastery, misconception detection, FSRS scheduling and planning run deterministically in `src/engine/`. Reading never raises mastery; mistakes only clear after a verified re-attempt.

### Modules

| Module | Route | What it does |
|---|---|---|
| Today | `/dashboard` | Daily priorities with the evidence behind them, weak concepts, due reviews, upcoming exams, quick note capture |
| Subjects | `/subjects`, `/subjects/[slug]` | Per-subject syllabus, unit progress, mastery vs. coverage vs. retention, formula vault |
| Library | `/library`, `/library/[packId]` | Browse, filter, install, update, roll back and export packs (`.json` / `.mentiqpack`); optional online catalogue with resumable downloads, signature checks and release-log verification |
| My notes | `/notes`, `/notes/[id]` | Markdown notes (`[[links]]`, backlinks, checklists, tables, KaTeX), files and links; collections, version history, trash; DOCX/PPTX text extraction, PDF reader with annotations, offline OCR for images and scans |
| Search | `/search` | One search across packs, notes and documents (PostgreSQL full-text search) |
| Topic study | `/topics/[slug]` | Split-screen view of pack notes, your notes, formulas, worked and code examples, flashcards and practice for one concept |
| Concept Atlas | `/concepts` | Zoomable prerequisite / related-concept graph with an accessible list view |
| Diagnostic | `/diagnostic` | Short check-up that seeds the learner model |
| Practice | `/practice` | Adaptive, topic, weak-area, mistake-recovery, exam-style and custom drills across 13 question types |
| Mistakes | `/mistakes` | Automatic capture and classification of wrong answers, annotations, reassessment-gated resolution |
| Revision | `/reviews` | FSRS-4.5 deck (flashcards, formulas, concept and note cards), daily limits, 7-day forecast, Anki TSV export |
| Exams | `/exam` | Timed full, unit, sectional and custom-blueprint mock exams with negative/partial marking, autosave recovery, printable papers and reports |
| Planner | `/plan` | Exam dates, deadlines and timetable-aware scheduling with workload warnings and `.ics` export |
| Focus | `/focus` | Session timer with breaks, goals and notes |
| Tutor | `/tutor` | Grounded tutor: offline retrieval with citations by default, optional local (Ollama / llama.cpp) or bring-your-own-key cloud models |
| Insights | `/progress`, `/learner-model` | Mastery timelines, confidence and consistency, active misconceptions |
| Toolkit | `/toolkit` | DSA visualizers, OS scheduling and page replacement, SQL sandbox, Boolean K-maps / combinational circuits / sequential timing, IPv4 CIDR and Bellman-Ford, numerical methods, DFT and Bode plots, control (step / PID / Routh), chemical equation balancer, genetics and VSEPR, ML gradient descent and confusion matrix |
| Pack Studio | `/studio` | Create or fork packs visually, live validation, Ed25519 signing, export `.mentiqpack` / `.json` |
| Settings | `/settings` | Privacy dashboard, Offline Mode, signed-packs-only policy, AI provider setup, storage breakdown, integrity check, backup/restore, portable export, theme and accessibility |

A sample class view is kept at `/teacher` (a synthetic 42-student Class 10 Physics class, join code `10A-PHY`), plus content admin pages at `/admin`.

## Bundled study packs

18 packs ship in [`packs/`](packs) and are listed in [`packs/catalog.json`](packs/catalog.json).

| Pack ID | Subject | Units | Concepts | Questions | Notes | Flashcards |
|---|---|---|---|---|---|---|
| `class10-physics` | Class 10 Physics (CBSE / NCERT) | 4 | 27 | 86 | 20 | 10 |
| `class12-physics` | Class 12 Physics (CBSE / NCERT) | 5 | 15 | 25 | 15 | 10 |
| `class12-chemistry` | Class 12 Chemistry (CBSE / NCERT) | 5 | 15 | 25 | 15 | 10 |
| `class12-mathematics` | Class 12 Mathematics (CBSE / NCERT) | 5 | 15 | 25 | 15 | 10 |
| `class12-biology` | Class 12 Biology (CBSE / NCERT) | 5 | 15 | 25 | 15 | 10 |
| `data-structures-btech` | Data Structures | 5 | 21 | 93 | 22 | 10 |
| `dbms-btech` | Database Management Systems | 5 | 16 | 62 | 16 | 12 |
| `operating-systems-btech` | Operating Systems | 5 | 16 | 48 | 16 | 10 |
| `discrete-mathematics-btech` | Discrete Mathematics | 5 | 16 | 32 | 16 | 11 |
| `computer-networks-btech` | Computer Networks | 5 | 15 | 24 | 15 | 10 |
| `compiler-design-btech` | Compiler Design | 5 | 14 | 22 | 14 | 10 |
| `computer-architecture-btech` | Computer Organisation & Architecture | 5 | 15 | 25 | 15 | 10 |
| `engineering-mathematics-btech` | Engineering Mathematics | 5 | 15 | 25 | 15 | 10 |
| `signals-systems-btech` | Signals & Systems | 5 | 15 | 25 | 15 | 10 |
| `control-systems-btech` | Control Systems | 5 | 15 | 25 | 15 | 10 |
| `machine-learning-btech` | Machine Learning Foundations | 5 | 15 | 25 | 15 | 10 |
| `digital-signal-processing-btech` | Digital Signal Processing | 5 | 15 | 25 | 15 | 10 |
| `distributed-systems-btech` | Cloud & Distributed Systems | 5 | 15 | 25 | 15 | 10 |

You can write your own packs in Pack Studio or by hand; see [docs/STUDY_PACK_SPEC.md](docs/STUDY_PACK_SPEC.md).

## Tech stack

| Area | Technology |
|---|---|
| Language | JavaScript and JSX only (ES modules); `tsconfig.json` is used for the `@/*` path alias and `npm run typecheck` |
| Framework | Next.js 16.4.6 (App Router), React 19.2.6 |
| Styling | Tailwind CSS 4.1.17, `@fontsource` Inter / Source Serif 4 / JetBrains Mono |
| Database | Embedded PostgreSQL via `@electric-sql/pglite` 0.6.3, Drizzle ORM 0.45.2, SQL migrations in `drizzle/` |
| Validation and packs | `zod`, `ajv` + `ajv-formats` (JSON Schema), `yauzl` / `yazl` (ZIP) |
| Documents | `katex`, `pdfjs-dist`, `tesseract.js` + `@tesseract.js-data/eng` |
| Desktop | Electron + `electron-builder` |
| Testing | Node.js test runner (`node --test`), HTTP smoke script, Playwright |
| Runtime | Node.js >= 20.9 (CI uses Node 22) |

## Architecture

```mermaid
flowchart TB
  UI["React UI<br/>src/app, src/components"]
  Proxy["Request guard<br/>src/proxy.js + src/lib/origin.js"]
  API["Route handlers<br/>src/app/api/*"]
  SVC["Services<br/>src/services/*"]
  ENG["Deterministic engine<br/>src/engine/*"]
  PACK["Pack engine<br/>src/packs/*"]
  AI["Optional AI layer<br/>src/lib/ai/*"]
  DB["PGlite + Drizzle<br/>src/db/*"]
  FS["Data folder<br/>./data or OS app data"]

  UI --> Proxy --> API --> SVC
  UI --> SVC
  SVC --> ENG
  SVC --> PACK
  SVC --> AI
  SVC --> DB
  PACK --> FS
  DB --> FS
```

- **Request guard:** every request goes through `src/proxy.js`. Only `localhost` / `127.0.0.1` / `[::1]` (plus `MENTIQ_ALLOWED_HOSTS`) get the app; writes must come from the same origin. Other hosts get a static information page (see [Hosting and the public page](#hosting-and-the-public-page)).
- **Services** (`src/services/`) do the database and file work; the **engine** (`src/engine/`) is pure functions for grading, mastery (Elo-style), FSRS-4.5 / SM-2 scheduling, planning and the toolkit simulators.
- **Pack engine** (`src/packs/`) validates packs (Zod + Ajv schemas, prerequisite cycle checks), stages and installs them, and handles signatures, the release log and overlays.
- **Database:** 36 tables defined in `src/db/schema.js`, migrated from `drizzle/` on startup with crash recovery for interrupted exams and focus sessions.

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

<a id="-run-it-on-your-computer"></a>
<a id="quick-start-one-command-local-startup"></a>

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 20.9 or newer (the LTS download is fine)
- [Git](https://git-scm.com/)

No PostgreSQL install and no API keys are needed.

### Run it on your computer

```bash
git clone https://github.com/aayush-as69/mentiq.git
cd mentiq
npm start
```

`npm start` runs `scripts/start.mjs`, which:

1. installs dependencies on the first run,
2. copies the PDF.js and OCR worker files into `public/` (`scripts/sync-assets.mjs`),
3. builds the app when there is no build yet or the code changed since the last one,
4. serves it at **http://127.0.0.1:3000** (this computer only).

Open that address, say what you study, pick your packs and take the short check-up (or skip into an empty workspace). Your data stays in the `data/` folder inside the project.

### Development server

```bash
npm install
npm run dev        # next dev on 127.0.0.1:3000
```

### Start over

```bash
npm run reset      # asks before deleting the data folder; add -- --yes to skip the prompt
```

## Configuration

Every setting is optional. Copy `.env.example` to `.env` to change one. Most options (AI provider, Offline Mode, revision limits, backups, theme) can also be set in **Settings** (`/settings`), which takes precedence over the AI variables below.

| Variable | Default | Purpose |
|---|---|---|
| `MENTIQ_DATA_DIR` | `./data` | Where mentiq keeps your data |
| `MENTIQ_USE_APPDATA` | unset | Set to `1` to store data in the OS app-data folder (`%APPDATA%/mentiq`, `~/Library/Application Support/mentiq` or `$XDG_DATA_HOME/mentiq`) |
| `MENTIQ_SAMPLE_CLASS` | `true` | Set to `false` to skip the synthetic 42-student sample class |
| `MENTIQ_CATALOG_URL` | this repo's `packs/catalog.json` on GitHub | Online pack catalogue (https only); `off` disables it. Only fetched when you press the button in the Library |
| `PORT` / `HOST` | `3000` / `127.0.0.1` | Address used by `npm start`. A non-loopback `HOST` makes mentiq reachable from other devices without a login, so only do that on a trusted network |
| `MENTIQ_ALLOWED_HOSTS` | empty | Extra host names (comma separated) allowed to load the app when you serve beyond localhost |
| `AI_PROVIDER` | unset | Cloud AI provider: `gemini`, `openai`, `anthropic` or `compatible`. Leave unset for the offline tutor |
| `AI_API_KEY` | unset | API key for the cloud provider (`GEMINI_API_KEY` and `OPENAI_API_KEY` are also read) |
| `AI_MODEL` | provider default | Model name override |
| `AI_BASE_URL` | provider default | Custom endpoint (OpenAI-compatible servers, or a local Ollama / llama.cpp URL) |

Keys saved in Settings go to `<dataDir>/.secrets.json`, encrypted at rest and never included in backups or exports. See [docs/AI_PROVIDERS.md](docs/AI_PROVIDERS.md).

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Install if needed, build if needed, serve on `127.0.0.1:3000` |
| `npm run dev` | Next.js dev server on `127.0.0.1:3000` |
| `npm run build` | Production build |
| `npm run serve` | Serve an existing build (`next start -H 127.0.0.1`) |
| `npm test` | Unit, integration and security tests (`node --test test/*.test.js`) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (path-alias check; there are no `.ts` files) |
| `npm run smoke` | HTTP end-to-end checks against a running server (`BASE`, default `http://127.0.0.1:3000`) |
| `npm run packs` | Validate `packs/*.json` and regenerate `packs/catalog.json` |
| `npm run packs -- --check` | Fail if the catalogue is out of date (used in CI) |
| `npm run reset` | Delete the local data folder (with confirmation) |
| `npm run db:generate` | Generate a Drizzle migration after editing `src/db/schema.js` |
| `npm run electron` | Run mentiq in the Electron desktop shell |
| `npm run desktop:dir` | Build and package an unpacked desktop app |
| `npm run desktop:dist` | Build and package desktop installers |
| `node scripts/validate-pack.mjs <file-or-dir>` | Validate `.json` / `.mentiqpack` packs (schema, cycles, ZIP safety, signatures) |
| `node scripts/sign-pack.mjs <pack.json>` | Sign a pack into an Ed25519-signed `.mentiqpack` |
| `node scripts/verify-release-log.mjs` | Verify the hash chain in `packs/release-log.json` against the catalogue |
| `node scripts/build-community-hub.mjs` | Build a static pack hub (`--verify` checks a built hub) |

The app's HTTP API lives under `src/app/api/` and is only meant for mentiq's own pages on the same machine; it is not a public API.

## Testing and CI

```bash
npm test                              # node --test test/*.test.js (23 test files)
npm run lint
npm run typecheck
npm run packs -- --check
node scripts/validate-pack.mjs packs
node scripts/verify-release-log.mjs
```

**HTTP smoke test** (needs a fresh data folder and a running server):

```bash
npm run reset -- --yes && npm start   # terminal 1
npm run smoke                         # terminal 2
```

**Browser tests (Playwright):** `test/e2e/academic-os.spec.js` starts its own production server on port 3109 with a temporary data folder, so build first. The config points at a Windows Chrome path by default; set `PLAYWRIGHT_EXECUTABLE_PATH` to your Chrome/Chromium binary on other systems.

```bash
npm run build
npx playwright test
```

**CI** (GitHub Actions, on pushes to `main` and pull requests):

- [`ci.yml`](.github/workflows/ci.yml): `npm ci`, lint, typecheck, tests, pack catalogue check, pack validation, production build.
- [`verify-packs.yml`](.github/workflows/verify-packs.yml): lint, typecheck, pack checks, release-log verification, tests.

More in [docs/TESTING.md](docs/TESTING.md).

## Desktop app (Electron)

`electron/main.cjs` starts the same Next.js server inside Electron on a free loopback port and opens it in a window. Desktop builds store data in the Electron user-data folder (`mentiq-data/`), seal saved keys with the OS keychain via `safeStorage`, and open `.mentiqpack` files by double-click.

```bash
npm run electron        # run from source
npm run desktop:dist    # build installers into dist-desktop/
```

`electron-builder.json` targets Windows (NSIS, portable), Linux (AppImage, deb) and macOS (dmg, zip). Installers are unsigned unless you supply code-signing certificates.

## Hosting and the public page

mentiq is meant to run on the learner's own computer, so a hosted copy does not serve the app. When a page is opened on any host that is not this computer (for example a public deployment), `src/proxy.js` returns a static page from `src/lib/landing.js` that explains what mentiq is and how to download and run it. That page has no scripts, forms or app data, and the API and all writes still return `403` on other hosts.

There is no `vercel.json`, `render.yaml` or Dockerfile in this repo.

## Privacy, storage and backups

- **Loopback only by default.** The server binds to `127.0.0.1`; the request guard rejects foreign `Host` headers (DNS rebinding) and cross-site writes (CSRF).
- **Data folder layout.** `database/`, `packs/`, `library/`, `catalogue/`, `exports/`, `backups/`, `logs/`, `ocr/`, `settings.json` and `.secrets.json`, all outside the source tree.
- **Secrets.** Cloud AI keys and signing keys live only in `.secrets.json` (or the environment) and are stripped from settings exports, packs and backups.
- **Backups.** In Settings you can check storage, switch on Offline Mode, run an integrity check, create retention-managed `.zip` snapshots, preview and restore them, or download a portable archive (`notes/*.md`, `documents/*`, `academic-plan.ics`, `learning-history.json`).

Details: [docs/PRIVACY.md](docs/PRIVACY.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md).

## Project structure

```text
mentiq/
├── .github/workflows/     # ci.yml, verify-packs.yml
├── docs/                  # Project documentation and screenshots
├── drizzle/               # SQL migrations (0000-0003) and snapshots
├── electron/              # Desktop shell (main, preload, helpers, icons)
├── packs/                 # Bundled study packs, catalog.json, release-log.json
├── scripts/               # start, reset, smoke, packs, validate/sign pack, release log, hub, asset sync
├── src/
│   ├── app/               # Next.js routes: (student), (shelf), onboarding, teacher, admin, api/
│   ├── components/        # UI by area: layout, library, student, studio, toolkit, settings, teacher, admin, ui
│   ├── db/                # Drizzle schema, PGlite client, seed data
│   ├── engine/            # Pure learning engine and toolkit simulators
│   ├── lib/               # AI providers, storage, settings, keychain, OCR, markdown, request guard, landing page
│   ├── packs/             # Pack schemas, validation, install, signing, overlays, release log, hub
│   ├── services/          # Database and file orchestration per feature
│   └── proxy.js           # Host / origin guard for every request
├── test/                  # node:test suites and test/e2e (Playwright)
├── .env.example
├── electron-builder.json
├── next.config.mjs
└── package.json
```

## Documentation

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data folder, database schema, module map |
| [STUDY_PACK_SPEC.md](docs/STUDY_PACK_SPEC.md) | Pack formats (`.json` v1, `.mentiqpack` v2), validation, signatures |
| [CONTENT_GUIDELINES.md](docs/CONTENT_GUIDELINES.md) | Rules for bundled, personal and community packs |
| [LEARNER_MODEL.md](docs/LEARNER_MODEL.md) | Mastery, grading and FSRS maths |
| [AI_PROVIDERS.md](docs/AI_PROVIDERS.md) | Tutor levels, provider setup, grounding guardrails |
| [PRIVACY.md](docs/PRIVACY.md) | What is stored and Offline Mode |
| [SECURITY.md](docs/SECURITY.md) | Host/origin checks, archive safety, secret sealing |
| [BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md) | Backups, restore and portable export |
| [TESTING.md](docs/TESTING.md) | Test suites, smoke and browser tests |
| [CONTRIBUTING.md](docs/CONTRIBUTING.md) | Development setup and PR checklist |
| [ROADMAP.md](docs/ROADMAP.md) | Current capabilities, limitations, planned work |
| [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Original upgrade findings and plan (historical) |
| [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | Phase-by-phase status tracker |

## Known limitations

- **OCR scope:** offline OCR ships English print data; you can add other `.traineddata.gz` language files under `<dataDir>/ocr/`. Handwriting often still needs manual transcription.
- **Installer signing:** desktop packaging works out of the box, but OS code-signing certificates must be supplied by the publisher.
- **Sandboxed execution:** DSA visualizers, the numerical plotter and the SQL sandbox run in bounded JavaScript and a throwaway in-memory PGlite instance, not native code.

See [docs/ROADMAP.md](docs/ROADMAP.md) for planned work.

## Contributing

Contributions are welcome. Read [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) for setup, code standards and the checklist every PR should pass.

## License

Released under the [MIT License](LICENSE).
