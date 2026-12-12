# mentiq — Roadmap & Known Limitations

mentiq prioritizes reliability, deterministic pedagogy, and full local ownership over rapid feature bloat.

---

## Current Production Capabilities (v0.7 Release 7 Expansion)

- **Workspace & OS Keychain Vault:** 14+ integrated student and authoring modules backed by local embedded PostgreSQL (`@electric-sql/pglite` v0.6.3) + Drizzle ORM, structured `mentiq-data/` folders (`MENTIQ_USE_APPDATA=1`), AES-256-GCM `.secrets.json` sealing (`src/lib/keychain.js`) upgraded via Electron `safeStorage` hardware/OS keychain master wrapping (`aes-256-gcm-v2-keychain`) in desktop builds, and startup crash recovery.
- **Universal Pack Engine, Transparency Log, Multi-Sig & Verifiable Static Hub:** JSON (v1) + `.mentiqpack` ZIP archives (v2) validated via Ajv Draft-07, DAG cycle checks, traversal/symlink/zip-bomb defenses, HTTP `Range` resumable catalogue downloads, append-only SHA-256 hash-chained release transparency log (`packs/release-log.json`, `scripts/verify-release-log.mjs`, `.github/workflows/verify-packs.yml`), k-of-n multi-maintainer threshold signatures (`src/packs/multisig.js`), static Community Hub publisher & mirror verifier (`scripts/build-community-hub.mjs --verify`, `src/packs/hub.js`), in-app Ed25519 author keypair generation + signed export inside Pack Studio (`/studio`), CLI signing (`scripts/sign-pack.mjs`), and Settings `security.requireSignedPacks` enforcement.
- **16 Bundled Official Packs:** Class 10 Physics (`class10-physics`), Class 12 Physics (`class12-physics`), Class 12 Chemistry (`class12-chemistry`), Class 12 Mathematics (`class12-mathematics`), Class 12 Biology (`class12-biology`), Data Structures (`data-structures-btech`), Database Management Systems (`dbms-btech`), Operating Systems (`operating-systems-btech`), Discrete Mathematics (`discrete-mathematics-btech`), Computer Networks (`computer-networks-btech`), Compiler Design (`compiler-design-btech`), Computer Organisation & Architecture (`computer-architecture-btech`), Engineering Mathematics (`engineering-mathematics-btech`), Signals & Systems (`signals-systems-btech`), Control Systems (`control-systems-btech`), and Machine Learning Foundations (`machine-learning-btech`).
- **Knowledge, Reader & Multi-Language Offline OCR:** Markdown with KaTeX, `[[links]]`, backlinks, trash/versions, DOCX/PPTX XML extraction, PDF.js canvas reader with annotations, and offline Tesseract WASM OCR (`tesseract.js` + bundled `@tesseract.js-data/eng` + extensible `<dataDir>/ocr/*.traineddata.gz` registry) for scanned PDFs and uploaded images.
- **Learning & 9 Interactive STEM Labs:** Interactive Concept Atlas, Adaptive Practice across 13 question types, Mistake Notebook, FSRS-4.5 Revision Studio, Blueprint Exam Engine, Academic Planner (`.ics`), Focus Timer, 3-Level Grounded Tutor, and modular `/toolkit` featuring **DSA Visualizers**, **OS CPU & Page Replacement Timelines**, **Isolated PostgreSQL Query Sandbox**, **Boolean K-Maps, Combinational SVG Circuits & Sequential Timing Diagrams**, **IPv4 CIDR / VLSM / Bellman-Ford Routing Lab**, **Safe Numerical Root & Integral Plotter**, **Multi-Tone DFT Spectrum & Bode Response Plotter**, **2nd-Order Control Step / PID Tuner / Routh-Hurwitz & Exact Chemical Equation Balancer**, and **Machine Learning Gradient Descent & Confusion Matrix Lab**.
- **Desktop Distribution Packaging:** Electron shell (`electron/main.cjs`, `electron/preload.cjs`) embedding the local Next/PGlite runtime (`ELECTRON_RUN_AS_NODE=1`), OS AppData storage, `.mentiqpack` file association handling, navigation URL firewall, and `electron-builder` packaging targets for Windows, Linux, and macOS (`electron-builder.json`).

---

## Known Limitations & Honest Boundaries

1. **Handwritten Cursive OCR & Optional Language Files:** Bundled offline OCR ships English print (`eng.traineddata.gz`) and lets students upload additional `.traineddata.gz` files locally into `<dataDir>/ocr/`; stylized cursive handwriting still benefits from manual transcription.
2. **Rubric-Based Subjective Short Answers:** Non-deterministic essays and proofs rely on explicit rubric checklists + self-assessment rather than pretending keyword heuristics are authoritative grading.
3. **Host OS Signing Certificates for Native Installers:** Generating standalone binaries via `npm run desktop:dist` works out of the box, while OS Gatekeeper/Authenticode code-signing certificates remain publisher-supplied in CI.
4. **Arbitrary Imperative Code Execution:** The DSA Visualizers, Numerical Plotter, and SQL Query Sandbox execute purely inside bounded JS interpreters and an ephemeral volatile PGlite instance rather than running arbitrary native C/Python binaries inside the host app process.

---

## Future Releases (v0.8+)

- **Peer-to-Peer Study Pack Exchange:** LAN/QR-paired study pack sharing between local student devices without cloud intermediaries.
- **Additional Verified Curriculum Packs:** Digital Signal Processing, Cloud & Distributed Systems, and Class 11–12 NCERT Foundation Packs.
- **Interactive Molecular & Genetics Labs:** Punnett square / Hardy-Weinberg allele drift simulator and VSEPR 2D molecular geometry visualizer.
