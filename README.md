<div align="center">

# 🧠 Mentiq

### AI that learns how you learn

A study app that runs on your own computer, with no account. Install **study packs** for what you study (a B.Tech CSE student picks Data Structures, a Class 10 student picks Physics), keep **your own college or school notes, files and links** next to them, and practise with an adaptive tutor built around a **living learner model** that tracks what you know, why you get things wrong, and what to practise next.

Comes with two packs: **Data Structures (B.Tech CSE, year 2)** and **Class 10 Physics (CBSE / NCERT)**. Anyone can write more.

[![CI](https://github.com/aayush-as69/mentiq/actions/workflows/ci.yml/badge.svg)](https://github.com/aayush-as69/mentiq/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![PGlite](https://img.shields.io/badge/Postgres-PGlite%20%2B%20Drizzle-336791?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38BDF8?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

</div>

---

## ✨ Features

### 📚 Library and My notes
- **Study packs** – one JSON file per subject: topics, practice questions, common mistakes, a mock exam, short notes and links to free material. Pick packs when you set up, add more in the Library, switch between subjects from the top bar
- **Get packs three ways** – the ones bundled with Mentiq (no internet needed), the online catalogue (only when you press the button; set `MENTIQ_CATALOG_URL=off` to turn it off), or a `.json` file from a friend or teacher. Export any installed pack to share it
- **My notes** – write notes (simple Markdown), add files (PDFs, photos of handwritten notes, slides; up to 25 MB each) and save links. File them under a subject and topic, tag them, and search across your notes and your packs at once
- **Topic pages** – each topic joins the pack's notes and links, your own notes for it, your progress, and a button to practise it. Notes pages print cleanly

### 🎓 Learn
- **Check-up** – a short quiz per subject that seeds the learner model across its syllabus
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
| **Packs** | `packs/`, `src/packs` | One JSON file per subject, checked by `src/packs/schema.js` before anything reaches the database. `packs/catalog.json` lists them with checksums |
| **My notes** | `src/services/notes.js` | Your notes, files and links. Files live in `data/files/` under random names |
| **Engine** (pure, deterministic) | `src/engine` | mastery, spaced repetition, difficulty calibration, grading, misconception detection, question selection, plan, class insights |
| **Services** | `src/services` | DB orchestration: answer pipeline, learner snapshot, exams, analytics, class view, content |
| **Database** | `src/db`, `drizzle/` | Postgres via [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly), stored in `./data`; SQL migrations in `drizzle/` run on start |
| **API** | `src/app/api` | REST handlers wrapped by `lib/http.js` (local user, same-origin check, zod validation) |
| **AI layer** | `src/lib/ai` | Pluggable provider (OpenAI / Anthropic) + guardrails. Every AI feature has a deterministic fallback |
| **UI** | `src/app`, `src/components` | Next.js App Router, Tailwind CSS |

**Design principles**
- The learning engine is **pure and deterministic** – no LLM is needed for grading or mastery.
- AI only *enhances* (explanations, tutoring); the app works fully without an API key.
- Content is data, so new subjects are a pack file, not code.

---

## 🚀 Run it on your computer

Mentiq runs entirely on your own computer. There are no accounts and no login, and you don't need to install a database.

**You need:** [Node.js](https://nodejs.org) 20.9 or newer (the LTS download is fine) and git.

```bash
git clone https://github.com/aayush-as69/mentiq.git
cd mentiq
npm start
```

The first `npm start` installs dependencies and builds the app, which takes a minute or two. After that it starts in seconds. Open <http://127.0.0.1:3000>, say what you study, pick your packs, and take a short check-up. Press **Ctrl+C** in the terminal to stop it.

`npm start` rebuilds by itself when the code has changed (for example after `git pull`).

### Your data

- Everything is stored in the `data/` folder next to `package.json`: your profile, installed packs, answers, mastery, exam history, and the notes and files you add. Nothing is sent anywhere unless you turn on the optional AI layer or press the button to look at the online pack catalogue.
- Removing a pack deletes your progress in it but keeps your own notes and files.
- To back up your progress, stop Mentiq and copy the `data/` folder.
- To start over, run `npm run reset` (it asks before deleting anything).
- Only one Mentiq can use a data folder at a time. A second copy stops with a clear message instead of corrupting it.

### Safety notes

Because there is no login, Mentiq only listens on `127.0.0.1` (this computer). It also refuses requests whose `Host` isn't localhost and writes that come from another website, so a web page you visit can't read or change your Mentiq data. If you deliberately serve it to other devices with `HOST=0.0.0.0`, anyone on that network can use it; add the address you'll use to `MENTIQ_ALLOWED_HOSTS`.

Opened on any other host, such as a public deployment, Mentiq shows a static page about the app and how to run it, and serves none of the app, its API or its data.

### Settings (all optional)

Copy `.env.example` to `.env` to change any of these.

| Variable | Default | Description |
|---|---|---|
| `PORT` / `HOST` | `3000` / `127.0.0.1` | Where `npm start` serves the app |
| `MENTIQ_DATA_DIR` | `./data` | Where your data is kept |
| `MENTIQ_SAMPLE_CLASS` | `true` | Set to `false` to install Class 10 Physics without the 42-student sample class |
| `MENTIQ_CATALOG_URL` | this repo's `packs/catalog.json` | Where the Library's online catalogue comes from (https only). `off` turns the catalogue off |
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
| `npm test` | Unit tests for the learning engine, the pack format and the notes renderer (`node --test`) |
| `npm run packs` | Check every pack in `packs/` and rewrite `packs/catalog.json` (`-- --check` only checks) |
| `npm run smoke` | End-to-end check against a running app (`BASE=http://127.0.0.1:3000`) |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit` |
| `npm run db:generate` | After changing `src/db/schema.js`, write a new SQL migration into `drizzle/` |

---

## 📁 Project structure

```
mentiq/
├── drizzle/                 # SQL migrations, applied automatically on start
├── packs/                   # bundled study packs + catalog.json
├── scripts/                 # start launcher, reset, smoke test, pack catalogue builder
├── src/
│   ├── app/                 # routes: (student) learn area, (shelf) library, notes, topics; teacher, admin, api
│   ├── components/          # admin, layout, marketing, student, teacher, ui
│   ├── db/                  # Drizzle schema, client, seed
│   ├── engine/              # pure learning engine
│   ├── lib/                 # local user, http, origin checks, Markdown, AI provider + guardrails
│   ├── packs/               # pack format, checks and installer
│   ├── proxy.js             # localhost-only Host and Origin checks
│   └── services/            # DB orchestration
├── test/                    # node:test unit tests
└── .github/workflows/       # CI
```

---

## 🗺️ Roadmap

- [ ] More packs (DBMS, Operating Systems, Maths, Class 9 / 11 / 12), and updating a pack while keeping progress
- [ ] Refactor remaining React-hooks lint warnings in the exam / practice / diagnostic components
- [ ] More automated tests (services, UI)
- [ ] Parent view and weekly progress reports
- [ ] Text search inside PDFs you add to My notes

---

## 🤝 Contributing

Contributions are welcome, and a new study pack is the easiest one: copy a file in `packs/`, change it, and run `npm run packs` to check it and update the catalogue. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before opening a pull request; CI runs them and checks the catalogue.

## 📄 License

Released under the [MIT License](LICENSE).
