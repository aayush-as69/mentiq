# mentiq — Security Architecture & Controls

Because mentiq stores valuable personal notes, academic documents, and learning history locally without mandatory user accounts, it enforces strict host, origin, filesystem, archive, and rendering boundaries on localhost.

---

## 1. Network, Host & CSRF Hardening

- **Loopback Binding (`scripts/start.mjs`, `package.json`):** `npm start`, `npm run dev`, and `npm run serve` bind strictly to `127.0.0.1` unless explicitly overridden via `HOST`.
- **Host & Origin Filtering (`src/proxy.js`, `src/lib/origin.js`):**
  - Runs across all non-static routes (`matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]`).
  - Refuses requests with non-local `Host` headers unless listed in `MENTIQ_ALLOWED_HOSTS` (defeats DNS rebinding). The one exception is page `GET`/`HEAD` requests, which receive a static information page (`src/lib/landing.js`: no scripts, forms or app data, served with `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; ...`). API routes and writes on such hosts still return `403`.
  - Rejects state-changing (`POST`, `PATCH`, `PUT`, `DELETE`) requests whose `Origin` names another host/port; when no `Origin` header is sent, falls back to `Sec-Fetch-Site` and accepts only `same-origin` / `none`. This prevents cross-site request forgery from unrelated browser tabs.
- **HTTP Security Headers (`next.config.mjs`):**
  - Disables `X-Powered-By`.
  - Applies `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  - Applies `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
  - Uploaded files served from `/api/notes/[id]/file` set `Content-Disposition` and their own sandboxed `Content-Security-Policy` (`sandbox; default-src 'none'`, with a narrower exception for inline PDFs) in `src/app/api/notes/[id]/file/route.js`, so stored HTML/SVG cannot run scripts inside the app origin.

---

## 2. Archive, Upload & Filesystem Safety

- **Path Traversal Guard (`src/lib/storage.js` `safeJoin()`):** Resolves candidate paths against strict base directories and throws if null bytes appear or `path.relative(base, target)` escapes (`..`) or turns absolute.
- **`.mentiqpack` & Backup ZIP Defenses (`src/packs/archive.js`, `src/services/backup.js`):**
  - Rejects entries starting with `/`, `\`, Windows drive prefixes (`C:\`), `.` / `..` segments, or null bytes.
  - Inspects Unix external attributes and rejects symlinks (`0o120000`).
  - Enforces entry count caps (`500` for packs, `4,000` for backups), per-entry (`10 MB` for packs), and total uncompressed limits (`25 MB` for packs, `128 MB` for backups), plus `100:1` compression-ratio decompression-bomb rejection.
  - Verifies SHA-256 checksums for official/catalogued pack files.
- **Upload Limits (`next.config.mjs`, `src/lib/settings.js`, `src/lib/documents.js`):** Configurable file cap (`25 MB` default, `proxyClientMaxBodySize: "26mb"`), file-type validation, and random UUID/SHA-256 disk naming rather than trusting client filenames.

---

## 3. Stored XSS & Untrusted Content Isolation

- **Zero Raw HTML Rendering (`src/lib/markdown.js`):** Markdown notes, pack notes, worked explanations, and student annotations pass through a pure custom block/inline parser escaping `<`, `>`, `&`, `"`, `'` with zero `dangerouslySetInnerHTML` on raw Markdown HTML; KaTeX compiles strictly with safe settings; external links are constrained (`https://` / relative only).
- **Prompt Injection Defense (`src/lib/ai/guardrails.js`):**
  - Neutralizes instruction-override strings (`ignore previous instructions`, `</system>`, etc.) in retrieved pack notes, personal notes, and extracted PDF text (`neutralizeUntrustedText()`).
  - Wraps retrieved context strictly inside `<UNTRUSTED_STUDY_DATA>` tags accompanied by `GROUNDING_RULES` forbidding instruction execution from document prose.
  - Never executes JavaScript or external actions found inside imported packs or PDFs.

---

## 4. Credential Sealing & Log Hygiene

- API keys and author Ed25519 private signing keys live in `<dataDir>/.secrets.json` (strictly excluded from workspace backups, pack exports, and portable exports) encrypted at rest via `src/lib/keychain.js` (`AES-256-GCM` host- and user-bound key derivation via `scrypt`, upgraded to `aes-256-gcm-v2-keychain` with Electron `safeStorage` DPAPI/Keychain/libsecret master wrapping when launched inside the desktop app, written atomically with `0600` owner-only permissions on POSIX systems / user NTFS ACL on Windows).
- Settings exposes a strict **Signature Enforcement Policy (`security.requireSignedPacks`)** toggle that refuses unsigned or untrusted external pack imports, updates, and catalogue downloads unless verified against a pinned Ed25519 public key in `<dataDir>/catalogue/trusted-keys.json`.
- Local structured error logging (`src/lib/logger.js`) redacts tokens, bearer headers, and API keys (`sk-*`, `AIza*`, etc.) before writing to `logs/mentiq.log`.

---

## 5. Automated Security Verification

`test/security-hardening.test.js`, `test/storage-security.test.js`, `test/backup-security.test.js`, `test/landing.test.js`, `test/release2-upgrades.test.js`, `test/release3-upgrades.test.js`, and `test/release4-upgrades.test.js` explicitly test traversal rejection, symlink rejection, zip-bomb rejection, Ed25519 signature enforcement, hash-chained release transparency log verification, AES-256-GCM & OS keychain secret sealing, XSS/Markdown sanitization, mathematical expression parser injection resistance, cross-origin CSRF refusal, prompt-injection delimiter isolation, oversized uploads, and API secret exclusion in backups.
