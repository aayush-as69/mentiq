// The page anyone sees when they open Mentiq on a host that isn't their own computer, such as the
// public Vercel address. Mentiq keeps every learner's data on their own machine, so a hosted copy can't
// serve the app; this page explains what Mentiq is and how to run it instead. It is plain HTML with no
// scripts and no data from the app, so showing it to any host gives nothing away.

const REPO = "https://github.com/aayush-as69/mentiq";

const FEATURES = [
  ["Study packs for your course", "Pick what you study, like B.Tech CSE or Class 10, and install the subjects that fit: topics, practice questions, common mistakes, a mock exam, short notes and links to free material."],
  ["Your own notes, files and links", "Keep your college or school notes next to the packs. Add PDFs, photos of handwritten pages and links, file them by subject and topic, and search everything at once."],
  ["Practice that adapts to you", "A short check-up, then questions chosen from what you know and the mistakes you make, with hints, spaced reviews, a study plan and timed mock exams."],
  ["Private and offline", "No account and no login. Everything stays in a folder on your computer and works without the internet. An AI tutor is optional, with your own key."],
];

export const LANDING_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mentiq: a study app that runs on your own computer</title>
<meta name="description" content="Install study packs for your course, keep your own notes and files, and practise with an adaptive tutor. Free, offline, no login.">
<style>
  :root { color-scheme: light; --ink: #0f172a; --muted: #475569; --line: #e2e8f0; --brand: #4f46e5; --soft: #eef2ff; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--ink); background: #f8fafc; }
  main { max-width: 880px; margin: 0 auto; padding: 56px 20px 72px; }
  .brand { font-weight: 700; font-size: 20px; letter-spacing: -0.01em; }
  .brand span { color: var(--brand); }
  h1 { font-size: clamp(32px, 5vw, 46px); line-height: 1.1; letter-spacing: -0.02em; margin: 28px 0 14px; }
  .lead { font-size: 19px; color: var(--muted); max-width: 640px; margin: 0; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 28px 0 8px; }
  .button { display: inline-block; padding: 12px 20px; border-radius: 12px; font-weight: 600; text-decoration: none; }
  .primary { background: var(--brand); color: #fff; }
  .secondary { background: #fff; color: var(--ink); border: 1px solid #cbd5e1; }
  .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); margin: 44px 0; }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 20px; }
  .card h2 { font-size: 17px; margin: 0 0 6px; }
  .card p { margin: 0; color: var(--muted); font-size: 15px; }
  h2.section { font-size: 24px; letter-spacing: -0.01em; margin: 8px 0 12px; }
  ol { padding-left: 22px; color: var(--muted); }
  ol li { margin: 6px 0; }
  pre { background: #0f172a; color: #e2e8f0; padding: 18px 20px; border-radius: 14px; overflow-x: auto; font: 14px/1.7 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .note { background: var(--soft); border-radius: 14px; padding: 14px 18px; color: #3730a3; font-size: 15px; }
  a { color: var(--brand); }
  footer { margin-top: 48px; color: #64748b; font-size: 14px; }
</style>
</head>
<body>
<main>
  <div class="brand">Ment<span>iq</span></div>
  <h1>A study app that runs on your own computer</h1>
  <p class="lead">Install study packs for your course, keep your own notes and files next to them, and practise with a tutor that learns how you learn. Free, offline, and no login.</p>
  <div class="actions">
    <a class="button primary" href="${REPO}#quick-start-one-command-local-startup">How to run it</a>
    <a class="button secondary" href="${REPO}">View the code on GitHub</a>
  </div>

  <div class="grid">
${FEATURES.map(([title, body]) => `    <div class="card"><h2>${title}</h2><p>${body}</p></div>`).join("\n")}
  </div>

  <h2 class="section">Run it in three steps</h2>
  <ol>
    <li>Install <a href="https://nodejs.org">Node.js</a> 20.9 or newer (the LTS download is fine) and <a href="https://git-scm.com">git</a>.</li>
    <li>Open a terminal and run:</li>
  </ol>
<pre><code>git clone ${REPO}.git
cd mentiq
npm start</code></pre>
  <ol start="3">
    <li>Open <code>http://127.0.0.1:3000</code>, say what you study, pick your packs and take the short check-up.</li>
  </ol>
  <p class="note">The first start installs and builds the app, which takes a minute or two. After that it starts in seconds. Your data stays in the <code>data</code> folder inside <code>mentiq</code>.</p>

  <footer>Mentiq is open source under the MIT licence. This page is shown because Mentiq only runs the app for the computer it is installed on.</footer>
</main>
</body>
</html>
`;

export const LANDING_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
