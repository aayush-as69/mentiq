# mentiq — Backup, Restoration & Data Portability

mentiq separates your academic archive from application code so you can back up, verify, restore, or leave the tool at any time with your notes, files, and history intact.

---

## 1. Secret-Free Workspace Backups (`src/services/backup.js`)

Create and manage backups via **Settings (`/settings`)** -> **Backups & Restoration** (`POST /api/backup`):

### What Is Included
- `manifest.json`: Archive schema version, creation timestamp, per-entry SHA-256 checksums, entity counts (`subjects`, `notes`, `documents`, `mistakes`, `flashcards`, `exams`, `plannerEvents`, `focusSessions`, `studioPacks`).
- `workspace.json`: Academic profile, installed pack metadata & snapshots, learning history (`mastery_records`, `question_attempts`, `reasoning_attempts`, `student_misconceptions`), mistake notebook entries, flashcards & FSRS review logs, mock exams, academic events, Focus sessions, Studio drafts, Tutor history, and sanitized `settings.json`.
- `documents/`: Binary files from `library/documents/`, `library/images/`, `library/attachments/`, and `files/`.

### What Is Explicitly Excluded
- **API Credentials (`settings.secrets` / `.secrets.json`):** Cloud API keys (`cloudApiKey`, `AI_API_KEY`, etc.) are **never** written into backup ZIP archives so backups can be stored or moved safely.

---

## 2. Retention & Scheduled Backups

- Retention defaults to `5` snapshots (`settings.storage.backupRetention`, configurable `1–30`).
- `pruneOldBackups()` automatically deletes oldest `.zip` archives beyond the retention cap when saving new snapshots into `<dataDir>/backups/`.
- `autoBackupEnabled` controls automatic checkpoint configuration in `settings.json`.

---

## 3. Verification, Preview & Restoration

1. **Integrity Verification:** `readZipEntries()` validates entry count (`<= 4,000`), total uncompressed cap (`<= 128 MB`), path traversal (`..` / absolute paths), and rejects symlinks before parsing `manifest.json` and checking SHA-256 digests.
2. **Restore Preview (`POST /api/backup/restore` with `mode: "preview"`):** Parses manifest and workspace counts without modifying the active database so you inspect what will be restored first.
3. **Full Transactional Restore:** Executes inside a PGlite transaction:
   - Restores packs, subjects, concepts, questions, mastery history, attempts, notes, files, version history, annotations, mistakes, flashcards, exams, planner events, focus sessions, studio packs, tutor history, and settings.
   - Recomputes the aggregate `learner_models` snapshot (`refreshLearnerModel()`).
4. **Consistency Check (`runIntegrityCheck()`):** Verifies database connectivity (`select 1`), confirms installed pack records match, verifies every stored file metadata record resolves cleanly on disk, and reports directory usage.

---

## 4. Human-Portable Data Export

Inside **Settings**, **Export Portable Student Archive** (`exportPortableStudentData()`) builds a standalone `.zip` designed for long-term readability outside mentiq:
- `notes/*.md` — Personal Markdown notes with YAML frontmatter (`title`, `tags`, `collection`)
- `documents/*` — Original uploaded PDFs, images, slides, and docs
- `academic-plan.ics` — Standard RFC 5545 calendar of deadlines, exams, and classes
- `learning-history.json` — Raw attempts, mistakes, and flashcard review log
