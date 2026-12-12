# mentiq — Roadmap & Known Limitations

mentiq prioritizes reliability, deterministic pedagogy, and full local ownership over rapid feature bloat.

---

## Current Production Capabilities (v0.3 Release 3 Expansion)

- **Workspace & Core Architecture:** 14+ integrated student and authoring modules backed by local embedded PostgreSQL (`@electric-sql/pglite` v0.6.3) + Drizzle ORM, structured `mentiq-data/` folders (`MENTIQ_USE_APPDATA=1`), AES-256-GCM host/user sealed `.secrets.json` vault (`src/lib/keychain.js`), and startup crash recovery.
- **Universal Pack Engine & Trust Policy:** JSON (v1) + `.mentiqpack` ZIP archives (v2) validated via Ajv Draft-07, DAG cycle checks, traversal/symlink/zip-bomb defenses, HTTP `Range` resumable catalogue downloads, in-app Ed25519 author keypair generation + signed export inside Pack Studio (`/studio`), CLI signing (`scripts/sign-pack.mjs`), and a Settings toggle (`security.requireSignedPacks`) enforcing trusted signatures on external imports.
- **7 Bundled Official Packs:** Class 10 Physics (`class10-physics`), Data Structures (`data-structures-btech`), Database Management Systems (`dbms-btech`), Operating Systems (`operating-systems-btech`), Discrete Mathematics (`discrete-mathematics-btech`), Computer Networks (`computer-networks-btech`), and Compiler Design (`compiler-design-btech`).
- **Knowledge, Reader & Multi-Language Offline OCR:** Markdown with KaTeX, `[[links]]`, backlinks, trash/versions, DOCX/PPTX XML extraction, PDF.js canvas reader with annotations, and offline Tesseract WASM OCR (`tesseract.js` + bundled `@tesseract.js-data/eng` + extensible `<dataDir>/ocr/*.traineddata.gz` registry) for scanned PDFs and uploaded images.
- **Learning & Expanded Engineering Labs:** Interactive Concept Atlas, Adaptive Practice across 13 question types, Mistake Notebook, FSRS-4.5 Revision Studio, Blueprint Exam Engine, Academic Planner (`.ics`), Focus Timer, 3-Level Grounded Tutor, and modular `/toolkit` featuring **DSA Visualizers**, **OS CPU & Page Replacement Timelines**, **Isolated PostgreSQL Query Sandbox**, **Boolean K-Maps & Interactive Combinational SVG Logic Circuits**, **IPv4 CIDR / VLSM / Bellman-Ford Routing Lab**, and **Safe Numerical Root & Integral Plotter**.
- **Desktop Distribution Packaging:** Electron shell (`electron/main.cjs`, `electron/preload.cjs`) embedding the local Next/PGlite runtime (`ELECTRON_RUN_AS_NODE=1`), OS AppData storage, `.mentiqpack` file association handling, navigation URL firewall, and `electron-builder` packaging targets for Windows, Linux, and macOS (`electron-builder.json`).

---

## Known Limitations & Honest Boundaries

1. **Handwritten Cursive OCR & Optional Language Files:** Bundled offline OCR ships English print (`eng.traineddata.gz`) and lets students upload additional `.traineddata.gz` files locally into `<dataDir>/ocr/`; stylized cursive handwriting still benefits from manual transcription.
2. **Rubric-Based Subjective Short Answers:** Non-deterministic essays and proofs rely on explicit rubric checklists + self-assessment rather than pretending keyword heuristics are authoritative grading.
3. **Host OS Signing Certificates for Native Installers:** Generating standalone binaries via `npm run desktop:dist` works out of the box, while OS Gatekeeper/Authenticode code-signing certificates remain publisher-supplied in CI.
4. **Arbitrary Imperative Code Execution:** The DSA Visualizers, Numerical Plotter, and SQL Query Sandbox execute purely inside bounded JS interpreters and an ephemeral volatile PGlite instance rather than running arbitrary native C/Python binaries inside the host app process.

---

## Future Releases (v0.4+)

- **Signed Community Release Registry:** Key-transparency log and automated CI Ed25519 release signing workflow for third-party community packs.
- **Additional Verified Curriculum Packs:** Engineering Mathematics, Computer Organisation & Architecture, and Class 11–12 NCERT packs.
- **Native Desktop Keychain Integration:** Platform native credential APIs (`safeStorage` / libsecret / Credential Manager) layered atop the sealed `.secrets.json` fallback.
