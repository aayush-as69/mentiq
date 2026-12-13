# mentiq — Contributing Guide

Thank you for contributing to **mentiq**!

---

## 1. Development Environment Setup

1. Clone the repository and install dependencies (`Node.js >= 20.9`):
   ```bash
   git clone https://github.com/aayush-as69/mentiq.git
   cd mentiq
   npm install
   npm run dev
   ```
   (`npm start` also works: it installs, builds when needed and serves the production build.)
2. Open [http://127.0.0.1:3000](http://127.0.0.1:3000).
3. All data writes go to `./data` (`MENTIQ_DATA_DIR` overrides this for isolated testing).

---

## 2. Non-Negotiable Code Standards

- **JavaScript & JSX Only:** Do not add `.ts` or `.tsx` source files anywhere in `src/`, `scripts/`, or `test/`. Keep `tsconfig.json` `checkJs: false` solely for `@/*` alias resolution and IDE IntelliSense.
- **Preserve Engine Purity:** `src/engine/*` contains zero database or network side effects so mastery, grading, scheduling, and reasoning models stay deterministically unit-testable.
- **No Unnecessary Cloud Dependencies:** Never make internet access, logins, telemetry, or AI keys required for core features.
- **Subject Isolation:** All new learner tables, analytics, plans, or tutor scopes must include `subjectId` filtering where curriculum-specific.
- **Security Hygiene:**
  - Route handlers must wrap through `src/lib/http.js` (`route()` with Zod schema parsing and `isTrustedRequest()`).
  - Never pass raw unescaped user/pack HTML to `dangerouslySetInnerHTML`.
  - Use `safeJoin()` (`src/lib/storage.js`) for every filesystem read/write.
  - Do not hardcode external Google Font URLs; load local `@fontsource/*` or local static CSS/fonts only.

---

## 3. Contributing a New Study Pack

1. Read [STUDY_PACK_SPEC.md](STUDY_PACK_SPEC.md) and [CONTENT_GUIDELINES.md](CONTENT_GUIDELINES.md).
2. Prototype visually in **Pack Studio (`/studio`)** or author JSON following `src/packs/schemas/pack.v1.schema.json` / `pack.v2.schema.json`.
3. Validate thoroughly before committing:
   ```bash
   node scripts/validate-pack.mjs packs/your-pack.json
   # Or if updating bundled packs:
   npm run packs
   ```
4. Label community packs accurately (`"reviewStatus": "community"` or `"reviewed"` with verifiable syllabus provenance; never mislabel unverified drafts as `"official"` or specific university PYQs).

---

## 4. Pull Request Verification Checklist

Every PR must pass all checks locally before opening:

```bash
npm run lint
npm run typecheck
npm run packs -- --check
node scripts/validate-pack.mjs packs
npm test
npm run build
npx playwright test   # set PLAYWRIGHT_EXECUTABLE_PATH to Chrome/Chromium outside Windows
```

CI (`.github/workflows/ci.yml`, `.github/workflows/verify-packs.yml`) runs everything above except Playwright, plus `node scripts/verify-release-log.mjs`.

Ensure all tests verify real behavior (zero mocked fake passes for core persistence) and update relevant docs under `docs/` when changing schemas, migrations, or workflows.
