/* Runs in the shell (local pages) and in the dashboard webview (the website).
   window.btDesktop tells the web app it runs inside the BerryTwin desktop app.
   window.btDev (local pages only) gives the developer tools API access and file saving. */
const { contextBridge, ipcRenderer } = require("electron");
const info = ipcRenderer.sendSync("bt:info");
contextBridge.exposeInMainWorld("btDesktop", {
  version: info.version,
  platform: "desktop",
  os: info.platform,
  apiBase: "",
  installUpdate: i => ipcRenderer.invoke("bt:installUpdate", { latest: i.latest, url: i.url, sha256: i.sha256, notes: i.notes }),
  checkUpdate: () => ipcRenderer.invoke("bt:checkUpdate"),
  setTheme: mode => ipcRenderer.send("bt:theme", mode)
});
if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("btDev", {
    info,
    request: opts => ipcRenderer.invoke("bt:request", opts),
    saveFile: (name, data) => ipcRenderer.invoke("bt:saveFile", { name, data }),
    scanAll: on => ipcRenderer.invoke("bt:scanAll", on),
    openExternal: url => ipcRenderer.invoke("bt:openExternal", url),
    onNav: cb => ipcRenderer.on("bt:nav", (_e, what, arg) => cb(what, arg))
  });
}
