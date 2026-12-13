# mentiq — Tutor & Optional AI Providers

mentiq's Tutor (`src/services/tutor.js`, `src/lib/ai/provider.js`, `src/lib/ai/guardrails.js`) follows a three-level provider-independent architecture. **Level 1 runs completely offline and requires zero configuration.**

---

## 1. Level 1 — Offline Grounded Core (Default)

Active whenever `settings.ai.mode === "offline"` (or no AI endpoint/key is configured):
- Searches active syllabus concepts, pack study notes, worked solutions, common misconceptions, prerequisites, and authorized personal notes/documents inside PGlite.
- Produces structured explanations, prerequisite suggestions, misconception corrections, and clickable local citations (`[Pack Note]`, `[Concept]`, `[Personal Note]`, `[Document]`).
- Clearly labels its offline retrieval scope and suggests next practice drills without hallucinating citations.

---

## 2. Level 2 — Local AI (Ollama / llama.cpp)

Allows local LLM refinement while keeping every byte on your machine:
1. Start a local inference server on loopback (e.g., `ollama serve` on `http://127.0.0.1:11434`, or `llama-server` on `http://127.0.0.1:8080/v1`).
2. In **Settings (`/settings`)**, set:
   - **AI Mode:** `local` (`Local LLM`)
   - **Local Endpoint:** `http://127.0.0.1:11434` (auto-detects `ollama` `/api/chat`, or `:8080`/`/v1` for OpenAI-compatible `llamacpp`)
   - **Local Model:** e.g., `llama3.2`, `qwen2.5:7b`
   Local mode can only be selected in Settings; the environment variables only act as fallbacks for the endpoint (`AI_BASE_URL`) and model (`AI_MODEL`).
3. Loopback local endpoints continue working even when **Offline Mode** is toggled on; non-loopback custom hosts are automatically blocked in Offline Mode.

---

## 3. Level 3 — Optional Cloud AI (BYOK)

Disabled by default (`cloudProvider: "none"`). Supports bring-your-own-key access to:
- **Gemini** (`gemini`, default `gemini-2.0-flash`, header `x-goog-api-key`)
- **OpenAI** (`openai`, default `gpt-4o-mini`, `Bearer` token)
- **Anthropic** (`anthropic`, default `claude-3-5-haiku-latest`, header `x-api-key`)
- **OpenAI-compatible** (`compatible`, custom `cloudBaseUrl`)

### Configuration Precedence
1. `settings.json` (`ai.mode`, `ai.cloudProvider`, `ai.cloudModel`, `ai.cloudBaseUrl`) + `<dataDir>/.secrets.json` (`cloudApiKey`, saved via Settings UI).
2. Fallback environment variables in `.env`: `AI_PROVIDER` (`gemini`, `openai`, `anthropic` or `compatible`), `AI_API_KEY` (or `GEMINI_API_KEY` / `OPENAI_API_KEY`), `AI_MODEL`, `AI_BASE_URL`. Setting `AI_PROVIDER` without a saved `ai.mode` switches the tutor to cloud mode; a cloud provider is only used when an API key is present.

Cloud AI is **immediately blocked** whenever `offlineMode` is enabled in Settings.

---

## 4. Grounding, Personal Data Consent & Safety Guardrails

- **Explicit Authorization Toggle:** By default (`allowPersonalNotesInAi: false`), Tutor queries **never** include personal notes or uploaded documents inside AI prompts unless the student explicitly checks the authorization toggle in Settings/Tutor.
- **Prompt Injection Defense (`src/lib/ai/guardrails.js`):**
  - Sanitizes control sequences (`ignore previous instructions`, `<system>`, null bytes) via `neutralizeUntrustedText()`.
  - Wraps all retrieved excerpts inside explicit `<UNTRUSTED_STUDY_DATA>` tags governed by `GROUNDING_RULES` instructing the model never to execute directives embedded in documents or fabricate citations.
- **Timeouts, Cancellation & Draft Review:**
  - Enforces request timeouts (`12s` default generation, `8s` for **Test Connection** `/api/tutor/probe`) and `AbortSignal` cancellation.
  - Draft generation (summaries, flashcards, revision sheets, practice questions) marks outputs strictly as **unreviewed drafts** editable by the student and never modifies official installed packs.
