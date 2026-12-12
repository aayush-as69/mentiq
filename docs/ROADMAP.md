# mentiq — Roadmap & Known Limitations

mentiq prioritizes reliability, deterministic pedagogy, and full local ownership over rapid feature bloat.

---

## Current Production Capabilities (v0.2 Release 2 Expansion)

- **Workspace & Core Architecture:** 14+ integrated student and authoring modules backed by local embedded PostgreSQL (`@electric-sql/pglite` v0.6.3) + Drizzle ORM, structured `mentiq-data/` folders (`MENTIQ_USE_APPDATA=1`), and startup crash recovery.
- **Universal Pack Engine:** JSON (v1) + `.mentiqpack` ZIP archives (v2) validated via Ajv Draft-07, DAG cycle checks, traversal/symlink/zip-bomb defenses, HTTP `Range` resumable catalogue downloads, Ed25519 cryptographic pack signatures (`src/packs/signing.js`) + pinned publisher keys, curriculum overlays, and Pack Studio visual authoring.
- **5 Bundled Official Packs:** Class 10 Physics (`class10-physics`), Data Structures (`data-structures-btech`), Database Management Systems (`dbms-btech`), Operating Systems (`operating-systems-btech`), and Discrete Mathematics (`discrete-mathematics-btech`).
- **Knowledge, Reader & Offline OCR:** Markdown with KaTeX, `[[links]]`, backlinks, trash/versions, DOCX/PPTX XML extraction, PDF.js canvas reader with annotations, and offline Tesseract WASM OCR (`tesseract.js` + bundled `@tesseract.js-data/eng` assets in `public/ocr/`) for scanned PDFs and uploaded images.
- **Learning & Engineering Labs:** Interactive Concept Atlas, Adaptive Practice across 13 question types, Mistake Notebook, FSRS-4.5 Revision Studio, Blueprint Exam Engine, Academic Planner (`.ics`), Focus Timer, 3-Level Grounded Tutor, and modular `/toolkit` featuring **DSA Visualizers**, an **Isolated In-Memory PostgreSQL Query Sandbox**, and a **Boolean Algebra / Quine-McCluskey K-Map Visualizer**.
- **Desktop Distribution Packaging:** Electron shell (`electron/main.cjs`, `electron/preload.cjs`) embedding the local Next/PGlite runtime (`ELECTRON_RUN_AS_NODE=1`), OS AppData storage, `.mentiqpack` file association handling, navigation URL firewall, and `electron-builder` packaging targets for Windows, Linux, and macOS (`electron-builder.json`).

---

## Known Limitations & Honest Boundaries

1. **Multi-Language & Handwritten Cursive OCR:** Bundled offline OCR packs English print (`eng.traineddata.gz`); non-English scripts or stylized handwriting require additional traineddata files or manual note transcriptions.
2. **Rubric-Based Subjective Short Answers:** Non-deterministic essays and proofs rely on explicit rubric checklists + self-assessment rather than pretending keyword heuristics are authoritative grading.
3. **Host OS Signing Certificates for Native Installers:** Generating standalone binaries via `npm run desktop:dist` works out of the box, while OS Gatekeeper/Authenticode code-signing certificates remain publisher-supplied in CI.
4. **Arbitrary Imperative Code Execution:** The DSA Visualizers and SQL Query Sandbox keep all execution safely inside bounded JS traces and an ephemeral volatile PGlite instance rather than executing arbitrary C/Python shell binaries inside the host app process.

---

## Future Releases (v0.3+)

- **Signed Community Release Registry:** Key-transparency log and automated CI Ed25519 release signing workflow for third-party community packs.
- **More Verified Curriculum Packs:** Computer Networks, Compiler Design, Engineering Mathematics, and Class 11–12 NCERT packs.
- **Expanded Engineering Visualizers:** Combinational circuit diagram builder, numerical root-finding plotters, and paging/disk timeline animations.
- **OS Keychain Wrapper:** Native OS credential manager bindings (`keytar`/Electron `safeStorage`) wrapping `.secrets.json`.
