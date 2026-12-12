const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mentiqDesktop", {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke("mentiq:version"),
  getDataDir: () => ipcRenderer.invoke("mentiq:dataDir"),
  openDataFolder: () => ipcRenderer.invoke("mentiq:openDataFolder"),
  pickPackFile: () => ipcRenderer.invoke("mentiq:pickPackFile"),
  notify: (title, body) => ipcRenderer.invoke("mentiq:notify", { title, body }),
  onPackImported: (cb) => {
    const handler = (_evt, payload) => cb(payload);
    ipcRenderer.on("mentiq:pack-imported", handler);
    return () => ipcRenderer.removeListener("mentiq:pack-imported", handler);
  },
});
