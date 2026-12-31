/* BerryTwin for Windows and macOS.

   The window is a small local shell (ui/shell.html, bundled, works offline) with three
   sections:
     * Dashboard — the live owner app (https://berrytwin.netlify.app/application/) in a <webview>,
       so every website deploy is an instant update to those screens;
     * Developer tools — local pages to manage and test berries over Bluetooth and USB
       (devices, BLE console, live sensors, config, hotspot, log, firmware/OTA, USB
       flashing, serial monitor, trip simulator, API tester);
     * Help — first-run walkthrough and the setup video.

   The installer itself is updated over the air too: on start and every 6 hours the app
   asks /api/app/latest, and when a newer installer is published in the admin portal it
   downloads it, checks its SHA-256 against the published value, and only then runs it.

   Bluetooth (pairing, OTA) and USB serial (flashing, serial monitor) come from Chromium's
   Web Bluetooth and Web Serial; Electron needs the device pickers below because it has no
   built-in chooser. They are attached to every webContents (the shell and the webview). */
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session, net, nativeTheme } = require("electron");
const path = require("path"), fs = require("fs"), os = require("os"), crypto = require("crypto");

const BASE = process.env.BERRYTWIN_URL || "https://berrytwin.netlify.app";
const BASE_ORIGIN = new URL(BASE).origin;
const VERSION = app.getVersion();
const IS_MAC = process.platform === "darwin";
const SHELL_FILE = path.join(__dirname, "ui", "shell.html");
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/* Pages we trust: our bundled local pages and the BerryTwin website. */
function trusted(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol === "file:") return decodeURIComponent(u.pathname).replace(/\\/g, "/").includes("/ui/") || u.pathname.endsWith("offline.html");
    return u.origin === BASE_ORIGIN;
  } catch { return false; }
}
const isLocalOrigin = o => o === "file://" || (o || "").startsWith("file:");

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 980, minHeight: 620, title: "BerryTwin", backgroundColor: nativeTheme.shouldUseDarkColors ? "#0b1220" : "#f8fafc",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, webviewTag: true, backgroundThrottling: false }
  });
  // Windows: no menu bar. The sidebar already has Dashboard, Developer tools and Help;
  // the menu stays registered so its keyboard shortcuts (Ctrl+1/2/3, F5, Ctrl+Shift+I) still work.
  if (!IS_MAC) { win.setMenuBarVisibility(false); win.setAutoHideMenuBar(false); }
  win.loadFile(SHELL_FILE);
  win.webContents.on("did-fail-load", (_e, code, _d, _u, isMain) => { if (isMain && code !== -3) win.loadFile(path.join(__dirname, "offline.html")); });
  // The shell never navigates away from itself.
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
}

/* The dashboard <webview> only ever shows the BerryTwin site, with the same preload. */
app.on("web-contents-created", (_e, wc) => {
  wc.on("will-attach-webview", (event, prefs, params) => {
    if (!params.src.startsWith(BASE)) { event.preventDefault(); return; }
    delete prefs.preloadURL;
    prefs.preload = path.join(__dirname, "preload.js");
    prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true;
  });
  attachChoosers(wc);
  if (wc.getType() === "webview") {
    wc.setWindowOpenHandler(({ url }) => {
      if (url.startsWith(BASE) && /\/(app|admin|application)\//.test(url)) { wc.loadURL(url); return { action: "deny" }; }
      shell.openExternal(url); return { action: "deny" };
    });
    wc.on("will-navigate", (e, url) => { if (!url.startsWith(BASE)) { e.preventDefault(); shell.openExternal(url); } });
  }
});

/* Web Bluetooth chooser: Chromium calls this repeatedly while scanning. We gather the
   BerryTwin devices for 4 seconds, then ask which one (or pick the only one). The
   developer tools can ask to see every device (not just BerryTwin) via bt:scanAll. */
let scanAll = false;
function attachChoosers(wc) {
  let btCallback = null, btDevices = [], btTimer = null;
  wc.on("select-bluetooth-device", (event, devices, callback) => {
    event.preventDefault();
    btCallback = callback;
    for (const d of devices) if (!btDevices.find(x => x.deviceId === d.deviceId)) btDevices.push(d);
    if (btTimer) return;
    btTimer = setTimeout(async () => {
      const list = btDevices.filter(d => scanAll ? true : (d.deviceName || "").startsWith("BerryTwin"));
      const cb = btCallback; btTimer = null; btDevices = []; btCallback = null;
      if (!list.length) { cb(""); dialog.showMessageBox(win, { type: "info", message: "No berry found", detail: "Switch the berry on and keep it within 2 metres. To pair a new berry, hold its BOOT button for 2 seconds first.\n\nOn a Mac, allow Bluetooth for BerryTwin in System Settings → Privacy & Security → Bluetooth." }); return; }
      if (list.length === 1) return cb(list[0].deviceId);
      const r = await dialog.showMessageBox(win, { type: "question", message: "Which berry?", buttons: [...list.map(d => d.deviceName || d.deviceId), "Cancel"], cancelId: list.length });
      cb(r.response < list.length ? list[r.response].deviceId : "");
    }, 4000);
  });
}

/* Web Serial chooser: prefer an Espressif USB device (VID 0x303A = 12346). */
function serialChooser() {
  session.defaultSession.on("select-serial-port", async (event, ports, _wc, callback) => {
    event.preventDefault();
    if (!ports.length) { callback(""); dialog.showMessageBox(win, { message: "No USB device found", detail: "Plug the berry board in with a USB-C data cable (some cables only charge)." }); return; }
    const esp = ports.filter(p => String(p.vendorId) === "12346" || (p.displayName || "").match(/esp|jtag|usb serial|cp210|ch34/i));
    const list = esp.length ? esp : ports;
    if (list.length === 1) return callback(list[0].portId);
    const r = await dialog.showMessageBox(win, { message: "Which USB port?", buttons: [...list.map(p => p.displayName || p.portName), "Cancel"], cancelId: list.length });
    callback(r.response < list.length ? list[r.response].portId : "");
  });
}

/* Only our own pages (bundled + the website) get Bluetooth, serial and location. */
function permissions() {
  const s = session.defaultSession;
  const okOrigin = (wc, origin) => trusted(origin && origin !== "null" ? origin : wc?.getURL()) || (isLocalOrigin(origin) && trusted(wc?.getURL()));
  s.setPermissionCheckHandler((wc, perm, origin) => okOrigin(wc, origin) && ["serial", "bluetooth", "geolocation", "notifications", "clipboard-sanitized-write", "clipboard-read", "media"].includes(perm));
  s.setPermissionRequestHandler((wc, perm, cb) => cb(trusted(wc.getURL()) && ["geolocation", "notifications", "clipboard-sanitized-write", "clipboard-read", "fileSystem"].includes(perm)));
  s.setDevicePermissionHandler(d => (trusted(d.origin) || isLocalOrigin(d.origin)) && (d.deviceType === "serial" || d.deviceType === "bluetooth"));
  if (s.setBluetoothPairingHandler) s.setBluetoothPairingHandler((_details, cb) => cb({ confirmed: true }));
}

/* ---------- network for the local pages ----------
   The bundled pages are file:// and the API sends no CORS headers, so the developer tools
   call the API through the main process. Only the BerryTwin origin is reachable. */
function request({ method = "GET", url, headers = {}, body = null, binary = false }) {
  return new Promise((res, rej) => {
    const full = new URL(url, BASE);
    if (full.origin !== BASE_ORIGIN) return rej(new Error("Only " + BASE_ORIGIN + " can be reached from the developer tools"));
    const t0 = Date.now();
    const r = net.request({ method, url: full.toString(), redirect: "follow" });
    for (const [k, v] of Object.entries(headers)) r.setHeader(k, v);
    const chunks = [];
    r.on("response", resp => {
      resp.on("data", c => chunks.push(c));
      resp.on("end", () => {
        const buf = Buffer.concat(chunks);
        const out = { status: resp.statusCode, ms: Date.now() - t0, headers: resp.headers, url: full.toString() };
        if (binary) out.data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        else { out.text = buf.toString("utf8"); try { out.json = JSON.parse(out.text); } catch {} }
        res(out);
      });
      resp.on("error", rej);
    });
    r.on("error", rej);
    if (body != null) r.write(typeof body === "string" ? body : JSON.stringify(body));
    r.end();
  });
}
ipcMain.handle("bt:request", (e, opts) => { if (!trusted(e.senderFrame?.url || e.sender.getURL())) throw new Error("not allowed"); return request(opts); });
ipcMain.handle("bt:saveFile", async (e, { name, data }) => {
  if (!(e.senderFrame?.url || e.sender.getURL()).startsWith("file:")) throw new Error("not allowed");
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("downloads"), String(name).replace(/[\\/:*?"<>|]/g, "_")) });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, typeof data === "string" ? data : Buffer.from(data));
  return r.filePath;
});
ipcMain.handle("bt:scanAll", (_e, on) => { scanAll = !!on; return scanAll; });
ipcMain.handle("bt:openExternal", (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on("bt:info", e => { e.returnValue = { version: VERSION, platform: process.platform, arch: process.arch, base: BASE, electron: process.versions.electron, chrome: process.versions.chrome }; });

/* ---------- installer updates ---------- */
function getJson(url) { return request({ url }).then(r => { if (!r.json) throw new Error("Bad answer (HTTP " + r.status + ")"); return r.json; }); }
async function checkInstaller(manual = false) {
  try {
    const plat = IS_MAC ? "mac" : "desktop";
    const j = await getJson(`${BASE}/api/app/latest?platform=${plat}&v=${VERSION}`);
    const usable = j.update && j.url && (IS_MAC ? !/\.exe(\?|$)/i.test(j.url) : true);
    if (usable) {
      const r = await dialog.showMessageBox(win, { type: "info", message: `BerryTwin ${j.latest} is available`, detail: (j.notes || "") + `\n\nYou have ${VERSION}.` + (j.required ? "\nThis update is required." : ""),
        buttons: j.required ? ["Update now"] : ["Update now", "Later"], cancelId: 1 });
      if (r.response === 0) await installUpdate(j);
    } else if (manual) dialog.showMessageBox(win, { message: "You have the latest version", detail: `BerryTwin ${VERSION}` });
  } catch (e) { if (manual) dialog.showMessageBox(win, { type: "warning", message: "Could not check for updates", detail: String(e.message || e) }); }
}
async function installUpdate(info) {
  if (!info || !info.url) return;
  if (!/^https:\/\//.test(info.url)) throw new Error("Update URL must be https");
  const ext = IS_MAC ? (info.url.match(/\.(zip|dmg)(\?|$)/i)?.[1] || "zip") : "exe";
  const file = path.join(os.tmpdir(), `BerryTwin-${String(info.latest).replace(/[^0-9.]/g, "")}.${ext}`);
  win.setProgressBar(0.01);
  await new Promise((res, rej) => {
    const req = net.request({ url: info.url, redirect: "follow" });
    req.on("response", resp => {
      if (resp.statusCode !== 200) return rej(new Error("Download failed: HTTP " + resp.statusCode));
      const total = +resp.headers["content-length"] || 0; let got = 0;
      const out = fs.createWriteStream(file);
      resp.on("data", c => { out.write(c); got += c.length; if (total) win.setProgressBar(got / total); });
      resp.on("end", () => out.end(res)); resp.on("error", rej);
    });
    req.on("error", rej); req.end();
  });
  win.setProgressBar(-1);
  const sha = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (!info.sha256 || sha !== String(info.sha256).toLowerCase()) {
    fs.unlinkSync(file);
    dialog.showMessageBox(win, { type: "error", message: "Update not installed", detail: "The downloaded file did not match its published SHA-256, so it was deleted. Your current version keeps working." });
    return;
  }
  if (IS_MAC) { shell.showItemInFolder(file); dialog.showMessageBox(win, { message: "Update downloaded", detail: "Unzip it and drag BerryTwin into Applications (replace the old one), then open it again." }); return; }
  shell.openPath(file); setTimeout(() => app.quit(), 1500);
}

ipcMain.handle("bt:installUpdate", (_e, info) => installUpdate(info).catch(err => dialog.showMessageBox(win, { type: "error", message: "Update failed", detail: err.message })));
ipcMain.handle("bt:checkUpdate", () => checkInstaller(true));
// Light / dark: the app screens and the dashboard share one theme ("auto" follows Windows/macOS).
ipcMain.on("bt:theme", (_e, mode) => { nativeTheme.themeSource = mode === "light" || mode === "dark" ? mode : "system"; if (win) win.setBackgroundColor(nativeTheme.shouldUseDarkColors ? "#0b1220" : "#f8fafc"); });

/* ---------- menu ---------- */
const toShell = (what, arg) => { if (!win) return; if (!win.webContents.getURL().includes("/ui/shell.html")) win.loadFile(SHELL_FILE, { hash: arg ? `${what}=${arg}` : what }); else win.webContents.send("bt:nav", what, arg); };
const TOOLS = [["devices", "Devices"], ["console", "BLE console"], ["sensors", "Live sensors"], ["config", "Config editor"], ["hotspot", "Hotspot"],
  ["log", "Log"], ["firmware", "Firmware (OTA + USB)"], ["serial", "Serial monitor"], ["simulator", "Simulator / test data"], ["api", "API tester"], ["account", "Cloud account"]];
function menu() {
  const appMenu = IS_MAC ? [{ label: "BerryTwin", submenu: [{ role: "about" }, { label: "Check for updates…", click: () => checkInstaller(true) }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { type: "separator" }, { role: "quit" }] }] : [];
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...appMenu,
    { label: IS_MAC ? "Go" : "BerryTwin", submenu: [
      { label: "Dashboard", accelerator: "CmdOrCtrl+1", click: () => toShell("dashboard") },
      { label: "Developer tools", accelerator: "CmdOrCtrl+2", click: () => toShell("tool", "devices") },
      { label: "Help", accelerator: "CmdOrCtrl+3", click: () => toShell("help") },
      { type: "separator" },
      { label: "Dashboard home", click: () => toShell("dashboard", "#/") },
      { label: "Reload", accelerator: "F5", click: () => toShell("reload") },
      ...(IS_MAC ? [] : [{ type: "separator" }, { role: "quit" }])] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "View", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { role: "togglefullscreen" }, { type: "separator" },
      { label: "Inspect app (Chromium DevTools)", accelerator: IS_MAC ? "Alt+Cmd+I" : "Ctrl+Shift+I", click: () => win && win.webContents.toggleDevTools() },
      { label: "Inspect dashboard page", click: () => toShell("inspect") }] },
    { label: "Tools", submenu: [
      ...TOOLS.map(([k, l]) => ({ label: l, click: () => toShell("tool", k) })),
      { type: "separator" },
      { label: "Owner app USB setup (new berry)", click: () => toShell("dashboard", "#/flash") },
      { label: "Admin portal (in browser)", click: () => shell.openExternal(BASE + "/admin/") }] },
    { label: "Help", submenu: [
      { label: "Walkthrough", click: () => toShell("walkthrough") },
      { label: "Setup video", click: () => toShell("help") },
      { label: "Check for updates", click: () => checkInstaller(true) },
      { label: "Support", click: () => shell.openExternal(BASE + "/support/") },
      { label: "About BerryTwin", click: () => dialog.showMessageBox(win, { message: "BerryTwin " + VERSION, detail: `By KhetLabs, Ahmedabad.\n${BASE}\nElectron ${process.versions.electron} · ${process.platform}-${process.arch}` }) }] }
  ]));
}

app.whenReady().then(() => {
  permissions(); serialChooser(); menu(); createWindow();
  setTimeout(() => checkInstaller(false), 8000);
  setInterval(() => checkInstaller(false), 6 * 3600 * 1000);
});
app.on("window-all-closed", () => app.quit());
