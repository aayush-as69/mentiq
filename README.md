<div align="center">

# 🧠 Mentiq

### AI that learns how you learn

An adaptive exam-prep tutor that runs on your own computer, with no account, built around a **living learner model** — it tracks what each student knows, why they get things wrong, and what to practise next. Currently covers **Class 10 Physics (CBSE / NCERT)**.

[![CI](https://github.com/aayush-as69/mentiq/actions/workflows/ci.yml/badge.svg)](https://github.com/aayush-as69/mentiq/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![PGlite](https://img.shields.io/badge/Postgres-PGlite%20%2B%20Drizzle-336791?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38BDF8?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

</div>

---

## ✨ Features

### 🎓 Learn
- **Diagnostic test** – a short quiz that seeds the learner model across the whole syllabus
- **Adaptive practice** – the next question is chosen from mastery, difficulty calibration and known misconceptions
- **Progressive hints & feedback** – three-level hints, explanations and reasoning analysis on every answer
- **Misconception tracking** – detects *why* an answer was wrong (e.g. “forgot to convert cm → m”), not just that it was
- **Spaced repetition** – a review queue that brings back concepts right before they fade
- **Mock exams** – timed full-syllabus exams with a detailed result breakdown
- **Learner model, study plan & progress** – strengths, weak spots and a prioritised plan
- **Tutor** – ask questions in plain language; rule-based offline, AI-assisted if you add your own API key

### 👩‍🏫 Class view
- A **sample class of 42 synthetic students** (join code `10A-PHY`) shows how class analytics, common misconceptions and per-student drill-down look. You can join it from onboarding to see yourself next to them, or turn it off with `MENTIQ_SAMPLE_CLASS=false`.

### 🛠️ Content
- Browse the syllabus and question bank, and mark questions validated or not.

---

## 🏗️ Architecture

```
answer → grade → reasoning analysis → mastery update → spaced-review update
       → misconception tracking → learner-model refresh → next-question selection
```

| Layer | Location | Notes |
|---|---|---|
| **Content** | `src/content/class10-physics` | Subject → chapter → concept → subconcept → question. Add a folder to add a subject |
| **Engine** (pure, deterministic) | `src/engine` | mastery, spaced repetition, difficulty calibration, grading, misconception detection, question selection, plan, class insights |
| **Services** | `src/services` | DB orchestration: answer pipeline, learner snapshot, exams, analytics, class view, content |
| **Database** | `src/db`, `drizzle/` | Postgres via [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly), stored in `./data`; SQL migrations in `drizzle/` run on start |
| **API** | `src/app/api` | REST handlers wrapped by `lib/http.js` (local user, same-origin check, zod validation) |
| **AI layer** | `src/lib/ai` | Pluggable provider (OpenAI / Anthropic) + guardrails. Every AI feature has a deterministic fallback |
| **UI** | `src/app`, `src/components` | Next.js App Router, Tailwind CSS |

**Design principles**
- The learning engine is **pure and deterministic** – no LLM is needed for grading or mastery.
- AI only *enhances* (explanations, tutoring); the app works fully without an API key.
- Content is data, so new subjects don't require engine changes.

---

## 🚀 Run it on your computer

Mentiq runs entirely on your own computer. There are no accounts and no login, and you don't need to install a database.

**You need:** [Node.js](https://nodejs.org) 20.9 or newer (the LTS download is fine) and git.

```bash
git clone https://github.com/aayush-as69/mentiq.git
cd mentiq
npm start
```

The first `npm start` installs dependencies and builds the app, which takes a minute or two. After that it starts in seconds. Open <http://127.0.0.1:3000> and Mentiq walks you through a short setup and the diagnostic. Press **Ctrl+C** in the terminal to stop it.

`npm start` rebuilds by itself when the code has changed (for example after `git pull`).

### Your data

- Everything is stored in the `data/` folder next to `package.json`: your profile, answers, mastery and exam history. Nothing is sent anywhere unless you turn on the optional AI layer.
- To back up your progress, stop Mentiq and copy the `data/` folder.
- To start over, run `npm run reset` (it asks before deleting anything).
- Only one Mentiq can use a data folder at a time. A second copy stops with a clear message instead of corrupting it.

### Safety notes

Because there is no login, Mentiq only listens on `127.0.0.1` (this computer). It also refuses requests whose `Host` isn't localhost and writes that come from another website, so a web page you visit can't read or change your Mentiq data. If you deliberately serve it to other devices with `HOST=0.0.0.0`, anyone on that network can use it; add the address you'll use to `MENTIQ_ALLOWED_HOSTS`.

### Settings (all optional)

Copy `.env.example` to `.env` to change any of these.

| Variable | Default | Description |
|---|---|---|
| `PORT` / `HOST` | `3000` / `127.0.0.1` | Where `npm start` serves the app |
| `MENTIQ_DATA_DIR` | `./data` | Where your data is kept |
| `MENTIQ_SAMPLE_CLASS` | `true` | Set to `false` to start without the 42-student sample class (applies when the data folder is first created) |
| `MENTIQ_ALLOWED_HOSTS` | – | Extra host names allowed when serving beyond this computer |
| `AI_PROVIDER` | – | `openai` or `anthropic` |
| `AI_API_KEY` | – | Your own provider key (leave unset to stay fully offline) |
| `AI_MODEL` | – | Model name |
| `AI_BASE_URL` | – | Custom endpoint (OpenAI-compatible) |

### Scripts

| Command | What it does |
|---|---|
| `npm start` | Install if needed, build if needed, and serve on 127.0.0.1 |
| `npm run dev` | Development server with hot reload (127.0.0.1) |
| `npm run reset` | Delete the local data folder and start fresh |
| `npm test` | Unit tests for the learning engine (`node --test`) |
| `npm run smoke` | End-to-end check against a running app (`BASE=http://127.0.0.1:3000`) |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit` |
| `npm run db:generate` | After changing `src/db/schema.js`, write a new SQL migration into `drizzle/` |

---

## 📁 Project structure

```
mentiq/
├── drizzle/                 # SQL migrations, applied automatically on start
├── scripts/                 # start launcher, reset, smoke test
├── src/
│   ├── app/                 # routes: (student) learn area, teacher (class view), admin (content), api
│   ├── components/          # admin, layout, marketing, student, teacher, ui
│   ├── content/
│   │   └── class10-physics/ # concepts, misconceptions, questions (86)
│   ├── db/                  # Drizzle schema, client, seed
│   ├── engine/              # pure learning engine
│   ├── lib/                 # local user, http, origin checks, AI provider + guardrails
│   ├── proxy.js             # localhost-only Host and Origin checks
│   └── services/            # DB orchestration
├── test/                    # node:test unit tests
└── .github/workflows/       # CI
```

---

## 🗺️ Roadmap

- [ ] More subjects and classes (Chemistry, Maths, Class 9 / 11 / 12)
- [ ] Refactor remaining React-hooks lint warnings in the exam / practice / diagnostic components
- [ ] More automated tests (services, UI)
- [ ] Parent view and weekly progress reports
- [ ] Question-bank import / export for teachers

---

## 🤝 Contributing

Contributions are welcome. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before opening a pull request; CI runs all four.

## 📄 License

Released under the [MIT License](LICENSE).
