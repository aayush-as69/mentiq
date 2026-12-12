# mentiq — Privacy & Offline Mode

**mentiq collects zero analytics, requires zero accounts, and keeps all student data local by default.**

---

## 1. Data Stored Locally

Everything you create or generate resides inside `<dataDir>` (`./data` or OS AppData):
- Academic profile & active subject selection
- Installed study packs & personal Studio drafts
- Assessment attempts, mastery models, mistake notebook entries, FSRS flashcards, mock exam sessions, academic events, Focus sessions, and Tutor chat history
- Personal Markdown notes, uploaded PDFs/images/documents, PDF highlights/bookmarks/annotations, and `settings.json`

Optional cloud API keys reside strictly inside `<dataDir>/.secrets.json` (only if you configure Level 3 Cloud AI).

---

## 2. Offline Mode Kill-Switch

In **Settings (`/settings`)**, toggling **Offline Mode** sets `offlineMode: true` inside `settings.json`. When active:

| Feature | Behaviour in Offline Mode |
|---|---|
| Core Workspace, Packs, Notes, PDF Viewer, Search, Practice, Mistakes, FSRS Revision, Exams, Planner, Focus, DSA Toolkit, Studio, Backups | **100% functional** |
| Online Catalogue Sync (`MENTIQ_CATALOG_URL` / Library sync button) | **Blocked** cleanly on client & server (`api/packs/catalog`) |
| Level 3 Cloud AI (Gemini, OpenAI, Anthropic, Compatible) | **Blocked** automatically in `src/lib/ai/provider.js` |
| Non-loopback Local AI endpoints | **Blocked** (`http://127.0.0.1` / `localhost` Ollama stays allowed cleanly on loopback only) |
| Remote external images in Markdown notes | **Suppressed** (`![alt](https://...)` shows an offline indicator instead of fetching external URLs) |
| Font & Math Assets | Bundled offline via `@fontsource` and local `katex` CSS — **zero remote font requests** |

---

## 3. Explicit Network Boundaries

Even when Offline Mode is *off*, mentiq **never** initiates background outbound calls on startup or page load. Outbound requests happen *only* upon explicit user interaction:
1. Clicking **Check Online Catalogue** in Library (`/library`, when `MENTIQ_CATALOG_URL !== "off"`).
2. Sending a prompt or clicking **Test Connection** in Tutor/Settings when Level 2/3 AI is explicitly configured.
3. Explicitly clicking an external educational resource link (`https://...` clearly tagged as an external link).

---

## 4. Storage Inspection & Privacy Dashboard (`/settings`)

The Settings workspace displays:
- Exact active storage path on disk (`database/`, `packs/`, `library/`, `backups/`, `logs/`)
- Live byte breakdown per folder
- Active AI mode and whether any cloud API key is configured
- Current Offline Mode enforcement status
- One-click database & attachment integrity check (`runIntegrityCheck()`)
