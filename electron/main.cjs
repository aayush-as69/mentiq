const { app, BrowserWindow, Notification, dialog, ipcMain, safeStorage, shell } = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { classifyNavigationUrl, findFreePort, findPackArg } = require("./helpers.cjs");

const ROOT_DIR = app.isPackaged ? path.resolve(app.getAppPath()) : path.resolve(__dirname, "..");

let mainWindow = null;
let serverProc = null;
let serverOrigin = "";
let pendingPackPath = findPackArg(process.argv.slice(1));
let quitting = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function getDesktopDataDir() {
  if (process.env.MENTIQ_DATA_DIR) return path.resolve(process.env.MENTIQ_DATA_DIR);
  return path.join(app.getPath("userData"), "mentiq-data");
}

async function waitForHealth(origin, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${origin}/api/health`);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("mentiq local server timed out during desktop startup.");
}

function getDesktopKeychainMaster(dataDir) {
  try {
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) return "";
    const keyFile = path.join(dataDir, ".keychain-master.bin");
    if (fs.existsSync(keyFile)) {
      const cipherBuf = fs.readFileSync(keyFile);
      return safeStorage.decryptString(cipherBuf);
    }
    const masterHex = crypto.randomBytes(32).toString("hex");
    const encrypted = safeStorage.encryptString(masterHex);
    fs.writeFileSync(keyFile, encrypted, { mode: 0o600 });
    return masterHex;
  } catch {
    return "";
  }
}

async function startEmbeddedServer() {
  const port = await findFreePort("127.0.0.1");
  const origin = `http://127.0.0.1:${port}`;
  const dataDir = getDesktopDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  const keychainMaster = getDesktopKeychainMaster(dataDir);

  const nextBin = path.join(ROOT_DIR, "node_modules", "next", "dist", "bin", "next");
  const isDev = !app.isPackaged && !fs.existsSync(path.join(ROOT_DIR, ".next", "BUILD_ID"));
  const cmd = isDev ? "dev" : "start";

  // ELECTRON_RUN_AS_NODE=1 executes Next.js using Electron's embedded Node runtime (no system Node required).
  serverProc = spawn(process.execPath, [nextBin, cmd, "-H", "127.0.0.1", "-p", String(port)], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: isDev ? "development" : "production",
      MENTIQ_USE_APPDATA: "1",
      MENTIQ_DATA_DIR: dataDir,
      MENTIQ_ELECTRON: "1",
      ...(keychainMaster ? { MENTIQ_KEYCHAIN_MASTER: keychainMaster } : {}),
      PORT: String(port),
      HOST: "127.0.0.1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  serverProc.on("exit", (code) => {
    serverProc = null;
    if (!quitting && code !== 0 && mainWindow) {
      dialog.showErrorBox("mentiq server stopped", `Local database process exited unexpectedly (code ${code}).`);
      app.quit();
    }
  });

  await waitForHealth(origin);
  serverOrigin = origin;
  return origin;
}

async function importPackFromFilePath(filePath) {
  if (!serverOrigin || !filePath || !fs.existsSync(filePath)) return;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > 15 * 1024 * 1024) {
      dialog.showErrorBox("Pack too large", "Selected study pack exceeds the 15 MB safety limit.");
      return;
    }
    const bytes = fs.readFileSync(filePath);
    const form = new FormData();
    form.set("file", new Blob([bytes], { type: "application/octet-stream" }), path.basename(filePath));
    const res = await fetch(`${serverOrigin}/api/packs/import`, {
      method: "POST",
      headers: { Origin: serverOrigin, Referer: `${serverOrigin}/library` },
      body: form,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      dialog.showErrorBox("Study pack import failed", body.error || "Invalid or unsafe study pack archive.");
      return;
    }
    if (mainWindow) {
      mainWindow.webContents.send("mentiq:pack-imported", body);
      await mainWindow.loadURL(`${serverOrigin}/library`);
      mainWindow.focus();
    }
  } catch (err) {
    dialog.showErrorBox("Study pack import error", err?.message || "Failed importing pack.");
  }
}

function createWindow(origin) {
  const iconPng = path.join(__dirname, "icon.png");
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "mentiq — Academic Operating System",
    backgroundColor: "#F5F3ED",
    icon: fs.existsSync(iconPng) ? iconPng : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const decision = classifyNavigationUrl(url, serverOrigin);
    if (decision.action === "open-external") shell.openExternal(decision.url).catch(() => {});
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const decision = classifyNavigationUrl(url, serverOrigin);
    if (decision.action !== "allow-internal") {
      event.preventDefault();
      if (decision.action === "open-external") shell.openExternal(decision.url).catch(() => {});
    }
  });

  mainWindow.loadURL(origin);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.on("open-file", (event, filePath) => {
  event.preventDefault();
  if (serverOrigin) importPackFromFilePath(filePath);
  else pendingPackPath = filePath;
});

app.on("second-instance", (_event, argv) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
  const file = findPackArg(argv);
  if (file) importPackFromFilePath(file);
});

app.whenReady().then(async () => {
  ipcMain.handle("mentiq:version", () => app.getVersion());
  ipcMain.handle("mentiq:dataDir", () => getDesktopDataDir());
  ipcMain.handle("mentiq:openDataFolder", async () => {
    const dir = getDesktopDataDir();
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });
  ipcMain.handle("mentiq:pickPackFile", async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: "Select Mentiq Study Pack",
      properties: ["openFile"],
      filters: [{ name: "Mentiq Study Packs", extensions: ["mentiqpack", "json"] }],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    await importPackFromFilePath(res.filePaths[0]);
    return { canceled: false, filePath: res.filePaths[0] };
  });
  ipcMain.handle("mentiq:notify", (_evt, { title, body }) => {
    if (Notification.isSupported()) {
      new Notification({ title: String(title || "mentiq"), body: String(body || "") }).show();
      return { ok: true };
    }
    return { ok: false };
  });

  try {
    const origin = await startEmbeddedServer();
    createWindow(origin);
    if (pendingPackPath) {
      const target = pendingPackPath;
      pendingPackPath = null;
      await importPackFromFilePath(target);
    }
  } catch (err) {
    dialog.showErrorBox("Failed to launch mentiq", err?.message || "Startup error.");
    app.quit();
  }
});

app.on("before-quit", async () => {
  quitting = true;
  if (serverProc) {
    try {
      serverProc.kill("SIGTERM");
    } catch {}
    await new Promise((r) => setTimeout(r, 750));
    if (serverProc && !serverProc.killed) {
      try {
        serverProc.kill("SIGKILL");
      } catch {}
    }
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
