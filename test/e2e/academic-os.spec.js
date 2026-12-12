import { expect, test } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const PORT = 3109;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ROOT_DIR = process.cwd();
const SCREENSHOT_DIR = path.join(ROOT_DIR, "docs", "screenshots");

let serverProc = null;
let tmpDataDir = null;

async function waitForHealth(timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Timed out waiting for mentiq production server /api/health");
}

function startServer(dataDir) {
  const nextBin = path.join(ROOT_DIR, "node_modules", "next", "dist", "bin", "next");
  return spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: "production",
      MENTIQ_DATA_DIR: dataDir,
      MENTIQ_SAMPLE_CLASS: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function stopServer() {
  if (!serverProc) return;
  serverProc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 800));
  if (!serverProc.killed) {
    try {
      serverProc.kill("SIGKILL");
    } catch {}
  }
  serverProc = null;
}

test.beforeAll(async () => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  tmpDataDir = mkdtempSync(path.join(os.tmpdir(), "mentiq-e2e-"));
  serverProc = startServer(tmpDataDir);
  await waitForHealth(60_000);
});

test.afterAll(async () => {
  await stopServer();
  if (tmpDataDir) rmSync(tmpDataDir, { recursive: true, force: true });
});

test("Complete 20-journey Academic OS verification across onboarding, Concept Atlas, Practice, Mistakes, Revision, Exams, Planner, Knowledge, Studio, Backup/Restore & Offline Tutor", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  // Journey 1 & 2: Launch without an account -> go to /onboarding & configure profile + install Data Structures
  await page.goto(`${BASE_URL}/`);
  await expect(page.getByRole("link", { name: /Set up workspace/i }).first()).toBeVisible();
  await page.getByRole("link", { name: /Set up workspace/i }).first().click();
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByRole("button", { name: "University / College" })).toBeVisible();

  // Select B.Tech Data Structures pack cleanly
  const dsPackBtn = page.getByRole("button", { name: /Data Structures/i }).first();
  if ((await dsPackBtn.getAttribute("aria-pressed")) !== "true") {
    await dsPackBtn.click();
  }
  await page.getByRole("button", { name: "Open workspace" }).click();
  await page.waitForURL(/\/(dashboard|diagnostic)/, { timeout: 20_000 });

  // Verify Today Dashboard
  await page.goto(`${BASE_URL}/dashboard`);
  await expect(page.getByRole("heading", { name: /Today · Data Structures/i })).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "today.png"), fullPage: false });

  // Journey 3: Install Class 10 Physics via Library pack detail page so two subjects coexist
  await page.goto(`${BASE_URL}/library/class10-physics`);
  const installBtn = page.getByRole("button", { name: /Install pack/i });
  if (await installBtn.isVisible().catch(() => false)) {
    await installBtn.click();
    await expect(page.getByRole("link", { name: "Open Subject Workspace" })).toBeVisible({ timeout: 25_000 });
  }

  // Ensure Data Structures is the active subject for DS testing
  await page.goto(`${BASE_URL}/subjects`);
  await expect(page.locator("main").getByText(/Data Structures/i).first()).toBeVisible();
  await expect(page.getByLabel("Active subject")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Active subject").selectOption({ label: "Data Structures" });
  await page.waitForTimeout(600);

  // Journey 4: Complete diagnostic cleanly (answer 12 questions + Finish now)
  await page.goto(`${BASE_URL}/diagnostic`);
  if (await page.getByRole("button", { name: /Next/i }).isVisible().catch(() => false)) {
    for (let i = 0; i < 15; i += 1) {
      const finishNow = page.getByRole("button", { name: "Finish now" });
      if (await finishNow.isVisible().catch(() => false)) {
        await finishNow.click();
        break;
      }
      const firstRadio = page.locator('[role="radio"]').first();
      const firstCheck = page.locator('[role="checkbox"]').first();
      const moveDown = page.locator('button[aria-label$="down"]').first();
      const matchSelect = page.locator('main select[aria-label^="Match for "]');
      const textbox = page.locator("main input[inputmode='decimal'], main textarea:not([id$='-reasoning'])").first();
      if (await firstRadio.isVisible().catch(() => false)) {
        await firstRadio.click();
      } else if (await firstCheck.isVisible().catch(() => false)) {
        await firstCheck.click();
      } else if (await moveDown.isVisible().catch(() => false)) {
        await moveDown.click();
      } else if ((await matchSelect.count()) > 0) {
        for (let k = 0; k < (await matchSelect.count()); k += 1) {
          await matchSelect.nth(k).selectOption({ index: 1 });
        }
      } else if (await textbox.isVisible().catch(() => false)) {
        await textbox.fill("1");
      }
      await page.getByRole("button", { name: /Next|Finish diagnostic/i }).click();
    }
    await expect(page.getByRole("heading", { name: "Your initial learner model" })).toBeVisible({ timeout: 25_000 });
  }

  // Journey 5: Interactive Concept Atlas + Accessible List view toggle
  await page.goto(`${BASE_URL}/concepts`);
  await expect(page.getByText(/Recommended path/i).first()).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "concept-atlas.png"), fullPage: false });
  await page.getByRole("button", { name: "Accessible list" }).click();
  await page.getByRole("button", { name: "Graph view" }).click();

  // Journey 6: Read topic study notes & toggle split-screen workspace
  await page.getByRole("link", { name: /Open topic workspace/i }).click();
  await expect(page).toHaveURL(/\/topics\//);
  const splitBtn = page.getByRole("button", { name: /Notes \+ Scratchpad/i });
  if (await splitBtn.isVisible().catch(() => false)) {
    await splitBtn.click();
  }

  // Interactive DSA Toolkit (Phase 5)
  await page.goto(`${BASE_URL}/toolkit?module=sorting`);
  await expect(page.getByRole("heading", { name: /Sorting Visualizer/i })).toBeVisible();
  await page.getByRole("button", { name: /Step forward/i }).click();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "toolkit.png"), fullPage: false });

  // Journey 7 & 8: Adaptive Practice + Mistake Notebook review
  await page.goto(`${BASE_URL}/practice`);
  await expect(page.getByRole("heading", { name: /Practice session/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip question" })).toBeVisible({ timeout: 15_000 });
  const radioOpts = page.locator('[role="radio"]');
  const checkOpts = page.locator('[role="checkbox"]');
  const moveDownBtn = page.locator('button[aria-label$="down"]').first();
  const matchSel = page.locator('main select[aria-label^="Match for "]');
  if ((await radioOpts.count()) > 0) {
    await radioOpts.first().click();
  } else if ((await checkOpts.count()) > 0) {
    await checkOpts.first().click();
  } else if (await moveDownBtn.isVisible().catch(() => false)) {
    await moveDownBtn.click();
  } else if ((await matchSel.count()) > 0) {
    for (let k = 0; k < (await matchSel.count()); k += 1) {
      await matchSel.nth(k).selectOption({ index: 1 });
    }
  } else {
    const inp = page.locator("main input[inputmode='decimal'], main textarea:not([id$='-reasoning'])").first();
    await inp.fill("42");
  }
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText(/Learner model updated/i).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "practice.png"), fullPage: false });

  await page.goto(`${BASE_URL}/mistakes`);
  await expect(page.getByRole("heading", { name: /Unresolved errors/i })).toBeVisible();
  const addRevBtn = page.getByRole("button", { name: /\+ Add to Revision Deck/i }).first();
  if (await addRevBtn.isVisible().catch(() => false)) {
    await addRevBtn.click();
  }

  // Journey 9: Revision Studio FSRS review
  await page.goto(`${BASE_URL}/reviews`);
  await expect(page.getByRole("heading", { name: /Active recall & spaced repetition/i })).toBeVisible();
  const showAnsBtn = page.getByRole("button", { name: "Show answer" });
  if (await showAnsBtn.isVisible().catch(() => false)) {
    await showAnsBtn.click();
    await page.getByRole("button", { name: /Good/i }).click();
  }

  // Journey 10 & 11: Timed Mock Exam -> mid-exam reload recovery -> Submit -> Results report
  await page.goto(`${BASE_URL}/exam`);
  await page.getByRole("button", { name: /Start standard mock exam|Resume active exam/i }).click();
  await page.waitForURL(/\/exam\/\d+/, { timeout: 20_000 });
  const firstExamOpt = page.locator('[role="radio"]').first();
  if (await firstExamOpt.isVisible().catch(() => false)) await firstExamOpt.click();
  await page.getByRole("button", { name: /Next/i }).click();
  await page.reload();
  await expect(page.locator("[role='timer']")).toBeVisible();
  await page.getByRole("button", { name: "Submit exam" }).click();
  await page.getByRole("button", { name: "Submit now" }).click();
  await page.waitForURL(/\/exam\/results\/\d+/, { timeout: 25_000 });
  await expect(page.getByText(/Unit-wise performance/i).first()).toBeVisible();
  await expect(page.getByText(/Evidence-based readiness/i).first()).toBeVisible();

  // Planner + Focus Mode smoke check
  await page.goto(`${BASE_URL}/plan`);
  await expect(page.getByRole("heading", { name: /Schedule, deadlines & study plan/i })).toBeVisible();
  await page.locator('input[placeholder*="Mid-Sem"]').fill("Final DS Viva");
  await page.getByRole("button", { name: "Add to schedule" }).click();
  await expect(page.getByText("Final DS Viva").first()).toBeVisible();

  // Journey 12 & 13: Create personal Markdown note + import searchable TXT document
  await page.goto(`${BASE_URL}/notes`);
  await page.locator('input[name="title"]').first().fill("E2E Graph Revision Note");
  await page.locator('textarea[name="body"]').first().fill("## Traversal Notes\n- Check [[Binary Search Trees]]\n- Complexity $O(V+E)$");
  await page.getByRole("button", { name: "Save to Knowledge" }).click();
  await expect(page.getByText(/E2E Graph Revision Note/i).first()).toBeVisible();

  const tmpUpload = path.join(tmpDataDir, "handout-e2e.txt");
  writeFileSync(tmpUpload, "E2E Handout searchable token dijkstra42 for universal search test.", "utf8");
  await page.getByRole("tab", { name: "Import file" }).click();
  await page.locator('input[type="file"][name="file"]').setInputFiles(tmpUpload);
  await page.getByRole("button", { name: "Save to Knowledge" }).click();
  await expect(page.getByText(/handout-e2e\.txt/i).first()).toBeVisible({ timeout: 15_000 });

  // Journey 14: Search across personal & pack resources
  await page.goto(`${BASE_URL}/search?q=dijkstra42`);
  await expect(page.getByText(/handout-e2e\.txt/i).first()).toBeVisible();

  // Journey 15: Switch subjects & confirm isolation
  await page.getByLabel("Active subject").selectOption({ label: "Physics" });
  await page.waitForTimeout(800);
  await page.goto(`${BASE_URL}/mistakes`);
  await expect(page.locator("body")).not.toContainText("Topological Sort");

  // Journey 19: Pack Studio author -> Export .mentiqpack -> Import from file in Library
  await page.goto(`${BASE_URL}/studio`);
  await page.locator('input[placeholder*="New subject"]').fill("Algorithms Lab");
  await page.getByRole("button", { name: /\+ Blank/i }).click();
  await expect(page.getByText(/Algorithms Lab/i).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "studio.png"), fullPage: false });

  // Generate sealed Ed25519 signing identity in Pack Studio -> Download signed .mentiqpack
  await page.getByRole("tab", { name: /7\. Validate & Export/i }).click();
  await page.getByRole("button", { name: /Generate author keypair/i }).click();
  await expect(page.getByRole("link", { name: /Download signed/i })).toBeVisible({ timeout: 10_000 });

  // Download exported .mentiqpack via Playwright download event and re-import as shared archive
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export .mentiqpack" }).click();
  const download = await downloadPromise;
  const exportedZipPath = path.join(tmpDataDir, download.suggestedFilename());
  await download.saveAs(exportedZipPath);

  await page.goto(`${BASE_URL}/library`);
  await page.locator('input[type="file"][name="file"]').setInputFiles(exportedZipPath);
  await page.getByRole("button", { name: "Install from file" }).click();
  await expect(page.locator("main").getByText(/Algorithms Lab/i).first()).toBeVisible({ timeout: 15_000 });

  // Journey 17, 18 & 20: Settings, Backup -> Post-backup mutation -> Restore Backup -> Strict Offline Mode -> Offline Tutor
  await page.goto(`${BASE_URL}/settings`);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "settings.png"), fullPage: false });
  await page.getByRole("button", { name: "Create backup snapshot" }).click();
  await expect(page.getByText(/Verified/i).first()).toBeVisible({ timeout: 15_000 });

  // Mutate after backup
  await page.goto(`${BASE_URL}/notes`);
  await page.locator('input[name="title"]').first().fill("Temporary Post Backup Note");
  await page.locator('textarea[name="body"]').first().fill("Should vanish after restore.");
  await page.getByRole("button", { name: "Save to Knowledge" }).click();
  await expect(page.getByText(/Temporary Post Backup Note/i).first()).toBeVisible();

  // Restore snapshot & confirm post-backup note vanished
  await page.goto(`${BASE_URL}/settings`);
  await page.getByRole("button", { name: "Preview restore" }).first().click();
  await page.getByRole("button", { name: "Confirm full workspace restore" }).click();
  await expect(page.getByText(/Workspace restored cleanly/i)).toBeVisible({ timeout: 25_000 });

  // Toggle Strict Offline Mode & ask Level 1 Offline Tutor
  await page.getByRole("button", { name: /Strict Offline Mode/i }).click();
  await expect(page.getByText(/Strict Offline Mode: ON/i)).toBeVisible();

  await page.goto(`${BASE_URL}/tutor`);
  await page.locator("#tutor-input").fill("What should I study today?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/Offline Core/i).first()).toBeVisible({ timeout: 15_000 });

  // Release 2-4 Journeys: 10 official packs + Transparency Log + SQL + Boolean Circuits + OS Timelines + CIDR/Routing + Numerical Plotter
  await page.goto(`${BASE_URL}/library`);
  await expect(page.locator("main").getByRole("link", { name: "Database Management Systems" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Operating Systems" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Discrete Mathematics" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Computer Networks" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Compiler Design" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Engineering Mathematics" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Computer Organisation & Architecture" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Class 12 Physics (CBSE / NCERT)" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Signals & Systems" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Class 12 Chemistry (CBSE / NCERT)" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Control Systems" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Class 12 Mathematics (CBSE / NCERT)" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Machine Learning Foundations" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Class 12 Biology (CBSE / NCERT)" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Digital Signal Processing" }).first()).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Cloud & Distributed Systems" }).first()).toBeVisible();
  await expect(page.getByText(/Transparency Log Verified/i)).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "library.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=sql`);
  await expect(page.getByRole("heading", { name: /SQL Query Practice Sandbox/i })).toBeVisible();
  await page.getByRole("button", { name: /Run query/i }).click();
  await expect(page.getByText(/Diya Nair/i).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "sql-sandbox.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=boolean`);
  await expect(page.getByRole("heading", { name: /Boolean Algebra, K-Map & Logic Circuit Lab/i })).toBeVisible();
  await page.getByRole("button", { name: "3-Var Majority" }).click();
  await expect(page.getByText(/F\(A, B, C\)/)).toBeVisible();
  await page.getByRole("button", { name: "Full Adder" }).click();
  await page.getByRole("button", { name: "B = 0" }).last().click();
  await expect(page.locator("svg[aria-label*='Full Adder']")).toBeVisible();
  await expect(page.locator("svg[aria-label*='timing diagram']")).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "boolean-kmap.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=os`);
  await expect(page.getByRole("heading", { name: /CPU Scheduling & Gantt Timeline/i })).toBeVisible();
  await page.getByRole("button", { name: "Round Robin" }).click();
  await expect(page.getByText(/Avg WT:/i)).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "os-timelines.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=network`);
  await expect(page.getByRole("heading", { name: /IPv4 CIDR Subnetting/i })).toBeVisible();
  await expect(page.getByText("192.168.10.64/26").first()).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "subnet-lab.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=numerical`);
  await expect(page.getByRole("heading", { name: /Numerical Root Finding/i })).toBeVisible();
  await page.getByRole("button", { name: "Newton-Raphson" }).click();
  await expect(page.getByText(/Root ≈/i).first()).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "numerical-plotter.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=signals`);
  await expect(page.getByRole("heading", { name: /Multi-Tone Waveform & DFT Spectrum Analyzer/i })).toBeVisible();
  await page.getByRole("button", { name: "2nd-Order RLC Resonant" }).click();
  await expect(page.getByText(/-40 dB\/decade/i)).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "signals-bode.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=stem`);
  await expect(page.getByRole("heading", { name: /2nd-Order Step Response & Routh-Hurwitz Stability/i })).toBeVisible();
  await expect(page.getByText(/Closed-Loop PID Controller Tuner/i)).toBeVisible();
  await expect(page.getByText("4 Fe + 3 O2 -> 2 Fe2O3")).toBeVisible();
  await expect(page.getByText(/98\.07 g\/mol/)).toBeVisible();
  await expect(page.getByText(/Phenotypic Ratio 3:1/i)).toBeVisible();
  await expect(page.getByText(/109\.5°/)).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "stem-lab.png"), fullPage: false });

  await page.goto(`${BASE_URL}/toolkit?module=ml`);
  await expect(page.getByRole("heading", { name: /Gradient Descent & Ridge L₂ Regression Lab/i })).toBeVisible();
  await expect(page.getByText(/Final MSE:/i)).toBeVisible();
  await expect(page.getByText(/F₁ Score:/i)).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "ml-lab.png"), fullPage: false });

  // Journey 16: Full process restart persistence check
  await stopServer();
  serverProc = startServer(tmpDataDir);
  await waitForHealth(60_000);
  await page.goto(`${BASE_URL}/notes`);
  await expect(page.getByText(/E2E Graph Revision Note/i).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Temporary Post Backup Note");

  expect(pageErrors).toEqual([]);
});
