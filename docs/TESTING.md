# mentiq — Automated Testing & Performance Benchmarks

mentiq verifies correctness across five layers: unit/domain determinism, database & service integration, local security boundaries, HTTP API smoke flows, and full headless browser journeys.

---

## 1. Test Suites (`test/`)

Run all Node unit, integration, and security suites together:

```bash
npm test
```

*(Executes `node --test test/*.test.js` with `@/*` ESM loader registration via `test/register-aliases.mjs`.)*

### Suite Inventory (`23` test files, `78` tests total)

| Category | Files | Coverage Highlights |
|---|---|---|
| **Pure Engine & Unit** | `grading.test.js`, `grading-extended.test.js`, `learning-engine.test.js`, `markdown.test.js`, `packs.test.js`, `pack-engine.test.js`, `release2-upgrades.test.js`–`release8-upgrades.test.js` | Numeric/unit/fraction/comma/keyword grading; `multiple_select`, `true_false`, `fill_blank`, `matching`, `ordering`, `code_tracing`, `algorithm_analysis`, rubric flag; Elo mastery bounds & hint penalties; SM-2 & FSRS-4.5 interval math; Quine-McCluskey Boolean K-Map solver & Sequential flip-flop/ripple timing (`sequentialLogic.js`); OS CPU Scheduling & Page Replacement (`osSimulators.js`); IPv4 CIDR / VLSM / Bellman-Ford (`networkCalc.js`); Safe recursive-descent Numerical Methods (`numericalMethods.js`); DFT Spectrum & Bode Response (`signalProcessing.js`); 2nd-Order Step Response, PID Loop & Routh-Hurwitz (`controlSystems.js`); Chemical Equation Balancer & Molar Mass (`chemistryBalancer.js`); Punnett Square, Hardy-Weinberg & VSEPR (`bioChemLab.js`); ML Gradient Descent & Confusion Metrics (`mlLab.js`); extended Markdown; Ajv v1/v2 schemas & prerequisite cycle detection; `.mentiqpack` zip builder & safe extractor; hash-chained release transparency log (`transparency.js`), k-of-n threshold signatures (`multisig.js`), P2P pairing fingerprints (`exchange.js`), & static community hub build/verify (`hub.js`) |
| **Database & Integration** | `integration-foundation.test.js`, `knowledge-search.test.js`, `learning-intelligence.test.js`, `exam-planner-focus.test.js`, `tutor-toolkit.test.js`, `studio-overlays.test.js`, `backup-security.test.js`, `release2-upgrades.test.js`–`release8-upgrades.test.js` | Fresh PGlite migrations (`0000`–`0003`); strict subject isolation across `learner_models`, `study_plans`, `tutor_messages`, `exam_attempts`; pack updates, rollbacks & retain-progress; co-installation of all 18 official packs (`class10-physics`, `class12-physics`, `class12-chemistry`, `class12-mathematics`, `class12-biology`, `data-structures-btech`, `dbms-btech`, `operating-systems-btech`, `discrete-mathematics-btech`, `computer-networks-btech`, `compiler-design-btech`, `computer-architecture-btech`, `engineering-mathematics-btech`, `signals-systems-btech`, `control-systems-btech`, `machine-learning-btech`, `digital-signal-processing-btech`, `distributed-systems-btech`); DOCX/PPTX XML extraction, multi-language offline Tesseract WASM OCR + custom `.traineddata.gz` registry + FTS indexing; isolated in-memory SQL Sandbox; Mistake Notebook & FSRS Anki TSV export; Blueprint Exam negative/partial marking; Planner `.ics`; Grounded Level 1 Tutor; Pack Studio forking, keypair generation, signed exports & overlays; workspace `.zip` backup & restore round-trip |
| **Security & Hardening** | `storage-security.test.js`, `security-hardening.test.js`, `backup-security.test.js`, `landing.test.js`, `release2-upgrades.test.js`–`release8-upgrades.test.js` | `safeJoin()` traversal rejection; `.mentiqpack` symlink & checksum tampering; AES-256-GCM host/user & OS Keychain (`safeStorage`) sealed `.secrets.json` envelope; Ed25519 signature verification, k-of-n threshold attestations, P2P pairing-code verification, strict `requireSignedPacks` enforcement, tampered release-log, hub archive & signature rejection; Host DNS-rebinding, cross-origin CSRF & non-local host static info gate; Markdown XSS & math-parser JS injection blocking; AI prompt-injection neutralization & `<UNTRUSTED_STUDY_DATA>` isolation; Offline Mode blocking Cloud AI; `.secrets.json` redaction & exclusion from backups; Electron navigation URL firewall (`javascript:` / `file:` / untrusted external origin rejection) |

### Standalone Pack & HTTP Checks

```bash
npm run packs -- --check          # Verify packs/ matches packs/catalog.json SHA-256 digests
node scripts/validate-pack.mjs packs
npm run smoke                     # 41 live HTTP integration checks (against BASE URL)
```

`npm run smoke` expects a running server with a fresh data folder:

```bash
npm run reset -- --yes && npm start   # terminal 1
npm run smoke                         # terminal 2 (BASE=http://127.0.0.1:3000 by default)
```

### Browser End-to-End Suite (Playwright)

```bash
npm run build        # the spec runs `next start`, so a production build must exist
npx playwright test
```

`playwright.config.mjs` launches Chrome from `C:\Program Files\Google\Chrome\Application\chrome.exe` unless `PLAYWRIGHT_EXECUTABLE_PATH` points at another Chrome/Chromium binary, so set that variable on macOS and Linux. The spec also writes the screenshots in `docs/screenshots/`.

`test/e2e/academic-os.spec.js` launches a fresh isolated Next.js production server (`MENTIQ_DATA_DIR` temp directory, `MENTIQ_SAMPLE_CLASS=false`) on `127.0.0.1:3109` and drives Chromium across all core workflows:
- Onboarding & multi-pack Library browse/filter/install (all 18 official packs + verified Release Transparency Log)
- Subject switching & strict progress isolation
- Diagnostic completion -> Interactive Concept Atlas (+ accessible list view toggle) -> Topic workspace + split-screen notes
- Engineering Toolkit: DSA Sorting Visualizer, OS CPU & Page Replacement Timelines, Isolated PostgreSQL Query Sandbox, Boolean K-Map + Combinational Logic Circuits + Sequential Flip-Flop Timing Diagrams, IPv4 CIDR / Bellman-Ford Lab, Numerical Root & Integral Plotter, Multi-Tone DFT Spectrum & Bode Response Plotter, 2nd-Order Step / PID Tuner / Routh-Hurwitz, Chemical Equation Balancer, Punnett / Hardy-Weinberg & VSEPR Molecular Lab, and Machine Learning Gradient Descent & Confusion Matrix Lab
- Adaptive Practice -> Mistake Notebook capture -> Revision Studio FSRS cards
- Timed Mock Exam + mid-exam reload crash recovery -> results analysis
- Academic Planner deadline scheduling
- Personal Markdown notes + searchable `.txt` import + Universal `/search`
- Pack Studio creation -> sealed Ed25519 author keypair generation -> `.mentiqpack` export -> Library re-import
- Workspace `.zip` backup -> post-backup mutation -> restore preview & full workspace rollback
- Strict Offline Mode toggle -> Level 1 Offline Tutor -> full process restart persistence verification (`pageErrors == []`).

---

## 2. Continuous Integration

GitHub Actions runs on pushes to `main` and on pull requests (Node 22):

- `.github/workflows/ci.yml`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run packs -- --check`, `node scripts/validate-pack.mjs packs`, `npm run build`.
- `.github/workflows/verify-packs.yml`: `npm ci`, lint, typecheck, `npm run packs -- --check`, `node scripts/validate-pack.mjs packs`, `node scripts/verify-release-log.mjs`, `npm test`.

The smoke script and Playwright suite are run locally, not in CI.

---

## 3. Recorded Baseline & Release 8 Verification Scope

*Verified locally on Windows 11, Node.js `v26.13.0`, Chromium via `@playwright/test` (`playwright.config.mjs`).*

- Zero `.ts` / `.tsx` files across `src/`, `scripts/`, `test/`, and `electron/`.
- All 18 official study packs (`class10-physics`, `class12-physics`, `class12-chemistry`, `class12-mathematics`, `class12-biology`, `data-structures-btech`, `dbms-btech`, `operating-systems-btech`, `discrete-mathematics-btech`, `computer-networks-btech`, `compiler-design-btech`, `computer-architecture-btech`, `engineering-mathematics-btech`, `signals-systems-btech`, `control-systems-btech`, `machine-learning-btech`, `digital-signal-processing-btech`, `distributed-systems-btech`) pass Ajv schema validation, DAG acyclicity checks, catalogue SHA-256 digest checks (`npm run packs -- --check`), standalone `.mentiqpack` validation (`node scripts/validate-pack.mjs packs`), and release transparency hash-chain verification (`node scripts/verify-release-log.mjs`).
- All 78 automated tests (`npm test`), `41` HTTP smoke assertions (`scripts/smoke.mjs`), `npm run lint`, `npm run typecheck`, `npm run build`, and Chromium Playwright end-to-end verification pass after final code and doc edits.
