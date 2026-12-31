/* BerryTwin desktop shell + Developer tools (bundled, works offline).
   Sections: Dashboard (owner app in a <webview>), Developer tools (hash router below), Help.
   Bluetooth: window.BerryBLE (ble.js). USB flashing: window.esptoolJS (vendor/esptool.js).
   API calls go through window.btDev.request (main process) because file:// pages get no CORS. */
"use strict";
const BASE = (window.btDev && btDev.info.base) || "https://berrytwin.netlify.app";
const VER = (window.btDev && btDev.info.version) || (window.btDesktop && btDesktop.version) || "dev";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* ---------- line icons (24 viewBox, stroke currentColor) ---------- */
const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  bluetooth: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
  terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><path d="M12 20h.01"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  plug: '<path d="M12 22v-5"/><path d="M9 8V2M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  bulb: '<path d="M9 18h6M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  rec: '<circle cx="12" cy="12" r="6" fill="currentColor"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  "arrow-left": '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  "arrow-right": '<path d="M5 12h14M12 5l7 7-7 7"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z"/><path d="M12 9v4M12 17h.01"/>',
  "check-circle": '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  "x-circle": '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  "wifi-off": '<path d="m2 2 20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><path d="M12 20h.01"/>'
};
const I = (n, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ""}</svg>`;
document.querySelectorAll("[data-ic]").forEach(el => { el.innerHTML = I(el.dataset.ic); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("btdev." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("btdev." + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("btdev." + k); } catch {} }
};
const pad = n => String(n).padStart(2, "0");
const fmtT = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, "0")}`; };
const fmtDT = s => s ? new Date(s * 1000).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—";
const fmtAgo = s => { if (!s) return "—"; const d = Math.round(Date.now() / 1000 - s); return d < 60 ? d + " s ago" : d < 3600 ? Math.round(d / 60) + " min ago" : Math.round(d / 3600) + " h ago"; };
const kb = n => n >= 1048576 ? (n / 1048576).toFixed(2) + " MB" : (n / 1024).toFixed(1) + " KB";
let toastT;
function toast(msg, ms = 3200) { let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); } t.textContent = msg; t.style.display = "block"; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = "none", ms); }
function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.l = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${esc(label || "Working…")}`; } else { btn.disabled = false; if (btn.dataset.l) btn.innerHTML = btn.dataset.l; } }
async function withBusy(btn, label, fn) { busy(btn, true, label); try { return await fn(); } catch (e) { toast(e.message || String(e), 5000); throw e; } finally { busy(btn, false); } }
function modal(html, setup) {
  const bg = document.createElement("div"); bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal">${html}</div>`; document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.addEventListener("click", e => { if (e.target === bg) close(); });
  $$("[data-close]", bg).forEach(b => b.onclick = close);
  setup && setup(bg, close); return close;
}
function confirmBox(title, text, okLabel = "Continue", danger = false) {
  return new Promise(res => modal(`<h3>${esc(title)}</h3><p class="muted">${text}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? "" : "leaf"}" id="cfOk">${esc(okLabel)}</button></div>`,
    (m, close) => { $("#cfOk", m).onclick = () => { close(); res(true); }; $$("[data-close]", m).forEach(b => b.addEventListener("click", () => res(false))); }));
}

/* ---------- files ---------- */
async function saveFile(name, data, mime = "text/plain") {
  if (window.btDev) { const p = await btDev.saveFile(name, data); if (p) toast("Saved " + p); return p; }
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000); return name;
}
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(f); });
const readText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(f); });
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`; };

/* SHA-256: WebCrypto, with a small pure-JS fallback (non-secure contexts). */
async function sha256hex(buf) {
  if (crypto.subtle) { const h = await crypto.subtle.digest("SHA-256", buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join(""); }
  return sha256js(new Uint8Array(buf));
}
function sha256js(m) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const l = m.length, n = ((l + 9 + 63) >> 6) << 6, p = new Uint8Array(n); p.set(m); p[l] = 0x80;
  const dv = new DataView(p.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
  const w = new Uint32Array(64), r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = r(w[i-15],7) ^ r(w[i-15],18) ^ (w[i-15] >>> 3), s1 = r(w[i-2],17) ^ r(w[i-2],19) ^ (w[i-2] >>> 10); w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e,6) ^ r(e,11) ^ r(e,25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((r(a,2) ^ r(a,13) ^ r(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map(x => x.toString(16).padStart(8, "0")).join("");
}

/* ---------- network ---------- */
let session = store.get("session"), account = store.get("account");
async function request(opts) {
  if (window.btDev) return btDev.request(opts);
  const t0 = Date.now(); const url = new URL(opts.url, BASE).toString();
  const r = await fetch(url, { method: opts.method || "GET", headers: opts.headers, body: opts.body == null ? undefined : (typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body)) });
  const out = { status: r.status, ms: Date.now() - t0, headers: Object.fromEntries(r.headers), url };
  if (opts.binary) out.data = await r.arrayBuffer(); else { out.text = await r.text(); try { out.json = JSON.parse(out.text); } catch {} }
  return out;
}
async function api(path, { method, body, auth = true } = {}) {
  const headers = { "x-bt-client": "desktop-devtools/" + VER };
  if (auth && session) headers.authorization = "Bearer " + session;
  if (body != null) headers["content-type"] = "application/json";
  let r;
  try { r = await request({ method: method || (body != null ? "POST" : "GET"), url: "/api" + path, headers, body: body != null ? JSON.stringify(body) : null }); }
  catch (e) { throw new Error("No connection to " + BASE + " (" + (e.message || e) + ")"); }
  const j = r.json || {};
  if (r.status === 401 && auth && session) { signOutLocal(); throw new Error("Your cloud session ended — sign in again (Cloud account)."); }
  if (r.status < 200 || r.status >= 300) throw new Error(j.error || "Request failed (HTTP " + r.status + ")");
  return j;
}
async function download(url) {
  const r = await request({ url, binary: true });
  if (r.status !== 200) throw new Error("Download failed: HTTP " + r.status + " for " + url);
  return r.data;
}
function signOutLocal() { session = null; account = null; store.del("session"); store.del("account"); cloudCache = {}; pills(); }
let cloudCache = {};
async function myDevices(force) { if (!session) return []; if (!force && cloudCache.devices) return cloudCache.devices; const j = await api("/devices"); return (cloudCache.devices = j.devices || []); }
async function myTrips(force) { if (!session) return []; if (!force && cloudCache.trips) return cloudCache.trips; const j = await api("/trips"); return (cloudCache.trips = j.trips || []); }

/* ---------- the berry (shared by every tool) ---------- */
const B = new BerryBLE.Berry();
const bleLog = []; const LOG_MAX = 3000;
B.tap(e => { bleLog.push(e); if (bleLog.length > LOG_MAX) bleLog.splice(0, bleLog.length - LOG_MAX); onBle.forEach(f => f(e)); });
const onBle = new Set(), onInfo = new Set();
B.onInfo = i => { pills(); onInfo.forEach(f => f(i)); };
B.onDisconnect = () => { pills(); toast("Berry disconnected"); rerenderIfNeeds(); };
async function connectBerry(btn) {
  return withBusy(btn, "Looking for berries…", async () => {
    if (window.btDev) await btDev.scanAll(!!store.get("scanAll"));
    await B.connect(); pills(); toast("Connected to " + B.name); rerenderIfNeeds();
  });
}
function needBerry() {
  if (B.connected) return "";
  return `<div class="notice info" style="margin-bottom:16px">No berry connected. <button class="btn sm" data-connect style="margin-left:8px">Connect a berry</button>
    <span class="tiny muted" style="margin-left:6px">Switch it on and keep it within 2 m.</span></div>`;
}
function bindConnect(root) { $$("[data-connect]", root).forEach(b => b.onclick = () => connectBerry(b).catch(() => {})); }
function rerenderIfNeeds() { if (currentSection === "tools") route(); }

/* ---------- top bar pills ---------- */
function pills() {
  const bp = $("#berryPill"), ap = $("#acctPill");
  if (B.connected) { bp.className = "pill ok"; bp.innerHTML = I("bluetooth") + esc(`${B.name || "berry"}${B.info ? " · " + B.info.fw + " · " + B.info.bat + "%" : ""}`); }
  else { bp.className = "pill"; bp.innerHTML = I("bluetooth") + "No berry"; }
  if (session && account) { ap.className = "pill ok"; ap.innerHTML = I("user") + `<span data-no-tr>${esc(account.email)}</span>`; } else { ap.className = "pill"; ap.innerHTML = I("user") + "Signed out"; }
  const np = $("#netPill"); np.className = "pill " + (navigator.onLine ? "ok" : "bad"); np.innerHTML = `<span class="sdot"></span>${navigator.onLine ? "Online" : "Offline"}`;
  $("#sideFoot").innerHTML = `BerryTwin ${esc(VER)}<br>${window.btDev ? esc(btDev.info.platform + "-" + btDev.info.arch) + " · Electron " + esc(btDev.info.electron) : "browser preview"}`;
}
window.addEventListener("online", () => { pills(); if (dashFailed) loadDash(); });
window.addEventListener("offline", pills);
$("#berryPill").onclick = () => { showSection("tools"); location.hash = "#/devices"; };
$("#acctPill").onclick = () => { showSection("tools"); location.hash = "#/account"; };
$("#ver").textContent = "v" + VER;

/* ---------- sections ---------- */
let currentSection = "dashboard", wv = null, dashFailed = false;
function showSection(s) {
  currentSection = s;
  $$(".sections button").forEach(b => b.classList.toggle("on", b.dataset.sec === s));
  $$(".sec").forEach(x => x.classList.toggle("hide", x.id !== "sec-" + s));
  if (s === "dashboard") ensureDash();
  if (s === "tools") { if (!/^#\/\w/.test(location.hash)) location.hash = "#/devices"; else route(); }
  if (s === "tools") devWalkFirst();
  if (s === "help") renderHelp();
  store.set("section", s);
}
$$(".sections button").forEach(b => b.onclick = () => showSection(b.dataset.sec));
document.addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (g) showSection(g.dataset.go); });

function ensureDash(hash) {
  const host = $("#dashHost");
  if (!window.btDev) { if (!host.childElementCount) host.innerHTML = `<div class="empty" style="margin:auto"><div class="big">${I("monitor")}</div><h3>Owner dashboard</h3><p>In the desktop app this shows the live owner app from ${esc(BASE)}/application/.</p></div>`; return; }
  if (!wv) {
    wv = document.createElement("webview");
    wv.setAttribute("src", BASE + "/application/" + (hash || ""));
    wv.setAttribute("allowpopups", "");
    wv.addEventListener("did-fail-load", e => { if (e.isMainFrame && e.errorCode !== -3) { dashFailed = true; $("#dashOffline").classList.remove("hide"); host.classList.add("hide"); } });
    wv.addEventListener("did-finish-load", () => { if (!dashFailed) { $("#dashOffline").classList.add("hide"); host.classList.remove("hide"); } });
    const upd = () => { try { $("#dUrl").textContent = wv.getURL(); } catch {} };
    wv.addEventListener("did-navigate", upd); wv.addEventListener("did-navigate-in-page", upd);
    host.appendChild(wv);
  } else if (hash) { try { wv.loadURL(BASE + "/application/" + hash); } catch {} }
}
function loadDash() { dashFailed = false; $("#dashOffline").classList.add("hide"); $("#dashHost").classList.remove("hide"); if (wv) wv.loadURL(BASE + "/application/"); else ensureDash(); }
$("#dBack").onclick = () => { if (wv && wv.canGoBack()) wv.goBack(); };
$("#dHome").onclick = () => { if (wv) wv.loadURL(BASE + "/application/#/"); };
$("#dReload").onclick = () => { if (dashFailed) loadDash(); else if (wv) wv.reload(); };
$("#dRetry").onclick = loadDash;

if (window.btDev) btDev.onNav((what, arg) => {
  if (what === "dashboard") { showSection("dashboard"); if (arg) ensureDash(arg); }
  else if (what === "tool") { showSection("tools"); location.hash = "#/" + arg; }
  else if (what === "help") showSection("help");
  else if (what === "walkthrough") walkthrough(0);
  else if (what === "reload") { if (currentSection === "dashboard") $("#dReload").click(); else location.reload(); }
  else if (what === "inspect") { if (wv) { showSection("dashboard"); wv.openDevTools(); } }
});
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && ["1", "2", "3"].includes(e.key)) { e.preventDefault(); showSection(["dashboard", "tools", "help"][+e.key - 1]); }
});

/* ---------- tool router ---------- */
let cleanup = [];
const VIEWS = {};
function route() {
  if (currentSection !== "tools") return;
  cleanup.forEach(f => { try { f(); } catch {} }); cleanup = [];
  const name = (location.hash.match(/^#\/(\w+)/) || [])[1] || "devices";
  $$(".side.dev a.nl").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#/" + name));
  const v = $("#view"); v.scrollTop = 0;
  (VIEWS[name] || VIEWS.devices)(v);
  bindConnect(v);
}
window.addEventListener("hashchange", () => { if (/^#\/\w/.test(location.hash)) { if (currentSection !== "tools") showSection("tools"); else route(); } });
const head = (title, sub, right = "") => `<div class="topbar"><h1>${esc(title)} <div class="sub">${sub || ""}</div></h1>${right}</div>`;
const flagsHtml = f => [(f & 1) && `<span class="flag k">knock</span>`, (f & 2) && `<span class="flag">power-on</span>`, (f & 4) && `<span class="flag l">hotspot lost</span>`, (f & 8) && `<span class="flag b">hotspot back</span>`].filter(Boolean).join("") || `<span class="muted tiny">—</span>`;
const flagNames = f => [(f & 1) && "knock", (f & 2) && "power_on", (f & 4) && "hotspot_lost", (f & 8) && "hotspot_back"].filter(Boolean).join("|");
const CSV_HEAD = "time_iso,unix_s,peak_g,temp_c,squeeze_pct,battery_pct,flags,flag_names";
const rowsCsv = rows => CSV_HEAD + "\n" + rows.map(r => [new Date(r[0] * 1000).toISOString(), r[0], r[1], r[2] ?? "", r[3] ?? "", r[4] ?? "", r[5] ?? 0, flagNames(r[5] || 0)].join(",")).join("\n") + "\n";

/* =================== 1. Devices =================== */
VIEWS.devices = v => {
  const i = B.info;
  v.innerHTML = head("Devices", "Scan, connect and manage a berry over Bluetooth") + `
  <div class="card" style="margin-bottom:18px"><div class="row">
    ${B.connected ? `<span class="pill ok"><span class="sdot"></span>Connected</span><b data-no-tr>${esc(B.name)}</b><span class="grow"></span>
      <button class="btn ghost sm" id="refresh">${I("refresh")} Refresh info</button><button class="btn ghost sm" id="disc">Disconnect</button>`
      : `<button class="btn" data-connect>${I("search")} Scan &amp; connect</button>
         <label class="inline"><input type="checkbox" id="scanAll" ${store.get("scanAll") ? "checked" : ""}> show every Bluetooth device (not only “BerryTwin…”)</label>`}
  </div>
  ${B.connected ? "" : `<p class="tiny muted" style="margin:12px 0 0">Switch the berry on (it advertises as <b>BerryTwin-xxxx</b>) and keep it within 2 m. On a Mac, allow Bluetooth for BerryTwin in System Settings → Privacy &amp; Security → Bluetooth.
  To read the pairing token, hold its <b>BOOT</b> button for 2 s first (pair mode lasts a short while).</p>`}</div>
  ${B.connected ? `<div class="cols2">
    <div class="card"><h3>Live INFO <span class="tiny muted" id="infoAge"></span></h3>
      <label class="inline" style="margin:4px 0 12px"><input type="checkbox" id="autoPoll" ${store.get("autoPoll", true) ? "checked" : ""}> also ask every 5 s (short status; the berry also notifies it once per log interval). “Refresh info” does a full read incl. config.</label>
      <div class="kv big" id="infoKv"></div></div>
    <div>
      <div class="card" style="margin-bottom:18px"><h3>Actions</h3><div class="row" style="margin-top:10px;gap:8px">
        <button class="btn sm" id="aIdent">${I("bulb")} Identify (blink)</button>
        <button class="btn sm ghost" id="aTime">${I("clock")} Sync clock</button>
        <button class="btn sm ghost" id="aUpload">${I("cloud")} Try hotspot upload now</button>
        <button class="btn sm ghost" id="aPair">${I("key")} Read pairing info</button>
        <button class="btn sm ghost" id="aReboot">${I("rotate")} Reboot</button>
        <button class="btn sm danger" id="aForget">Forget pairing</button>
        <button class="btn sm danger" id="aClear">${I("trash")} Clear log…</button></div>
        <pre class="term tiny" id="actOut" style="margin-top:12px;min-height:60px;max-height:180px">Results appear here.</pre></div>
      <div class="card"><h3>Cloud record</h3><div id="cloudRec" class="small muted">${session ? "Loading…" : `Sign in under <a href="#/account">Cloud account</a> to compare with the cloud and pair this berry to your account.`}</div></div>
    </div></div>` : `<div class="card"><h3>What you can do here</h3><ul class="small muted">
      <li>See everything the berry reports: firmware, battery, rows logged and unsent, clock, hotspots saved, pairing, sensors and config.</li>
      <li>Blink its LED to find it in a crate, reboot it, forget pairing, or wipe its log.</li>
      <li>Then use the other tools on the left — they all share this connection.</li></ul></div>`}`;
  const sa = $("#scanAll", v); if (sa) sa.onchange = () => store.set("scanAll", sa.checked);
  if (!B.connected) return;
  const out = $("#actOut", v), say = (s, bad) => { out.innerHTML = `<span class="${bad ? "err" : "in"}">${esc(fmtT(Date.now()) + "  " + s)}</span>\n` + out.innerHTML; };
  const run = (btn, label, fn) => withBusy(btn, label, fn).then(r => say(JSON.stringify(r)), e => say(e.message, true));
  const draw = info => {
    if (!info) return;
    const cfg = info.config || {};
    const linkPill = info.link ? `<span class="pill ${info.link === "ok" ? "ok" : info.link === "lost" ? "bad" : ""}">${esc(info.link)}</span>` : "—";
    const rows = [["Device ID", `<span class="mono">${esc(info.id)}</span>`], ["Firmware", `${esc(info.fw)} ${info.fw_latest && info.fw_latest !== info.fw ? `<span class="pill warn">cloud has ${esc(info.fw_latest)}</span>` : ""}`],
      ["Hardware", esc(info.hw)], ["Battery", info.bat != null ? info.bat + " %" : "—"], ["Rows logged", info.rows], ["Unsent rows", info.unsent], ["Next seq", info.seq],
      ["Berry clock", `${fmtDT(info.t)} ${info.time_ok ? `<span class="pill ok">set</span>` : `<span class="pill warn">not set</span>`}`],
      ["Hotspots saved", info.wifi + " / 3"], ["Hotspot link", linkPill], ["Last sync", info.last_sync ? fmtDT(info.last_sync) + " (" + fmtAgo(info.last_sync) + ")" : "—"],
      ["Paired", info.paired ? "yes" : "no"], ["Pair mode", info.pair_mode ? `<span class="pill warn">ON now</span>` : "off"],
      ["Motion sensor", info.mpu ? `<span class="pill ok">OK</span>` : `<span class="pill bad">missing</span>`], ["Temperature", info.temp != null ? info.temp.toFixed(2) + " °C" : "—"], ["Squeeze", info.sq != null ? info.sq + " %" : "—"],
      ["Config ver", info.cfg_ver], ["Config", `<span class="mono tiny">${esc(Object.entries(cfg).map(([k, x]) => k + "=" + x).join("  "))}</span>`]];
    const known = new Set(["id", "fw", "hw", "bat", "rows", "unsent", "seq", "t", "time_ok", "wifi", "link", "last_sync", "paired", "pair_mode", "mpu", "temp", "sq", "cfg_ver", "config", "fw_latest"]);
    for (const [k, x] of Object.entries(info)) if (!known.has(k)) rows.push([k, `<span class="mono">${esc(JSON.stringify(x))}</span>`]);
    $("#infoKv", v).innerHTML = rows.map(([a, b]) => `<b>${esc(a)}</b><span>${b}</span>`).join("");
    lastInfoAt = Date.now();
  };
  let lastInfoAt = Date.now();
  draw(B.info);
  onInfo.add(draw); cleanup.push(() => onInfo.delete(draw));
  const ageT = setInterval(() => { const a = $("#infoAge", v); if (a) a.textContent = "updated " + Math.round((Date.now() - lastInfoAt) / 1000) + " s ago"; }, 1000);
  let polling = false;
  const pollT = setInterval(async () => { if (!$("#autoPoll", v)?.checked || polling || !B.connected) return; polling = true; try { await B.getInfo(); } catch {} polling = false; }, 5000);
  cleanup.push(() => { clearInterval(ageT); clearInterval(pollT); });
  $("#autoPoll", v).onchange = e => store.set("autoPoll", e.target.checked);
  $("#refresh", v).onclick = e => run(e.target, "Reading…", () => B.getFullInfo().then(() => "full info read (incl. config)"));
  $("#disc", v).onclick = () => { B.disconnect(); pills(); route(); };
  $("#aIdent", v).onclick = e => run(e.target, "Blinking…", () => B.identify());
  $("#aTime", v).onclick = e => run(e.target, "Syncing…", () => B.cmd({ cmd: "time", t: Math.floor(Date.now() / 1000) }));
  $("#aUpload", v).onclick = e => run(e.target, "Asking…", () => B.cmd({ cmd: "upload" }));
  $("#aPair", v).onclick = e => run(e.target, "Reading…", async () => { const r = await B.pairInfo(); if (r.token) r.token = r.token.slice(0, 6) + "…" + r.token.slice(-4) + " (hidden)"; return r; });
  $("#aReboot", v).onclick = async e => { if (await confirmBox("Reboot the berry?", "It disconnects and restarts in a few seconds. Logged data is kept.", "Reboot")) run(e.target, "Rebooting…", () => B.cmd({ cmd: "reboot" })); };
  $("#aForget", v).onclick = async e => { if (await confirmBox("Forget pairing?", "The berry deletes its pairing token. It can no longer upload to its owner's account until it is paired again (hold BOOT 2 s, then pair in the Dashboard).", "Forget pairing", true)) run(e.target, "Forgetting…", () => B.cmd({ cmd: "forget" })); };
  $("#aClear", v).onclick = e => modal(`<h3>Erase the berry's log?</h3><p class="muted">This deletes <b>every logged row</b> on the berry (${esc(B.info?.rows ?? "?")} rows, ${esc(B.info?.unsent ?? "?")} not uploaded yet). It cannot be undone. Dump and save the log first if you need it.</p>
      <div class="field"><label>Type ERASE to confirm</label><input id="erTxt" autocomplete="off" placeholder="ERASE"></div>
      <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="erGo" disabled>Erase log</button></div>`,
    (m, close) => { const t = $("#erTxt", m), g = $("#erGo", m); t.focus(); t.oninput = () => g.disabled = t.value !== "ERASE";
      g.onclick = () => { close(); run(e.target, "Erasing…", async () => { const r = await B.cmd({ cmd: "clear", confirm: "ERASE" }); await B.getInfo().catch(() => {}); return r; }); }; });
  if (session && B.info) (async () => {
    const box = $("#cloudRec", v); if (!box) return;
    try {
      const d = (await myDevices(true)).find(x => x.id === B.info.id);
      if (!d) { box.innerHTML = `This berry (<span class="mono">${esc(B.info.id)}</span>) is <b>not on your account</b>.<br><br><button class="btn sm" id="pairAcct">Pair it to ${esc(account?.email || "my account")}</button> <span class="tiny">needs pair mode (hold BOOT 2 s)</span>`;
        $("#pairAcct", v).onclick = e => run(e.target, "Pairing…", async () => { const p = await B.pairInfo(); const r = await api("/devices/pair", { body: { device_id: p.id, token: p.token, fw: p.fw, hw: p.hw } }); cloudCache.devices = null; return { paired: r.device.id, name: r.device.name }; }); return; }
      box.innerHTML = `<div class="kv"><b>Name</b><span>${esc(d.name)}</span><b>Online</b><span>${d.online ? `<span class="pill ok">yes</span>` : `<span class="pill">no</span>`} · link ${esc(d.link)}</span><b>Last seen</b><span>${d.last_seen ? new Date(d.last_seen).toLocaleString("en-IN") : "—"}</span>
        <b>Cloud fw</b><span>${esc(d.fw)}</span><b>Cloud rows</b><span>${esc(d.rows)}</span><b>Cloud cfg_ver</b><span>${esc(d.cfg_ver)} ${d.cfg_ver !== B.info.cfg_ver ? `<span class="pill warn">berry has ${esc(B.info.cfg_ver)} — syncs on next upload</span>` : `<span class="pill ok">same</span>`}</span></div>`;
    } catch (er) { box.textContent = er.message; }
  })();
};

/* =================== 2. BLE console =================== */
const QUICK = [
  ["info (short)", { cmd: "info" }], ["time", () => ({ cmd: "time", t: Math.floor(Date.now() / 1000) })], ["pairinfo", { cmd: "pairinfo" }], ["pairinfo new", { cmd: "pairinfo", new: true }, 1],
  ["wifi", { cmd: "wifi", ssid: "MyHotspot", pass: "password", slot: 0 }, 1], ["wifitest", { cmd: "wifitest" }],
  ["config", () => ({ cmd: "config", config: { ...(B.info?.config || { log_interval_s: 60, upload_interval_s: 480 }) }, cfg_ver: (B.info?.cfg_ver || 1) }), 1],
  ["calsq zero", { cmd: "calsq", what: "zero" }], ["calsq full", { cmd: "calsq", what: "full" }], ["dump (unsent)", { cmd: "dump" }], ["dump all", { cmd: "dump", from: 0 }],
  ["ack", () => ({ cmd: "ack", upto: B.info?.seq || 0 }), 1], ["upload", { cmd: "upload" }], ["identify", { cmd: "identify" }],
  ["clear", { cmd: "clear", confirm: "ERASE" }, 1], ["forget", { cmd: "forget" }, 1], ["reboot", { cmd: "reboot" }, 1],
  ["OTA abort", { cmd: "abort" }, 1, "otac"]
];
VIEWS.console = v => {
  v.innerHTML = head("BLE console", "Raw JSON to the berry; every RESP / INFO / OTA notification with timestamps") + needBerry() + `
  <div class="cols2"><div class="card" style="display:flex;flex-direction:column">
    <div class="row" style="margin-bottom:10px"><b>Traffic</b><span class="grow"></span>
      <label class="inline"><input type="checkbox" id="fInfo" checked> INFO</label><label class="inline"><input type="checkbox" id="fResp" checked> RESP</label>
      <label class="inline"><input type="checkbox" id="fOta" checked> OTA</label><label class="inline"><input type="checkbox" id="fOut" checked> sent</label>
      <label class="inline"><input type="checkbox" id="auto" checked> autoscroll</label>
      <button class="btn sm ghost" id="clr">Clear</button><button class="btn sm ghost" id="save">Save</button></div>
    <div class="term" id="term" style="height:calc(100vh - 260px);min-height:300px"></div></div>
  <div><div class="card" style="margin-bottom:18px"><h3>Send</h3>
    <div class="row" style="margin:8px 0"><label class="inline">to <select id="chan" style="width:auto;padding:6px 10px"><option value="cmd">CMD …0003</option><option value="otac">OTA_CTRL …0005</option></select></label>
      <span class="grow"></span><label class="inline"><input type="checkbox" id="pretty" checked> pretty-print JSON</label></div>
    <textarea id="json" rows="6" class="mono" spellcheck="false">{"cmd":"info"}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn" id="send">Send</button><button class="btn ghost" id="readInfo">Read INFO characteristic</button><span class="tiny muted" id="jsErr"></span></div>
    <p class="tiny muted" style="margin:8px 0 0">Ctrl/⌘+Enter sends. Notifications fit one packet (≤244 bytes): the info command answers with a short status; “Read INFO characteristic” returns the full JSON incl. config.</p></div>
  <div class="card"><h3>Quick commands</h3><p class="tiny muted">Click to load into the editor. <label class="inline" style="display:inline-flex"><input type="checkbox" id="qSend" ${store.get("qSend", true) ? "checked" : ""}> send safe ones at once</label> (${I("alert")} = only loads, edit and press Send)</p>
    <div class="qbtns">${QUICK.map(([n, , d], k) => `<button class="btn sm ${d ? "danger" : "ghost"}" data-q="${k}">${d ? I("alert") : ""}${esc(n)}</button>`).join("")}</div></div></div></div>`;
  const term = $("#term", v);
  const show = e => ({ info: $("#fInfo", v).checked, "info (read)": $("#fInfo", v).checked, resp: $("#fResp", v).checked, otac: $("#fOta", v).checked, cmd: $("#fOut", v).checked })[e.ch] ?? true;
  const fmt = e => { let txt = e.text; if ($("#pretty", v).checked && /^[{[]/.test(txt)) { try { txt = JSON.stringify(JSON.parse(txt)); } catch {} }
    const arrow = e.dir === "in" ? "◀" : e.dir === "out" ? "▶" : "•"; return `<div class="${e.dir}"><span class="ts">${fmtT(e.t)}</span> ${arrow} <b>${esc(e.ch.toUpperCase())}</b> ${esc(txt)}</div>`; };
  const redraw = () => { term.innerHTML = bleLog.filter(show).slice(-1500).map(fmt).join(""); term.scrollTop = 1e9; };
  redraw();
  const add = e => { if (!show(e)) return; term.insertAdjacentHTML("beforeend", fmt(e)); while (term.childElementCount > 1500) term.firstChild.remove(); if ($("#auto", v).checked) term.scrollTop = 1e9; };
  onBle.add(add); cleanup.push(() => onBle.delete(add));
  $$("#fInfo,#fResp,#fOta,#fOut,#pretty", v).forEach(c => c.onchange = redraw);
  $("#clr", v).onclick = () => { bleLog.length = 0; redraw(); };
  $("#save", v).onclick = () => saveFile(`berry-ble-${stamp()}.log`, bleLog.map(e => `${new Date(e.t).toISOString()}\t${e.dir}\t${e.ch}\t${e.text}`).join("\n") + "\n");
  const send = async () => {
    const err = $("#jsErr", v); err.textContent = "";
    let obj; try { obj = JSON.parse($("#json", v).value); } catch (e) { err.innerHTML = `<span style="color:var(--bad)">Not valid JSON: ${esc(e.message)}</span>`; return; }
    if (!B.connected) { err.innerHTML = `<span style="color:var(--bad)">Connect a berry first</span>`; return; }
    try { await B.write($("#chan", v).value, JSON.stringify(obj)); } catch (e) { err.innerHTML = `<span style="color:var(--bad)">${esc(e.message)}</span>`; }
  };
  $("#send", v).onclick = send;
  $("#json", v).onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } };
  $("#readInfo", v).onclick = async () => { try { await B.read("info"); } catch (e) { toast(e.message); } };
  $("#qSend", v).onchange = e => store.set("qSend", e.target.checked);
  $$("[data-q]", v).forEach(b => b.onclick = () => {
    const [, o, danger, ch] = QUICK[+b.dataset.q]; const obj = typeof o === "function" ? o() : o;
    $("#json", v).value = JSON.stringify(obj, null, danger ? 1 : 0); $("#chan", v).value = ch || "cmd";
    if (!danger && $("#qSend", v).checked) send();
  });
};

/* =================== 3. Live sensors =================== */
const live = { samples: [], knocks: [], rec: null, timer: null, from: null, busy: false, lastErr: "" };
function drawChart(cv, pts, { color = "#be123c", unit = "", span = 300, bars = false, min, max, lines = [] } = {}) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 600, H = cv.clientHeight || 150;
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr); g.clearRect(0, 0, W, H);
  const L = 44, R = 10, T = 10, Bm = 22, now = Date.now() / 1000, t0 = now - span;
  const vis = pts.filter(p => p[0] >= t0 && p[1] != null);
  let lo = min ?? Math.min(...vis.map(p => p[1]), ...lines.map(l => l.v)), hi = max ?? Math.max(...vis.map(p => p[1]), ...lines.map(l => l.v));
  if (!isFinite(lo) || !isFinite(hi)) { lo = 0; hi = 1; } if (hi - lo < 1e-6) { hi += 1; lo -= 1; } const padv = (hi - lo) * 0.1; if (min == null) lo -= padv; if (max == null) hi += padv;
  const X = t => L + (t - t0) / span * (W - L - R), Y = y => T + (1 - (y - lo) / (hi - lo)) * (H - T - Bm);
  g.font = "11px Inter,Segoe UI,sans-serif"; g.fillStyle = "#94a3b8"; g.strokeStyle = "#f1f5f9"; g.lineWidth = 1;
  for (let k = 0; k <= 4; k++) { const y = lo + (hi - lo) * k / 4, yy = Y(y); g.beginPath(); g.moveTo(L, yy); g.lineTo(W - R, yy); g.stroke(); g.fillText((Math.abs(y) >= 100 ? y.toFixed(0) : y.toFixed(1)) + unit, 2, yy + 4); }
  for (let k = 0; k <= 5; k++) { const t = t0 + span * k / 5; const d = new Date(t * 1000); g.fillText(`${pad(d.getHours())}:${pad(d.getMinutes())}${span <= 600 ? ":" + pad(d.getSeconds()) : ""}`, X(t) - 18, H - 6); }
  for (const l of lines) { g.strokeStyle = l.color; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, Y(l.v)); g.lineTo(W - R, Y(l.v)); g.stroke(); g.setLineDash([]); }
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2;
  if (bars) for (const p of vis) { const x = X(p[0]); g.fillRect(x - 2, Y(p[1]), 4, Y(Math.max(lo, 0)) - Y(p[1])); }
  else { g.beginPath(); vis.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke(); const lp = vis[vis.length - 1]; if (lp) { g.beginPath(); g.arc(X(lp[0]), Y(lp[1]), 3.5, 0, 7); g.fill(); } }
  if (!vis.length) { g.fillStyle = "#94a3b8"; g.font = "13px Inter,Segoe UI,sans-serif"; g.fillText("waiting for data…", W / 2 - 50, H / 2); }
}
async function liveTick() {
  if (!B.connected || live.busy) return; live.busy = true;
  try {
    const i = await B.getInfo(); const t = Date.now() / 1000;
    const s = { t, temp: i.temp ?? null, sq: i.sq ?? null, bat: i.bat ?? null, g: i.g ?? i.peak_g ?? null };
    live.samples.push(s); if (live.samples.length > 20000) live.samples.shift();
    if (live.rec) live.rec.push([new Date(t * 1000).toISOString(), t.toFixed(3), "info", s.g ?? "", s.temp ?? "", s.sq ?? "", s.bat ?? "", ""].join(","));
    if (live.from == null) live.from = i.seq ?? (await B.getFullInfo()).seq;   // seq is only in the full INFO read
    live.tick = (live.tick || 0) + 1;
    if (live.knocksOn && live.tick % 3 === 0) {
      const d = await B.dump(live.from);
      live.from = d.upto ?? live.from;
      for (const r of d.rows) { live.knocks.push([r[0], r[1], r[5]]); if (live.rec) live.rec.push([new Date(r[0] * 1000).toISOString(), r[0], "log", r[1], r[2] ?? "", r[3] ?? "", r[4] ?? "", r[5]].join(",")); }
    }
    live.lastErr = "";
  } catch (e) { live.lastErr = e.message; }
  live.busy = false; live.redraw && live.redraw();
}
VIEWS.sensors = v => {
  const span = store.get("span", 300);
  v.innerHTML = head("Live sensors", "Polls INFO every 2 s; knock peaks come from new log rows (one per log interval, plus knock events)") + needBerry() + `
  <div class="card" style="margin-bottom:16px"><div class="row">
    <button class="btn" id="go">${live.timer ? I("pause") + " Stop" : I("play") + " Start"}</button>
    <label class="inline"><input type="checkbox" id="kOn" ${live.knocksOn !== false ? "checked" : ""}> pull new log rows for knock g (every 6 s)</label>
    <label class="inline">window <select id="span" style="width:auto;padding:6px 10px">${[[60, "1 min"], [300, "5 min"], [900, "15 min"], [3600, "1 h"], [21600, "6 h"]].map(([s, l]) => `<option value="${s}" ${s == span ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <span class="grow"></span>
    <button class="btn ${live.rec ? "" : "ghost"}" id="rec">${live.rec ? I("rec") + " Recording… (" + live.rec.length + ")" : I("rec") + " Record"}</button>
    <button class="btn ghost" id="csv" ${live.rec && live.rec.length ? "" : "disabled"}>Save CSV</button><button class="btn ghost" id="clr">Clear</button></div>
    <div class="tiny" id="lerr" style="color:var(--bad);margin-top:6px"></div></div>
  <div class="stats" style="margin-bottom:6px">
    <div class="stat"><div class="l">Knock (last row)</div><div class="v" id="sG">—</div></div><div class="stat"><div class="l">Temperature</div><div class="v" id="sT">—</div></div>
    <div class="stat"><div class="l">Squeeze</div><div class="v" id="sS">—</div></div><div class="stat"><div class="l">Battery</div><div class="v" id="sB">—</div></div></div>
  <div class="chlabel"><span>Knock peak g</span><span class="muted" id="cG"></span></div><canvas class="ch" id="chG"></canvas>
  <div class="chlabel"><span>Temperature °C</span><span class="muted" id="cT"></span></div><canvas class="ch" id="chT"></canvas>
  <div class="chlabel"><span>Squeeze %</span><span class="muted" id="cS"></span></div><canvas class="ch" id="chS"></canvas>
  <div class="chlabel"><span>Battery %</span><span class="muted" id="cB"></span></div><canvas class="ch" id="chB"></canvas>`;
  const cfg = B.info?.config || { shock_warn_g: 3, shock_bad_g: 6, temp_lo_c: 0, temp_hi_c: 10, squeeze_warn: 40, squeeze_bad: 70 };
  live.redraw = () => {
    if (!$("#chG", v)) return;
    const sp = +$("#span", v).value, S = live.samples, last = S[S.length - 1], lk = live.knocks[live.knocks.length - 1];
    $("#sG", v).textContent = lk ? lk[1].toFixed(2) + " g" : (last?.g != null ? last.g.toFixed(2) + " g" : "—");
    $("#sT", v).textContent = last?.temp != null ? last.temp.toFixed(1) + " °C" : "—";
    $("#sS", v).textContent = last?.sq != null ? last.sq + " %" : "—";
    $("#sB", v).textContent = last?.bat != null ? last.bat + " %" : "—";
    $("#cG", v).textContent = live.knocks.length + " rows"; $("#cT", v).textContent = $("#cS", v).textContent = $("#cB", v).textContent = S.length + " samples";
    const gp = live.knocks.map(k => [k[0], k[1]]).concat(S.filter(s => s.g != null).map(s => [s.t, s.g]));
    drawChart($("#chG", v), gp, { bars: true, span: sp, min: 0, unit: "", lines: [{ v: cfg.shock_warn_g, color: "#b45309" }, { v: cfg.shock_bad_g, color: "#b91c1c" }] });
    drawChart($("#chT", v), S.map(s => [s.t, s.temp]), { color: "#1d4ed8", span: sp, lines: [{ v: cfg.temp_lo_c, color: "#93c5fd" }, { v: cfg.temp_hi_c, color: "#b91c1c" }] });
    drawChart($("#chS", v), S.map(s => [s.t, s.sq]), { color: "#6d28d9", span: sp, min: 0, max: 100, lines: [{ v: cfg.squeeze_warn, color: "#b45309" }, { v: cfg.squeeze_bad, color: "#b91c1c" }] });
    drawChart($("#chB", v), S.map(s => [s.t, s.bat]), { color: "#15803d", span: sp, min: 0, max: 100 });
    $("#lerr", v).textContent = live.lastErr ? "Last poll: " + live.lastErr : "";
    const rb = $("#rec", v); if (live.rec) rb.innerHTML = I("rec") + " Recording… (" + live.rec.length + ")"; $("#csv", v).disabled = !(live.rec && live.rec.length);
  };
  live.redraw();
  const ro = new ResizeObserver(() => live.redraw()); ro.observe(v); cleanup.push(() => { ro.disconnect(); live.redraw = null; });
  $("#go", v).onclick = () => {
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    else { if (!B.connected) return toast("Connect a berry first"); live.from = null; live.timer = setInterval(liveTick, 2000); liveTick(); }
    route();
  };
  $("#kOn", v).onchange = e => live.knocksOn = e.target.checked;
  live.knocksOn = $("#kOn", v).checked;
  $("#span", v).onchange = e => { store.set("span", +e.target.value); live.redraw(); };
  $("#rec", v).onclick = () => { if (live.rec) { live.recDone = live.rec; live.rec = null; } else { live.rec = [] ; live.recDone = null; if (!live.timer) $("#go", v).click(); } route(); };
  $("#csv", v).onclick = () => { const r = live.rec || live.recDone || []; saveFile(`berry-live-${stamp()}.csv`, "time_iso,unix_s,source,peak_g,temp_c,squeeze_pct,battery_pct,flags\n" + r.join("\n") + "\n"); };
  $("#csv", v).disabled = !((live.rec && live.rec.length) || (live.recDone && live.recDone.length));
  $("#clr", v).onclick = () => { live.samples = []; live.knocks = []; live.redraw(); };
};

/* =================== 4. Config editor =================== */
const CFG_FIELDS = [
  ["log_interval_s", "Log interval (s)", 5, 3600, 1, "How often the berry writes a row (default 60)."],
  ["upload_interval_s", "Upload interval (s)", 60, 86400, 1, "Hotspot sync period. Everyone uses 480 = 8 min."],
  ["shock_warn_g", "Knock warning (g)", 0.2, 16, 0.1, "Knock above this is logged at once as an event."],
  ["shock_bad_g", "Knock bad (g)", 0.2, 16, 0.1, "Knock above this blinks the LED and raises an alert."],
  ["temp_lo_c", "Temperature low (°C)", -40, 60, 0.5, "Below this = too cold."],
  ["temp_hi_c", "Temperature high (°C)", -40, 80, 0.5, "Above this = too warm."],
  ["squeeze_warn", "Squeeze warning (%)", 1, 100, 1, "Lid pressure warning, % of calibrated range."],
  ["squeeze_bad", "Squeeze bad (%)", 1, 100, 1, "Lid pressure that bruises fruit."]
];
const CFG_DEFAULT = { log_interval_s: 60, upload_interval_s: 480, shock_warn_g: 3, shock_bad_g: 6, temp_lo_c: 0, temp_hi_c: 10, squeeze_warn: 40, squeeze_bad: 70, led: true };
let cfgFetch = { busy: false, at: 0 };
VIEWS.config = v => {
  if (B.connected && !cfgFetch.busy && Date.now() - cfgFetch.at > 3000) {   // config comes only from a full INFO read
    cfgFetch.busy = true;
    B.getFullInfo().then(() => { cfgFetch.at = Date.now(); cfgFetch.busy = false; if (location.hash === "#/config") route(); }, () => { cfgFetch.at = Date.now(); cfgFetch.busy = false; });
  }
  const c = { ...CFG_DEFAULT, ...(B.info?.config || {}) };
  v.innerHTML = head("Config editor", "Read the berry's settings from INFO, edit, and push them over Bluetooth") + needBerry() + `
  <div class="cols2"><div class="card ${B.connected ? "" : "need"}"><h3>Settings ${B.info ? `<span class="pill">cfg_ver ${esc(B.info.cfg_ver)}</span>` : ""}</h3>
    <div class="formgrid" style="margin-top:12px">${CFG_FIELDS.map(([k, l, mn, mx, st, h]) => `<div class="field"><label for="c_${k}">${esc(l)}</label>
      <input type="number" id="c_${k}" min="${mn}" max="${mx}" step="${st}" value="${esc(c[k])}"><div class="hint">${esc(h)} <span class="mono">${mn}–${mx}</span></div></div>`).join("")}
      <div class="field"><label>Status LED</label><label class="inline"><input type="checkbox" id="c_led" ${c.led ? "checked" : ""}> blink on each log / knock</label></div></div>
    <div class="row" style="margin-top:6px"><label class="inline">cfg_ver <input type="number" id="cver" style="width:110px" value="${esc((B.info?.cfg_ver || 1) + 1)}"></label>
      <label class="inline"><input type="checkbox" id="cloud" ${session ? "checked" : "disabled"}> also save to the cloud ${session ? "" : "(sign in first)"}</label></div>
    <div class="notice warn tiny" style="margin:12px 0">On each hotspot sync the berry takes the cloud's settings when the cloud's cfg_ver differs from its own. Save to the cloud too (it picks the next cfg_ver) or the berry may switch back.</div>
    <div class="row"><button class="btn" id="push">Push to berry</button><button class="btn ghost" id="reload">Reload from berry</button><button class="btn ghost" id="defs">Defaults</button><span class="grow"></span><button class="btn sm ghost" id="exp">Export JSON</button></div>
    <pre class="term tiny" id="cOut" style="margin-top:12px;min-height:50px"></pre></div>
  <div><div class="card ${B.connected ? "" : "need"}" style="margin-bottom:18px"><h3>Squeeze sensor calibration</h3>
    <p class="small muted">1. Nothing on the lid sensor → <b>Set zero</b>. 2. Press as hard as a fully loaded crate lid → <b>Set full</b>. The berry stores the raw readings.</p>
    <div class="row"><button class="btn ghost" id="z">Set zero</button><button class="btn ghost" id="f">Set full</button><span class="grow"></span><span class="kpi" id="sqNow">${B.info?.sq != null ? B.info.sq + "<small> %</small>" : "—"}</span></div>
    <div class="kv" style="margin-top:12px"><b>Zero raw</b><span id="zr" class="mono">${esc(store.get("calZero", "—"))}</span><b>Full raw</b><span id="fr" class="mono">${esc(store.get("calFull", "—"))}</span></div></div>
  <div class="card"><h3>Preview</h3><pre class="term tiny" id="prev"></pre></div></div></div>`;
  const read = () => { const o = {}; for (const [k, , mn, mx] of CFG_FIELDS) { const x = +$("#c_" + k, v).value; o[k] = Math.min(mx, Math.max(mn, x)); } o.led = $("#c_led", v).checked; return o; };
  const prev = () => { $("#prev", v).textContent = JSON.stringify({ cmd: "config", config: read(), cfg_ver: +$("#cver", v).value }, null, 2); };
  $$("input", v).forEach(i => i.addEventListener("input", prev)); prev();
  const out = s => $("#cOut", v).textContent = fmtT(Date.now()) + "  " + s + "\n" + $("#cOut", v).textContent;
  $("#defs", v).onclick = () => { for (const [k] of CFG_FIELDS) $("#c_" + k, v).value = CFG_DEFAULT[k]; $("#c_led", v).checked = CFG_DEFAULT.led; prev(); };
  $("#reload", v).onclick = e => withBusy(e.target, "Reading…", () => B.getFullInfo()).then(() => route(), () => {});
  $("#exp", v).onclick = () => saveFile(`berry-config-${B.info?.id || "x"}-${stamp()}.json`, JSON.stringify({ config: read(), cfg_ver: +$("#cver", v).value }, null, 2));
  $("#push", v).onclick = e => withBusy(e.target, "Pushing…", async () => {
    const cfg = read(); let ver = +$("#cver", v).value;
    if (cfg.shock_bad_g < cfg.shock_warn_g) throw new Error("Knock bad must be ≥ knock warning");
    if (cfg.temp_hi_c <= cfg.temp_lo_c) throw new Error("Temperature high must be above low");
    if ($("#cloud", v).checked && session) {
      const r = await api(`/devices/${B.info.id}/config`, { body: { config: cfg } });
      ver = r.device.cfg_ver; out(`cloud saved, cfg_ver ${ver}`);
    }
    await B.setConfig(cfg, ver); out(`berry accepted config (cfg_ver ${ver})`);
    await B.getFullInfo(); route(); toast("Config saved on the berry");
  }).catch(er => out("error: " + er.message));
  const cal = (what, el) => e => withBusy(e.target, "Reading sensor…", async () => { const r = await B.calSqueeze(what); store.set(what === "zero" ? "calZero" : "calFull", r.raw); $(el, v).textContent = r.raw; await B.getInfo().catch(() => {}); $("#sqNow", v).innerHTML = (B.info?.sq ?? "—") + "<small> %</small>"; toast(`Squeeze ${what} set (raw ${r.raw})`); }).catch(() => {});
  $("#z", v).onclick = cal("zero", "#zr"); $("#f", v).onclick = cal("full", "#fr");
};

/* =================== 5. Hotspot =================== */
VIEWS.hotspot = v => {
  const saved = store.get("ssids", ["", "", ""]);
  v.innerHTML = head("Hotspot", "Up to 3 hotspots (slot 0 is tried first). The berry syncs over them every 8 minutes.") + needBerry() + `
  <div class="cols2"><div class="card ${B.connected ? "" : "need"}"><h3>Saved hotspots <span class="pill">${B.info ? esc(B.info.wifi) + " / 3 on the berry" : "—"}</span></h3>
    ${[0, 1, 2].map(s => `<div class="row" style="margin:12px 0;align-items:flex-end"><div style="width:58px"><span class="pill">slot ${s}</span></div>
      <div class="grow"><label>Name (SSID)</label><input id="ss${s}" value="${esc(saved[s] || "")}" placeholder="${s === 0 ? "Driver's phone hotspot" : "optional"}" maxlength="32"></div>
      <div class="grow"><label>Password</label><input id="pw${s}" type="password" placeholder="8+ characters" maxlength="64"></div>
      <button class="btn sm ghost" data-eye="${s}" title="Show password">${I("eye")}</button><button class="btn sm" data-save="${s}">Save</button><button class="btn sm danger" data-clr="${s}" title="Remove this slot">${I("x")}</button></div>`).join("")}
    <p class="tiny muted">The berry does not report saved names or passwords back (only how many). Names you save here are remembered on this computer for convenience; passwords are not.</p></div>
  <div><div class="card ${B.connected ? "" : "need"}" style="margin-bottom:18px"><h3>Test the hotspot</h3><p class="small muted">The berry tries its saved hotspots now (up to 12 s each), sets its clock from the internet and disconnects again.</p>
    <button class="btn leaf" id="test">${I("wifi")} Run wifitest</button><div id="tRes" style="margin-top:14px"></div></div>
    <div class="card"><h3>Tips</h3><ul class="small muted"><li>The berry only sees <b>2.4 GHz</b>. On iPhone turn on “Maximise Compatibility”; on Android choose 2.4 GHz band.</li>
      <li>Keep the hotspot name and password simple (no emoji).</li><li>The driver keeps the hotspot on for the whole trip; when it's missing the berry logs <span class="flag l">hotspot lost</span> and later <span class="flag b">hotspot back</span>.</li></ul></div></div></div>`;
  $$("[data-eye]", v).forEach(b => b.onclick = () => { const i = $("#pw" + b.dataset.eye, v); i.type = i.type === "password" ? "text" : "password"; });
  const doSave = (s, ssid, pass) => withBusy($(`[data-save="${s}"]`, v), "Saving…", async () => {
    if (ssid && pass && pass.length < 8) throw new Error("Hotspot passwords are at least 8 characters");
    await B.setWifi(ssid, pass, s); saved[s] = ssid; store.set("ssids", saved); await B.getInfo().catch(() => {});
    toast(ssid ? `Slot ${s} saved: ${ssid}` : `Slot ${s} cleared`); route();
  }).catch(() => {});
  $$("[data-save]", v).forEach(b => b.onclick = () => { const s = +b.dataset.save, ss = $("#ss" + s, v).value.trim(); if (!ss) return toast("Enter the hotspot name"); doSave(s, ss, $("#pw" + s, v).value); });
  $$("[data-clr]", v).forEach(b => b.onclick = async () => { const s = +b.dataset.clr; if (await confirmBox(`Remove slot ${s}?`, "The berry forgets this hotspot.", "Remove", true)) doSave(s, "", ""); });
  $("#test", v).onclick = e => withBusy(e.target, "Testing (up to 40 s)…", async () => {
    const t0 = Date.now(); const r = await B.testWifi(); const s = ((Date.now() - t0) / 1000).toFixed(1);
    $("#tRes", v).innerHTML = r.ok ? `<div class="notice ok">${I("check-circle")} Connected in ${s} s · IP <b class="mono">${esc(r.ip)}</b> · clock ${r.time_ok ? "set from the internet" : "<b>not set</b>"}</div>`
      : `<div class="notice bad">${I("x-circle")} Could not reach any saved hotspot (${s} s). Check the name/password, that it's 2.4 GHz and switched on, and that the berry is near the phone.</div>`;
    await B.getInfo().catch(() => {});
  }).catch(er => $("#tRes", v).innerHTML = `<div class="notice">${esc(er.message)}</div>`);
};

/* =================== 6. Log =================== */
const logState = { rows: [], upto: null, src: "" };
VIEWS.log = v => {
  const R = logState.rows;
  const st = R.length ? (() => { const gs = R.map(r => r[1]), ts = R.map(r => r[2]).filter(x => x != null);
    return { from: R[0][0], to: R[R.length - 1][0], knocks: R.filter(r => r[5] & 1).length, maxg: Math.max(...gs), tmin: ts.length ? Math.min(...ts) : null, tmax: ts.length ? Math.max(...ts) : null,
      lost: R.filter(r => r[5] & 4).length, back: R.filter(r => r[5] & 8).length }; })() : null;
  v.innerHTML = head("Log", "Pull the berry's rows over Bluetooth, inspect, export, or upload to the cloud") + needBerry() + `
  <div class="card" style="margin-bottom:16px"><div class="row">
    <button class="btn ${B.connected ? "" : "need"}" id="dU">Dump unsent${B.info ? ` (${esc(B.info.unsent)})` : ""}</button><button class="btn ghost ${B.connected ? "" : "need"}" id="dA">Dump all${B.info ? ` (${esc(B.info.rows)})` : ""}</button>
    <label class="btn ghost" style="margin:0">Open CSV…<input type="file" id="csvIn" accept=".csv,text/csv" class="hide"></label>
    <span class="grow"></span><span class="small muted" id="prog"></span></div>
    <div class="bar hide" id="pbar" style="margin-top:12px"><i style="width:0"></i></div></div>
  ${R.length ? `<div class="stats" style="margin-bottom:16px">
    <div class="stat"><div class="l">Rows</div><div class="v">${R.length}</div><div class="tiny muted">${esc(logState.src)}</div></div>
    <div class="stat"><div class="l">Time span</div><div class="v" style="font-size:15px">${fmtDT(st.from)}<br>→ ${fmtDT(st.to)}</div></div>
    <div class="stat"><div class="l">Knocks · max g</div><div class="v">${st.knocks} · ${st.maxg.toFixed(2)}</div></div>
    <div class="stat"><div class="l">Temp · hotspot lost/back</div><div class="v" style="font-size:18px">${st.tmin != null ? st.tmin.toFixed(1) + "–" + st.tmax.toFixed(1) + " °C" : "—"} · ${st.lost}/${st.back}</div></div></div>
  <div class="card" style="margin-bottom:16px"><div class="row">
    <button class="btn ghost" id="csv">${I("download")} Export CSV</button><button class="btn ghost" id="json">${I("download")} JSON</button>
    ${logState.upto != null ? `<button class="btn ghost ${B.connected ? "" : "need"}" id="ack" title="Tell the berry these rows are safely stored">${I("check")} Mark sent on berry (ack ${esc(logState.upto)})</button>` : ""}
    <span class="grow"></span>
    ${session ? `<button class="btn leaf" id="up">${I("cloud")} Upload to cloud${B.info ? " as " + esc(B.info.id) : ""}</button>` : `<a class="btn ghost" href="#/account">Sign in to upload</a>`}</div>
    <div id="upRes" class="small" style="margin-top:10px"></div></div>
  <div class="tablewrap"><table class="t"><thead><tr><th>#</th><th>Time</th><th>Peak g</th><th>Temp °C</th><th>Squeeze %</th><th>Battery %</th><th>Flags</th></tr></thead><tbody>
    ${R.slice(-2000).map((r, k) => `<tr><td class="muted">${R.length > 2000 ? R.length - 2000 + k + 1 : k + 1}</td><td>${fmtDT(r[0])}</td><td style="${r[1] >= (B.info?.config?.shock_warn_g || 3) ? "color:var(--bad);font-weight:700" : ""}">${(+r[1]).toFixed(2)}</td><td>${r[2] ?? "—"}</td><td>${r[3] ?? "—"}</td><td>${r[4] ?? "—"}</td><td>${flagsHtml(r[5])}</td></tr>`).join("")}
  </tbody></table></div>${R.length > 2000 ? `<p class="tiny muted">Showing the newest 2000 of ${R.length} rows. Export has all.</p>` : ""}`
  : `<div class="card empty"><div class="big">${I("file")}</div>Dump the berry's log, or open a CSV you exported earlier.</div>`}`;
  const dump = all => e => withBusy(e.target, "Dumping…", async () => {
    const pb = $("#pbar", v); pb.classList.remove("hide"); const total = all ? (B.info?.rows || 0) : (B.info?.unsent || 0); const t0 = Date.now();
    const d = await B.dump(all ? 0 : null, n => { $("#prog", v).textContent = `${n} rows · ${((Date.now() - t0) / 1000).toFixed(1)} s`; if (total) pb.firstChild.style.width = Math.min(100, n / total * 100) + "%"; });
    d.rows.sort((a, b) => a[0] - b[0]);
    Object.assign(logState, { rows: d.rows, upto: d.upto, src: (all ? "all rows" : "unsent rows") + " from " + (B.info?.id || "berry") });
    toast(`${d.rows.length} rows in ${((Date.now() - t0) / 1000).toFixed(1)} s`); route();
  }).catch(() => {});
  $("#dU", v).onclick = dump(false); $("#dA", v).onclick = dump(true);
  $("#csvIn", v).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const lines = (await readText(f)).trim().split(/\r?\n/); const h = lines.shift().split(",");
    const ix = n => h.indexOf(n), num = x => x === "" || x == null ? null : +x;
    const iT = ix("unix_s") >= 0 ? ix("unix_s") : 0, iG = ix("peak_g") >= 0 ? ix("peak_g") : 1;
    const rows = lines.map(l => l.split(",")).map(c => [Math.round(+c[iT]), +c[iG], num(c[ix("temp_c")]), num(c[ix("squeeze_pct")]), num(c[ix("battery_pct")]), +(c[ix("flags")] || 0)]).filter(r => r[0] > 1e9);
    Object.assign(logState, { rows, upto: null, src: f.name }); toast(rows.length + " rows loaded"); route();
  };
  if (!R.length) return;
  $("#csv", v).onclick = () => saveFile(`berry-log-${B.info?.id || "rows"}-${stamp()}.csv`, rowsCsv(R));
  $("#json", v).onclick = () => saveFile(`berry-log-${B.info?.id || "rows"}-${stamp()}.json`, JSON.stringify({ device: B.info?.id, rows: R }, null, 0));
  const ackB = $("#ack", v); if (ackB) ackB.onclick = async e => { if (await confirmBox("Mark these rows as sent?", `The berry stops offering rows up to seq ${logState.upto} for upload. Only do this when they are stored safely (uploaded or saved).`, "Mark sent")) withBusy(e.target, "Acking…", async () => { await B.ack(logState.upto); await B.getInfo(); toast("Berry updated"); route(); }).catch(() => {}); };
  const up = $("#up", v); if (up) up.onclick = e => withBusy(e.target, "Uploading…", async () => {
    let id = B.info?.id; const devs = await myDevices();
    if (!id || !devs.find(d => d.id === id)) {
      id = await pickDevice(devs, id ? `The connected berry ${id} is not on your account. Upload to which berry?` : "Upload to which berry?"); if (!id) return;
    }
    let acc = 0; for (let k = 0; k < R.length; k += 5000) { const r = await api(`/devices/${id}/upload`, { body: { rows: R.slice(k, k + 5000), fw: B.info?.fw, bat: B.info?.bat } }); acc += r.accepted || 0; $("#upRes", v).textContent = `Uploaded ${Math.min(R.length, k + 5000)} / ${R.length}…`; }
    $("#upRes", v).innerHTML = `<span class="pill ok">${I("check")}Done</span> Cloud accepted <b>${acc}</b> new rows for ${esc(id)} (duplicates are skipped).` + (logState.upto != null && B.connected ? " You can now mark them sent on the berry." : "");
  }).catch(er => $("#upRes", v).innerHTML = `<span style="color:var(--bad)">${esc(er.message)}</span>`);
};
function pickDevice(devs, title) {
  return new Promise(res => {
    if (!devs.length) { toast("No berries on your account yet — pair one first."); return res(null); }
    modal(`<h3>${esc(title)}</h3><select id="pd">${devs.map(d => `<option value="${d.id}">${esc(d.name)} · ${d.id}</option>`).join("")}</select>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="pdOk">Use this berry</button></div>`,
      (m, close) => { $("#pdOk", m).onclick = () => { const x = $("#pd", m).value; close(); res(x); }; $$("[data-close]", m).forEach(b => b.addEventListener("click", () => res(null))); });
  });
}

/* =================== 7. Firmware =================== */
const fw = { bin: null, sha: null, version: null, from: "", ota: null, abort: null, usbParts: null };
VIEWS.firmware = v => {
  v.innerHTML = head("Firmware", "Update a berry over Bluetooth (OTA) or flash a board over USB") + `
  <div class="cols2"><div class="card"><h3>${I("bluetooth")} Over Bluetooth (OTA)</h3>
    ${needBerry()}${B.info ? `<p class="small">Berry runs <b>${esc(B.info.fw)}</b> (${esc(B.info.hw)})${B.info.fw_latest ? ` · cloud says latest is <b>${esc(B.info.fw_latest)}</b>` : ""}. Battery ${esc(B.info.bat)} %.</p>` : ""}
    <div class="tabs" id="srcTabs"><button data-src="cloud" class="on">Cloud release</button><button data-src="local">Local .bin file</button></div>
    <div id="srcCloud"><div class="row"><select id="chan" style="width:auto"><option value="stable">stable</option><option value="beta">beta</option></select>
      <input id="model" value="${esc(B.info?.hw || "bt-c3")}" style="width:120px" title="model"><button class="btn ghost" id="chk">Check latest</button><button class="btn ghost" id="dl" disabled>Download &amp; verify</button></div>
      <div id="cloudInfo" class="small" style="margin-top:10px"></div></div>
    <div id="srcLocal" class="hide"><input type="file" id="binIn" accept=".bin,application/octet-stream"><div class="small muted" style="margin-top:6px">The app computes the SHA-256; the berry re-checks it before switching.</div></div>
    <div id="binInfo" class="notice info small hide" style="margin:14px 0"></div>
    <div class="row"><button class="btn" id="go" disabled>Start update</button><button class="btn ghost hide" id="cancel">Cancel</button><span class="grow"></span><span class="small mono" id="spd"></span></div>
    <div class="bar" style="margin:14px 0 6px"><i id="obar" style="width:0"></i></div><div class="row small muted"><span id="opct">0 %</span><span class="grow"></span><span id="oeta"></span></div>
    <pre class="term tiny" id="olog" style="height:150px;margin-top:10px"></pre>
    <p class="tiny muted">Keep the berry within 2 m and the laptop awake. A broken transfer leaves the old firmware running.</p></div>
  <div class="card"><h3>${I("plug")} Over USB (first install / recovery)</h3>
    <p class="small muted">For a blank ESP32-C3 or one that doesn't boot. Plug it in with a USB-C <b>data</b> cable. Close the Serial monitor first (one program per port).</p>
    <div class="tabs" id="usbTabs"><button data-src="cloud" class="on">Cloud full image</button><button data-src="local">Local files</button></div>
    <div id="usbCloud"><button class="btn ghost" id="man">Load /firmware/stable.json</button><div id="manInfo" class="small" style="margin-top:8px"></div></div>
    <div id="usbLocal" class="hide">${[["bootloader", "0x0"], ["partitions", "0x8000"], ["boot_app0", "0xE000"], ["app", "0x10000"]].map(([n, o]) => `<div class="row" style="margin:6px 0"><span style="width:86px" class="small"><b>${n}</b></span>
      <input class="mono" data-off="${n}" value="${o}" style="width:96px"><input type="file" data-file="${n}" accept=".bin" class="grow" style="width:auto"></div>`).join("")}
      <p class="tiny muted">Leave a file empty to skip it. To update only the app on a board that already has a bootloader, pick just “app” at 0x10000.</p></div>
    <div class="row" style="margin:12px 0"><label class="inline">baud <select id="baud" style="width:auto;padding:6px 10px">${[115200, 230400, 460800, 921600].map(b => `<option ${b === 460800 ? "selected" : ""}>${b}</option>`).join("")}</select></label>
      <label class="inline"><input type="checkbox" id="erase"> erase whole flash first (wipes log + pairing)</label></div>
    <div class="row"><button class="btn" id="flash" ${"serial" in navigator ? "" : "disabled"}>Connect &amp; flash</button><button class="btn ghost" id="chip" ${"serial" in navigator ? "" : "disabled"}>Read chip info</button></div>
    ${"serial" in navigator ? "" : `<div class="notice warn small" style="margin-top:10px">Web Serial is not available here — use the BerryTwin desktop app.</div>`}
    <div class="bar" style="margin:14px 0 6px"><i id="ubar" style="width:0"></i></div>
    <pre class="term tiny" id="ulog" style="height:220px"></pre>
    <p class="tiny muted">Can't connect? Hold BOOT, tap RESET (or re-plug), release BOOT, try again.</p></div></div>`;
  const olog = (s, cls = "in") => { const l = $("#olog", v); l.insertAdjacentHTML("beforeend", `<span class="${cls}">${esc(fmtT(Date.now()) + "  " + s)}</span>\n`); l.scrollTop = 1e9; };
  const ulog = (s, cls = "") => { const l = $("#ulog", v); if (!l) return; l.insertAdjacentHTML("beforeend", `<span class="${cls}">${esc(s)}</span>\n`); l.scrollTop = 1e9; };
  const tabs = (id, a, b) => $$(`#${id} button`, v).forEach(t => t.onclick = () => { $$(`#${id} button`, v).forEach(x => x.classList.toggle("on", x === t)); $(a, v).classList.toggle("hide", t.dataset.src !== "cloud"); $(b, v).classList.toggle("hide", t.dataset.src === "cloud"); });
  tabs("srcTabs", "#srcCloud", "#srcLocal"); tabs("usbTabs", "#usbCloud", "#usbLocal");
  const showBin = () => {
    const bi = $("#binInfo", v);
    if (!fw.bin) { bi.classList.add("hide"); $("#go", v).disabled = true; return; }
    const magic = new Uint8Array(fw.bin)[0];
    bi.classList.remove("hide");
    bi.innerHTML = `<b>${esc(fw.from)}</b>${fw.version ? " · version " + esc(fw.version) : ""} · ${kb(fw.bin.byteLength)}<br>SHA-256 <span class="mono">${esc(fw.sha)}</span>${magic !== 0xE9 ? `<br><b style="color:var(--bad)">Warning: this does not start with the ESP32 image byte 0xE9 — is it really a firmware .bin?</b>` : ""}`;
    $("#go", v).disabled = !B.connected;
  };
  showBin();
  let latest = null;
  $("#chk", v).onclick = e => withBusy(e.target, "Checking…", async () => {
    const j = await api(`/firmware/latest?channel=${$("#chan", v).value}&model=${encodeURIComponent($("#model", v).value)}${B.info ? "&v=" + encodeURIComponent(B.info.fw) : ""}`, { auth: false });
    latest = j.firmware;
    $("#cloudInfo", v).innerHTML = latest ? `Latest <b>${esc(latest.version)}</b> (${esc(latest.channel)}, ${kb(latest.size)})${j.update === true ? ` <span class="pill warn">newer than the berry</span>` : j.update === false ? ` <span class="pill ok">berry is up to date</span>` : ""}<br><span class="muted">${esc(latest.notes || "")}</span>` : "No release published for this model.";
    $("#dl", v).disabled = !latest;
  }).catch(() => {});
  $("#dl", v).onclick = e => withBusy(e.target, "Downloading…", async () => {
    const buf = await download(latest.url); const sha = await sha256hex(buf);
    if (latest.sha256 && sha !== latest.sha256.toLowerCase()) throw new Error("Download failed its SHA-256 check — not using it");
    if (latest.size && buf.byteLength !== latest.size) throw new Error(`Size mismatch: got ${buf.byteLength}, expected ${latest.size}`);
    Object.assign(fw, { bin: buf, sha, version: latest.version, from: "cloud " + latest.channel });
    olog(`downloaded ${latest.version}, ${buf.byteLength} bytes, SHA-256 verified`); showBin();
  }).catch(er => olog(er.message, "err"));
  $("#binIn", v).onchange = async e => { const f = e.target.files[0]; if (!f) return; const buf = await readFile(f); Object.assign(fw, { bin: buf, sha: await sha256hex(buf), version: (f.name.match(/(\d+\.\d+\.\d+[\w.-]*)/) || [])[1] || null, from: "local file " + f.name }); olog(`loaded ${f.name} (${buf.byteLength} bytes)`); showBin(); };
  $("#go", v).onclick = async e => {
    if (!B.connected) return toast("Connect a berry first");
    if (B.info?.bat != null && B.info.bat < 20 && !(await confirmBox("Low battery", `The berry is at ${B.info.bat} %. An update takes about a minute. Continue?`, "Update anyway"))) return;
    const ctl = new AbortController(); fw.abort = ctl;
    busy(e.target, true, "Updating…"); $("#cancel", v).classList.remove("hide"); const t0 = Date.now();
    olog(`begin: ${fw.bin.byteLength} bytes, sha256 ${fw.sha.slice(0, 16)}…`);
    try {
      const done = await B.ota(fw.bin, fw.sha, (p, bps, sent, chunk) => {
        $("#obar", v).style.width = (p * 100).toFixed(1) + "%"; $("#opct", v).textContent = (p * 100).toFixed(1) + " % · " + kb(sent) + " of " + kb(fw.bin.byteLength);
        $("#spd", v).textContent = (bps / 1024).toFixed(1) + " KB/s · chunk " + chunk; $("#oeta", v).textContent = bps ? "≈ " + Math.round((fw.bin.byteLength - sent) / bps) + " s left" : "";
      }, ctl.signal);
      olog(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${JSON.stringify(done)}`);
      olog("The berry restarts with the new firmware. Reconnect in ~10 s to check.", "sys");
      if (session && fw.version && B.info?.id) api(`/devices/${B.info.id}/firmware-done`, { body: { version: fw.version } }).then(() => olog("cloud record updated to " + fw.version, "sys")).catch(er => olog("cloud: " + er.message, "err"));
      toast("Firmware updated");
    } catch (er) { olog(er.message, "err"); toast(er.message, 6000); }
    busy(e.target, false); $("#cancel", v).classList.add("hide"); fw.abort = null;
  };
  $("#cancel", v).onclick = () => fw.abort && fw.abort.abort();

  /* USB flashing with esptool-js */
  $("#man", v).onclick = e => withBusy(e.target, "Downloading…", async () => {
    const r = await request({ url: "/firmware/stable.json" }); if (!r.json) throw new Error("Could not read stable.json (HTTP " + r.status + ")");
    const man = r.json.usb_flash; const parts = [];
    for (const p of man.parts) {
      const buf = await download(p.file); const sha = await sha256hex(buf);
      if (p.sha256 && sha !== p.sha256) throw new Error(p.file + " failed its SHA-256 check");
      parts.push({ name: p.file.split("/").pop(), address: p.offset, buf }); ulog(`ok  ${p.file} @0x${p.offset.toString(16)} (${buf.byteLength} bytes) SHA-256 ok`, "in");
    }
    fw.usbParts = parts; $("#manInfo", v).innerHTML = `<span class="pill ok">ready</span> BerryTwin ${esc(man.version)} for ${esc(man.chip)} — ${parts.length} parts`;
  }).catch(er => ulog("error: " + er.message, "err"));
  if (fw.usbParts) $("#manInfo", v).innerHTML = `<span class="pill ok">ready</span> ${fw.usbParts.length} parts loaded`;
  const localParts = async () => {
    const parts = [];
    for (const n of ["bootloader", "partitions", "boot_app0", "app"]) {
      const f = $(`[data-file="${n}"]`, v).files[0]; if (!f) continue;
      const off = parseInt($(`[data-off="${n}"]`, v).value, 16); if (!isFinite(off)) throw new Error("Bad offset for " + n);
      parts.push({ name: f.name, address: off, buf: await readFile(f) });
    }
    return parts;
  };
  const toBStr = buf => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return s; };
  const espSession = async (fn) => {
    if (serialMon.port) throw new Error("Close the Serial monitor first (it is using the port)");
    const { ESPLoader, Transport } = window.esptoolJS;
    const port = await navigator.serial.requestPort();
    const transport = new Transport(port, true);
    const term = { clean() {}, writeLine: s => ulog(s), write: s => ulog(s) };
    const loader = new ESPLoader({ transport, baudrate: +$("#baud", v).value, terminal: term });
    try { const chip = await loader.main(); ulog("Connected: " + chip, "sys"); await fn(loader, transport); }
    finally { try { await transport.disconnect(); } catch {} }
  };
  $("#chip", v).onclick = e => withBusy(e.target, "Connecting…", () => espSession(async (loader) => {
    try { ulog("MAC " + await loader.chip.readMac(loader), "sys"); } catch {}
    try { const id = await loader.readFlashId(); ulog("Flash id 0x" + id.toString(16) + " · size " + (loader.DETECTED_FLASH_SIZES?.[(id >> 16) & 0xff] || "?"), "sys"); } catch {}
    try { await loader.after("hard_reset"); } catch {}
  })).catch(er => ulog("error: " + er.message, "err"));
  $("#flash", v).onclick = e => withBusy(e.target, "Flashing…", async () => {
    const useCloud = $("#usbTabs .on", v).dataset.src === "cloud";
    const parts = useCloud ? fw.usbParts : await localParts();
    if (!parts || !parts.length) throw new Error(useCloud ? "Load stable.json first" : "Pick at least one file");
    if ($("#erase", v).checked && !(await confirmBox("Erase the whole flash?", "This wipes the log, saved hotspots and pairing on this board.", "Erase and flash", true))) return;
    const t0 = Date.now();
    await espSession(async (loader, transport) => {
      const fileArray = parts.map(p => ({ data: toBStr(p.buf), address: p.address }));
      await loader.writeFlash({ fileArray, flashSize: "keep", flashMode: "keep", flashFreq: "keep", eraseAll: $("#erase", v).checked, compress: true,
        reportProgress: (i, w, t) => { $("#ubar", v).style.width = ((i + w / t) / fileArray.length * 100).toFixed(1) + "%"; } });
      try { await loader.after("hard_reset"); } catch { try { await transport.setRTS(true); await sleep(100); await transport.setRTS(false); } catch {} }
    });
    ulog(`Done in ${((Date.now() - t0) / 1000).toFixed(0)} s. The board restarts. Pair it from the Dashboard (Berries).`, "in"); toast("Flashed");
  }).catch(er => ulog("error: " + er.message, "err"));
};

/* =================== 8. Serial monitor =================== */
const serialMon = { port: null, reader: null, lines: [], partial: "", baud: 115200, boot: null, uploads: 0 };
async function serialOpen(baud) {
  const port = await navigator.serial.requestPort();
  await port.open({ baudRate: baud, bufferSize: 65536 });
  Object.assign(serialMon, { port, baud });
  serialPush("sys", `opened at ${baud} baud`);
  (async () => {
    const dec = new TextDecoder();
    while (serialMon.port === port && port.readable) {
      const reader = port.readable.getReader(); serialMon.reader = reader;
      try {
        for (;;) { const { value, done } = await reader.read(); if (done) break; serialData(dec.decode(value, { stream: true })); }
      } catch (e) { serialPush("err", "read error: " + e.message); } finally { try { reader.releaseLock(); } catch {} }
      if (serialMon.closing) break;
      await sleep(200);
    }
  })();
}
function serialData(s) {
  serialMon.partial += s; const parts = serialMon.partial.split(/\r?\n/); serialMon.partial = parts.pop();
  for (const l of parts) serialPush("rx", l);
  if (serialMon.partial.length > 400) { serialPush("rx", serialMon.partial); serialMon.partial = ""; }
}
function serialPush(kind, text) {
  const e = { t: Date.now(), kind, text };
  const m = text.match(/BerryTwin (\S+) id (\S+) boot (\d+) mpu (\d) paired (\d)/); if (m) { serialMon.boot = { fw: m[1], id: m[2], boot: m[3], mpu: m[4] === "1", paired: m[5] === "1", t: e.t }; e.hl = true; }
  if (/^upload: /.test(text)) serialMon.uploads++;
  serialMon.lines.push(e); if (serialMon.lines.length > 20000) serialMon.lines.splice(0, 5000);
  serialMon.onLine && serialMon.onLine(e);
}
async function serialClose() {
  const p = serialMon.port; if (!p) return; serialMon.closing = true;
  try { await serialMon.reader?.cancel(); } catch {} await sleep(50);
  try { await p.close(); } catch {} serialMon.port = null; serialMon.closing = false; serialPush("sys", "closed");
}
VIEWS.serial = v => {
  const S = serialMon, open = !!S.port;
  v.innerHTML = head("Serial monitor", "USB serial from the berry board (boot line, upload results)") + `
  <div class="card" style="margin-bottom:14px"><div class="row">
    ${open ? `<span class="pill ok"><span class="dot on"></span> ${S.baud} baud</span><button class="btn ghost" id="close">Disconnect</button>
      <button class="btn ghost" id="rst" title="Pulse RTS (EN) with DTR high — normal restart">${I("rotate")} Reset</button><button class="btn ghost" id="rstb" title="Restart into the ROM download mode (for flashing)">Reset to bootloader</button>`
    : `<button class="btn" id="open" ${"serial" in navigator ? "" : "disabled"}>${I("plug")} Connect</button><label class="inline">baud <select id="baud" style="width:auto;padding:6px 10px">${[9600, 57600, 115200, 230400, 460800, 921600].map(b => `<option ${b === S.baud ? "selected" : ""}>${b}</option>`).join("")}</select></label>`}
    <span class="grow"></span><label class="inline"><input type="checkbox" id="ts" ${store.get("serTs", true) ? "checked" : ""}> timestamps</label><label class="inline"><input type="checkbox" id="as" checked> autoscroll</label>
    <input id="flt" placeholder="filter…" style="width:150px;padding:7px 10px"><button class="btn sm ghost" id="clr">Clear</button><button class="btn sm ghost" id="save">Save log</button></div>
    ${"serial" in navigator ? "" : `<div class="notice warn small" style="margin-top:10px">Web Serial is not available here — use the BerryTwin desktop app.</div>`}
    <div class="row small" style="margin-top:10px" id="bootInfo"></div></div>
  <div class="term" id="term" style="height:calc(100vh - 330px);min-height:280px"></div>
  <div class="row" style="margin-top:10px"><input id="tx" class="mono grow" placeholder="Send text to the board…" ${open ? "" : "disabled"}>
    <select id="eol" style="width:auto"><option value="\n">LF</option><option value="\r\n">CR+LF</option><option value="">none</option></select><button class="btn ghost" id="send" ${open ? "" : "disabled"}>Send</button></div>`;
  const term = $("#term", v);
  const line = e => { const ts = $("#ts", v).checked ? `<span class="ts">${fmtT(e.t)}</span> ` : ""; const c = e.kind === "rx" ? "" : e.kind === "tx" ? "out" : e.kind === "err" ? "err" : "sys"; return `<div class="${c}${e.hl ? " hl" : ""}">${ts}${esc(e.text)}</div>`; };
  const okF = e => { const f = $("#flt", v).value.toLowerCase(); return !f || e.text.toLowerCase().includes(f); };
  const bootInfo = () => { const b = S.boot; $("#bootInfo", v).innerHTML = b ? `Last boot: <span class="pill">fw ${esc(b.fw)}</span><span class="pill">id ${esc(b.id)}</span><span class="pill">boot #${esc(b.boot)}</span><span class="pill ${b.mpu ? "ok" : "bad"}">mpu ${b.mpu ? "ok" : "missing"}</span><span class="pill ${b.paired ? "ok" : "warn"}">${b.paired ? "paired" : "not paired"}</span><span class="pill">${S.uploads} upload lines</span>` : `<span class="muted">Waiting for the boot line “BerryTwin &lt;fw&gt; id &lt;id&gt; …” — press Reset.</span>`; };
  const redraw = () => { term.innerHTML = S.lines.filter(okF).slice(-3000).map(line).join(""); term.scrollTop = 1e9; bootInfo(); };
  redraw();
  S.onLine = e => { if (!okF(e)) return; term.insertAdjacentHTML("beforeend", line(e)); while (term.childElementCount > 3000) term.firstChild.remove(); if ($("#as", v).checked) term.scrollTop = 1e9; if (e.hl) bootInfo(); };
  cleanup.push(() => S.onLine = null);
  $("#ts", v).onchange = e => { store.set("serTs", e.target.checked); redraw(); }; $("#flt", v).oninput = redraw;
  $("#clr", v).onclick = () => { S.lines = []; redraw(); };
  $("#save", v).onclick = () => saveFile(`berry-serial-${stamp()}.log`, S.lines.map(e => `${new Date(e.t).toISOString()} ${e.kind === "rx" ? "" : "[" + e.kind + "] "}${e.text}`).join("\n") + "\n");
  if (!open) { const o = $("#open", v); if (o) o.onclick = e => withBusy(e.target, "Opening…", () => serialOpen(+$("#baud", v).value)).then(() => route(), () => {}); return; }
  $("#close", v).onclick = async () => { await serialClose(); route(); };
  const sig = o => S.port.setSignals(o);
  $("#rst", v).onclick = async () => { try { await sig({ dataTerminalReady: false, requestToSend: true }); await sleep(120); await sig({ dataTerminalReady: false, requestToSend: false }); serialPush("sys", "reset (RTS pulse)"); } catch (e) { serialPush("err", e.message); } };
  $("#rstb", v).onclick = async () => { try {
    await sig({ requestToSend: false, dataTerminalReady: false }); await sleep(100); await sig({ dataTerminalReady: true, requestToSend: false }); await sleep(100);
    await sig({ requestToSend: true, dataTerminalReady: false }); await sleep(100); await sig({ requestToSend: false, dataTerminalReady: false }); serialPush("sys", "reset into download mode (expect “waiting for download”)"); } catch (e) { serialPush("err", e.message); } };
  const send = async () => { const t = $("#tx", v).value; const w = S.port.writable.getWriter(); try { await w.write(new TextEncoder().encode(t + $("#eol", v).value)); serialPush("tx", t); $("#tx", v).value = ""; } finally { w.releaseLock(); } };
  $("#send", v).onclick = send; $("#tx", v).onkeydown = e => { if (e.key === "Enter") send(); };
};
if (navigator.serial) navigator.serial.addEventListener("disconnect", e => { if (serialMon.port && e.target === serialMon.port) { serialMon.port = null; serialPush("err", "device unplugged"); if (location.hash === "#/serial") route(); } });

/* =================== 9. Simulator =================== */
const ROUTE = [["Mahabaleshwar", 17.9237, 73.6586], ["Panchgani", 17.9250, 73.8000], ["Wai", 17.9524, 73.8916], ["Surur", 17.9930, 73.9600], ["Khandala (Satara)", 18.0570, 73.9800], ["Shirwal", 18.1500, 73.9800],
  ["Pune (Katraj)", 18.4529, 73.8652], ["Pune bypass", 18.5700, 73.7700], ["Talegaon", 18.7350, 73.6750], ["Lonavala", 18.7546, 73.4062], ["Khopoli", 18.7860, 73.3450], ["Panvel", 18.9894, 73.1175],
  ["Thane (Ghodbunder)", 19.2700, 72.9700], ["Virar", 19.4560, 72.8800], ["Dahanu", 19.9700, 72.7300], ["Vapi", 20.3893, 72.9106], ["Valsad", 20.5992, 72.9342], ["Navsari", 20.9467, 72.9520],
  ["Surat", 21.1702, 72.8311], ["Ankleshwar", 21.6264, 73.0152], ["Bharuch", 21.7051, 72.9959], ["Vadodara", 22.3072, 73.1812], ["Anand", 22.5645, 72.9289], ["Nadiad", 22.6916, 72.8634], ["Ahmedabad (APMC)", 23.0225, 72.5714]];
const hav = (a, b) => { const R = 6371, d2r = Math.PI / 180, dLa = (b[0] - a[0]) * d2r, dLo = (b[1] - a[1]) * d2r, x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * d2r) * Math.cos(b[0] * d2r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function simulate(o) {
  const R = rng(o.seed), gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += R(); return u - 3; };
  const pts = ROUTE.map(r => [r[1], r[2]]); const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + hav(pts[k - 1], pts[k]) * 1.05);  // waypoints follow the highway; small allowance for bends
  const total = cum[cum.length - 1];
  const at = d => { let k = 1; while (k < cum.length - 1 && cum[k] < d) k++; const f = Math.max(0, Math.min(1, (d - cum[k - 1]) / (cum[k] - cum[k - 1] || 1))); return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * f, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * f, k]; };
  // stops (dhaba / toll / traffic)
  const stops = [{ at: total * 0.27, min: 25, name: "breakfast stop near Pune" }, { at: total * 0.47, min: 15, name: "toll + traffic, Thane" }, { at: total * 0.72, min: 35, name: "lunch near Surat" }];
  const gpsPts = [], dt = o.gpsInterval; let d = 0, t = o.start, stopIdx = 0, stopLeft = 0; const end = o.start + o.hours * 3600;
  const track = [];   // [t, lat, lon, speed, dist, roughness]
  while (t <= end && d < total) {
    let sp;
    if (stopLeft > 0) { sp = 0; stopLeft -= dt; }
    else if (stopIdx < stops.length && d >= stops[stopIdx].at) { stopLeft = stops[stopIdx].min * 60; stopIdx++; sp = 0; }
    else { const ghat = d < 45 || (cum[9] - 10 < d && d < cum[11] + 5); sp = Math.max(8, (ghat ? 32 : o.speed) + gauss() * 9); }
    const [la, lo] = at(d);
    const rough = (d < 45 ? 1.6 : 1) * (sp > 0 ? 1 : 0.2);
    track.push([t, la, lo, sp, d, rough]);
    gpsPts.push([t, +(la + gauss() * 0.00008).toFixed(6), +(lo + gauss() * 0.00008).toFixed(6), +sp.toFixed(1), Math.round(4 + R() * 12)]);
    d += sp * dt / 3600; t += dt;
  }
  const tEnd = track.length ? track[track.length - 1][0] : end;
  // hotspot outages
  const outs = []; for (let k = 0; k < o.outages; k++) { const s = o.start + (0.1 + 0.8 * R()) * (tEnd - o.start); outs.push([s, s + (o.outMin * (0.5 + R())) * 60]); }
  outs.sort((a, b) => a[0] - b[0]);
  const inOut = x => outs.findIndex(w => x >= w[0] && x < w[1]);
  const trackAt = x => track[Math.min(track.length - 1, Math.max(0, Math.round((x - o.start) / dt)))] || [x, 0, 0, 0, 0, 1];
  const rows = []; let bat = o.bat, lostOpen = false, lastLost = -1;
  for (let x = o.start, n = 0; x <= tEnd; x += o.logInterval, n++) {
    const tr = trackAt(x), hour = new Date(x * 1000).getHours() + new Date(x * 1000).getMinutes() / 60;
    let temp = o.cold ? o.tempBase + 1.2 * Math.sin(n / 40) + gauss() * 0.25 : o.tempBase + 7 * Math.sin((hour - 9) / 24 * 2 * Math.PI) + gauss() * 0.4;
    if (o.excursion && x > o.start + (tEnd - o.start) * 0.55 && x < o.start + (tEnd - o.start) * 0.62) temp += 6 + R() * 2;   // door opened / reefer off
    const g = Math.max(0.02, (0.12 + 0.18 * tr[5] * (tr[3] / 60)) * (1 + gauss() * 0.35));
    const sq = Math.max(0, Math.min(100, Math.round(o.sq + gauss() * 3 + (n > 30 && R() < 0.01 ? 25 : 0))));
    bat = Math.max(3, bat - o.drain * o.logInterval / 3600);
    let flags = n === 0 ? 2 : 0;
    const oi = inOut(x);
    if (oi >= 0 && !lostOpen && x - outs[oi][0] >= 0) { flags |= 4; lostOpen = true; lastLost = oi; }
    if (oi < 0 && lostOpen) { flags |= 8; lostOpen = false; }
    rows.push([x, +g.toFixed(2), +temp.toFixed(2), sq, Math.round(bat), flags]);
    // knock events between log rows
    const lam = o.knocks / 3600 * o.logInterval * (tr[3] > 0 ? 1 : 0.1) * (tr[5] > 1 ? 1.8 : 1);
    if (R() < lam) { const kt = x + Math.floor(R() * o.logInterval); if (kt <= tEnd) { const kg = +(o.warn + Math.pow(R(), 2.2) * (o.warn * 2.4)).toFixed(2); rows.push([kt, kg, +temp.toFixed(2), sq, Math.round(bat), 1]); } }
  }
  rows.sort((a, b) => a[0] - b[0]);
  return { rows, gps: gpsPts, outs, stops, total, tEnd, dist: track.length ? track[track.length - 1][4] : 0 };
}
const sim = { res: null, opts: null };
VIEWS.simulator = v => {
  const o = sim.opts || { hours: 16, speed: 55, logInterval: 60, gpsInterval: 60, knocks: 4, warn: 3, cold: true, tempBase: 5, excursion: true, sq: 12, bat: 100, drain: 2.2, outages: 3, outMin: 30, seed: Math.floor(Math.random() * 1e6), endNow: true, startAt: "" };
  const devOpts = cloudCache.devices || [], tripOpts = cloudCache.trips || [];
  v.innerHTML = head("Simulator / test data", "Generate a realistic Mahabaleshwar → Ahmedabad strawberry trip, then export it or send it to the cloud — test the owner app without hardware") + `
  <div class="cols2"><div class="card"><h3>Trip</h3><div class="formgrid" style="margin-top:10px">
    <div class="field"><label>Max duration (h)</label><input type="number" id="hours" value="${o.hours}" min="1" max="48" step="0.5"></div>
    <div class="field"><label>Highway speed (km/h)</label><input type="number" id="speed" value="${o.speed}" min="20" max="90"></div>
    <div class="field"><label>Timing</label><select id="endNow"><option value="1" ${o.endNow ? "selected" : ""}>ends now (shows as recent)</option><option value="0" ${o.endNow ? "" : "selected"}>starts at…</option></select></div>
    <div class="field"><label>Start (if “starts at”)</label><input type="datetime-local" id="startAt" value="${esc(o.startAt)}"></div>
    <div class="field"><label>Log interval (s)</label><input type="number" id="logInterval" value="${o.logInterval}" min="5" max="3600"></div>
    <div class="field"><label>GPS interval (s)</label><input type="number" id="gpsInterval" value="${o.gpsInterval}" min="10" max="600"></div>
    <div class="field"><label>Knock events / hour</label><input type="number" id="knocks" value="${o.knocks}" min="0" max="60" step="0.5"></div>
    <div class="field"><label>Knock warning (g)</label><input type="number" id="warn" value="${o.warn}" min="0.5" max="16" step="0.1"></div>
    <div class="field"><label>Temperature</label><select id="cold"><option value="1" ${o.cold ? "selected" : ""}>cold chain (reefer)</option><option value="0" ${o.cold ? "" : "selected"}>ambient (day/night)</option></select></div>
    <div class="field"><label>Base temp (°C)</label><input type="number" id="tempBase" value="${o.tempBase}" step="0.5"></div>
    <div class="field"><label>Squeeze base (%)</label><input type="number" id="sq" value="${o.sq}" min="0" max="100"></div>
    <div class="field"><label>Battery start / drain %/h</label><div class="row" style="flex-wrap:nowrap"><input type="number" id="bat" value="${o.bat}" min="5" max="100"><input type="number" id="drain" value="${o.drain}" step="0.1" min="0"></div></div>
    <div class="field"><label>Hotspot outages</label><input type="number" id="outages" value="${o.outages}" min="0" max="10"></div>
    <div class="field"><label>Outage length (min, ±50 %)</label><input type="number" id="outMin" value="${o.outMin}" min="5" max="240"></div>
    <div class="field"><label>Random seed</label><input type="number" id="seed" value="${o.seed}"></div></div>
    <label class="inline" style="margin-bottom:12px"><input type="checkbox" id="excursion" ${o.excursion ? "checked" : ""}> include a temperature excursion (door open / reefer off)</label>
    <div class="row"><button class="btn" id="gen">${I("settings")} Generate</button><button class="btn ghost" id="reseed">${I("shuffle")} New seed</button></div></div>
  <div class="card"><h3>Preview</h3><canvas class="mapc" id="map"></canvas><div id="simStats" class="small" style="margin-top:10px">${sim.res ? "" : `<span class="muted">Press Generate.</span>`}</div></div></div>
  <div class="card" style="margin-top:18px" id="outCard"><h3>Use the data</h3>
    <div class="row" style="margin:10px 0 16px"><button class="btn ghost" id="eR" disabled>${I("download")} Readings CSV</button><button class="btn ghost" id="eG" disabled>${I("download")} GPS CSV</button><button class="btn ghost" id="eJ" disabled>${I("download")} JSON (rows + gps)</button><button class="btn ghost" id="toLog" disabled>Open in Log tool</button></div>
    ${session ? `<div class="formgrid"><div class="field"><label>Berry (on ${esc(account?.email || "your account")})</label><select id="sDev">${devOpts.map(d => `<option value="${d.id}">${esc(d.name)} · ${d.id}</option>`).join("") || `<option value="">— loading —</option>`}</select></div>
      <div class="field"><label>Trip for the GPS track</label><select id="sTrip"><option value="__new">+ Create a new test trip</option><option value="">(no GPS upload)</option>${tripOpts.map(t => `<option value="${t.id}">${esc(t.name)} · ${t.status} · ${new Date(t.start).toLocaleDateString("en-IN")}</option>`).join("")}</select></div>
      <div class="field"><label>&nbsp;</label><label class="inline"><input type="checkbox" id="sEnd"> end the trip at the last point</label></div></div>
      <div class="row"><button class="btn leaf" id="upl" disabled>${I("cloud")} Upload to cloud</button><button class="btn sm ghost" id="rel">${I("refresh")} Reload berries &amp; trips</button><span class="small" id="upRes"></span></div>
      <p class="tiny muted" style="margin-top:8px">Readings go to POST /api/devices/&lt;id&gt;/upload (duplicates skipped), the track to POST /api/trips/&lt;id&gt;/gps. A new test trip is named “TEST …” so you can delete it later in the Dashboard.</p>`
    : `<div class="notice info small">To send the data to the cloud, <a href="#/account">sign in</a> as the owner of a berry. Export works offline.</div>`}</div>`;
  const ids = ["hours", "speed", "logInterval", "gpsInterval", "knocks", "warn", "tempBase", "sq", "bat", "drain", "outages", "outMin", "seed"];
  const read = () => { const x = {}; ids.forEach(k => x[k] = +$("#" + k, v).value); x.cold = $("#cold", v).value === "1"; x.excursion = $("#excursion", v).checked; x.endNow = $("#endNow", v).value === "1"; x.startAt = $("#startAt", v).value; return x; };
  const drawMap = () => {
    const cv = $("#map", v), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const la = ROUTE.map(r => r[1]), lo = ROUTE.map(r => r[2]), mnA = Math.min(...la) - 0.3, mxA = Math.max(...la) + 0.3, mnO = Math.min(...lo) - 0.6, mxO = Math.max(...lo) + 0.6;
    const sc = Math.min(W / (mxO - mnO), H / (mxA - mnA)), ox = (W - (mxO - mnO) * sc) / 2, oy = (H - (mxA - mnA) * sc) / 2;
    const P = (a, o2) => [ox + (o2 - mnO) * sc, oy + (mxA - a) * sc];
    g.fillStyle = "#eff6ff"; g.fillRect(0, 0, ox + (72.85 - mnO) * sc, H); // Arabian Sea hint (west)
    g.fillStyle = "#94a3b8"; g.font = "10px Inter,Segoe UI,sans-serif"; g.fillText("Arabian Sea", 6, H - 8);
    g.strokeStyle = "#e2e8f0"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); ROUTE.forEach((r, k) => { const [x, y] = P(r[1], r[2]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    const res = sim.res;
    if (res) {
      g.lineWidth = 3; g.strokeStyle = "#be123c"; g.beginPath(); res.gps.forEach((p, k) => { const [x, y] = P(p[1], p[2]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      const near = t => res.gps[Math.min(res.gps.length - 1, Math.max(0, Math.round((t - res.gps[0][0]) / (sim.opts.gpsInterval))))];
      for (const w of res.outs) { g.strokeStyle = "#b45309"; g.lineWidth = 6; g.beginPath(); res.gps.filter(p => p[0] >= w[0] && p[0] <= w[1]).forEach((p, k) => { const [x, y] = P(p[1], p[2]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
      for (const r of res.rows.filter(r => r[5] & 1)) { const p = near(r[0]); if (!p) continue; const [x, y] = P(p[1], p[2]); g.fillStyle = r[1] >= sim.opts.warn * 2 ? "#9f1239" : "#e11d48"; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
      const lp = res.gps[res.gps.length - 1]; if (lp) { const [x, y] = P(lp[1], lp[2]); g.fillStyle = "#15803d"; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    }
    g.fillStyle = "#0f172a"; g.font = "600 11px Inter,Segoe UI,sans-serif";
    for (const k of [0, 6, 11, 15, 18, 21, ROUTE.length - 1]) { const [x, y] = P(ROUTE[k][1], ROUTE[k][2]); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.fillText(ROUTE[k][0], x + 6, y + 4); }
    g.font = "10px Inter,Segoe UI,sans-serif"; g.fillStyle = "#64748b"; g.textAlign = "right"; g.fillText("red = track · orange = hotspot lost · dots = knocks · green = truck", W - 8, H - 8); g.textAlign = "left";
  };
  const stats = () => {
    const r = sim.res; if (!r) return;
    const kn = r.rows.filter(x => x[5] & 1), ts = r.rows.map(x => x[2]);
    $("#simStats", v).innerHTML = `<div class="kv"><b>Distance</b><span>${r.dist.toFixed(0)} of ${r.total.toFixed(0)} km${r.dist < r.total - 1 ? " (stopped by max duration)" : ""} · ${r.gps.length} GPS points</span>
      <b>Time</b><span>${fmtDT(r.gps[0]?.[0])} → ${fmtDT(r.tEnd)} (${((r.tEnd - r.gps[0]?.[0]) / 3600).toFixed(1)} h)</span>
      <b>Readings</b><span>${r.rows.length} rows · ${kn.length} knock events (max ${kn.length ? Math.max(...kn.map(x => x[1])).toFixed(2) : "—"} g)</span>
      <b>Temperature</b><span>${Math.min(...ts).toFixed(1)} – ${Math.max(...ts).toFixed(1)} °C</span>
      <b>Hotspot</b><span>${r.outs.map(w => `${fmtDT(w[0]).slice(-8, -3)} lost ${Math.round((w[1] - w[0]) / 60)} min`).join(" · ") || "never lost"} (${r.rows.filter(x => x[5] & 4).length} lost / ${r.rows.filter(x => x[5] & 8).length} back flags)</span>
      <b>Stops</b><span>${r.stops.map(s => `${s.name} ${s.min} min`).join(" · ")}</span></div>`;
    ["#eR", "#eG", "#eJ", "#toLog", "#upl"].forEach(s => { const b = $(s, v); if (b) b.disabled = false; });
  };
  const gen = () => {
    const x = read(); x.seed = x.seed || 1;
    const dur = x.hours * 3600;
    if (x.endNow) {
      // simulate once to learn real duration, then shift so the trip ends now
      const probe = simulate({ ...x, start: 0 + 1.7e9 }); const len = probe.tEnd - 1.7e9;
      x.start = Math.floor(Date.now() / 1000 - len);
    } else x.start = x.startAt ? Math.floor(new Date(x.startAt).getTime() / 1000) : Math.floor(Date.now() / 1000 - dur);
    sim.opts = x; sim.res = simulate(x); drawMap(); stats();
  };
  $("#gen", v).onclick = gen;
  $("#reseed", v).onclick = () => { $("#seed", v).value = Math.floor(Math.random() * 1e6); gen(); };
  drawMap(); stats();
  const ro = new ResizeObserver(drawMap); ro.observe($("#map", v)); cleanup.push(() => ro.disconnect());
  $("#eR", v).onclick = () => saveFile(`sim-readings-${stamp()}.csv`, rowsCsv(sim.res.rows));
  $("#eG", v).onclick = () => saveFile(`sim-gps-${stamp()}.csv`, "time_iso,unix_s,lat,lon,speed_kmh,accuracy_m\n" + sim.res.gps.map(p => [new Date(p[0] * 1000).toISOString(), ...p].join(",")).join("\n") + "\n");
  $("#eJ", v).onclick = () => saveFile(`sim-trip-${stamp()}.json`, JSON.stringify({ generated: new Date().toISOString(), opts: sim.opts, rows: sim.res.rows, gps: sim.res.gps, outages: sim.res.outs }, null, 0));
  $("#toLog", v).onclick = () => { Object.assign(logState, { rows: sim.res.rows.slice(), upto: null, src: "simulator (seed " + sim.opts.seed + ")" }); location.hash = "#/log"; };
  if (!session) return;
  const loadLists = async force => {
    try { const [d, t] = await Promise.all([myDevices(force), myTrips(force)]);
      const sd = $("#sDev", v), st = $("#sTrip", v); if (!sd) return; const keepD = sd.value, keepT = st.value;
      sd.innerHTML = d.map(x => `<option value="${x.id}">${esc(x.name)} · ${x.id}</option>`).join("") || `<option value="">no berries on this account</option>`;
      st.innerHTML = `<option value="__new">+ Create a new test trip</option><option value="">(no GPS upload)</option>` + t.map(x => `<option value="${x.id}">${esc(x.name)} · ${x.status} · ${new Date(x.start).toLocaleDateString("en-IN")}</option>`).join("");
      if (keepD) sd.value = keepD; if (keepT) st.value = keepT;
    } catch (e) { $("#upRes", v).textContent = e.message; }
  };
  loadLists(false);
  $("#rel", v).onclick = () => loadLists(true);
  $("#upl", v).onclick = e => withBusy(e.target, "Uploading…", async () => {
    const r = sim.res, id = $("#sDev", v).value, out = $("#upRes", v); if (!id) throw new Error("Pick a berry you own");
    let tripId = $("#sTrip", v).value; const say = s => out.innerHTML = s;
    if (tripId === "__new") {
      const t = await api("/trips", { body: { name: `TEST ${ROUTE[0][0]} → Ahmedabad (sim ${sim.opts.seed})`, from: ROUTE[0][0], to: "Ahmedabad APMC", crop: "Strawberry", vehicle: "SIM-TRUCK", driver: "Simulator", devices: [id], start: r.gps[0][0] * 1000, notes: "Generated by the BerryTwin desktop simulator" } });
      tripId = t.trip.id; cloudCache.trips = null; say(`trip ${tripId} created…`);
    }
    let acc = 0; for (let k = 0; k < r.rows.length; k += 5000) { const j = await api(`/devices/${id}/upload`, { body: { rows: r.rows.slice(k, k + 5000), fw: "sim", bat: r.rows[r.rows.length - 1][4] } }); acc += j.accepted || 0; say(`readings ${Math.min(r.rows.length, k + 5000)}/${r.rows.length}…`); }
    let gp = 0; if (tripId) for (let k = 0; k < r.gps.length; k += 4000) { const j = await api(`/trips/${tripId}/gps`, { body: { points: r.gps.slice(k, k + 4000) } }); gp = j.points ?? gp + Math.min(4000, r.gps.length - k); say(`gps ${Math.min(r.gps.length, k + 4000)}/${r.gps.length}…`); }
    if (tripId && $("#sEnd", v).checked) await api(`/trips/${tripId}/end`, { body: { end: r.tEnd * 1000 } });
    say(`<span class="pill ok">${I("check")}Done</span> ${acc} new readings for ${esc(id)}${tripId ? `, ${r.gps.length} GPS points to trip <b>${esc(tripId)}</b> <a href="#" id="openTrip">open in Dashboard →</a>` : ""}`);
    const ot = $("#openTrip", v); if (ot) ot.onclick = ev => { ev.preventDefault(); showSection("dashboard"); ensureDash("#/trip/" + tripId); };
  }).catch(er => $("#upRes", v).innerHTML = `<span style="color:var(--bad)">${esc(er.message)}</span>`);
};

/* =================== 10. API tester =================== */
const apiHist = store.get("apiHist", []);
VIEWS.api = v => {
  v.innerHTML = head("API tester", esc(BASE) + "/api") + `
  <div class="cols2"><div><div class="card" style="margin-bottom:18px"><h3>Quick checks</h3><div class="qbtns" style="margin-top:10px">
    <button class="btn sm ghost" data-p="GET /api/health">GET /health</button>
    <button class="btn sm ghost" data-p="GET /api/firmware/latest?model=bt-c3&channel=stable">GET /firmware/latest (stable)</button>
    <button class="btn sm ghost" data-p="GET /api/firmware/latest?model=bt-c3&channel=beta">GET /firmware/latest (beta)</button>
    <button class="btn sm ghost" data-p="GET /api/app/latest?platform=desktop&v=${esc(VER)}">GET /app/latest (desktop)</button>
    <button class="btn sm ghost" data-p="GET /api/app/latest?platform=android">GET /app/latest (android)</button>
    <button class="btn sm ghost" data-p="GET /api/app/latest?platform=ios">GET /app/latest (ios)</button>
    <button class="btn sm ghost" data-p="GET /firmware/stable.json">GET /firmware/stable.json</button>
    ${session ? `<button class="btn sm ghost" data-p="GET /api/me">GET /me · auth</button><button class="btn sm ghost" data-p="GET /api/devices">GET /devices · auth</button><button class="btn sm ghost" data-p="GET /api/trips">GET /trips · auth</button><button class="btn sm ghost" data-p="GET /api/alerts">GET /alerts · auth</button>` : ""}</div></div>
  <div class="card"><h3>Custom request</h3><div class="row" style="flex-wrap:nowrap;margin-top:10px"><select id="m" style="width:110px"><option>GET</option><option>POST</option></select><input id="path" class="mono" value="/api/health"></div>
    <textarea id="body" rows="6" class="mono" style="margin-top:10px" placeholder='JSON body for POST, e.g. {"email":"you@example.com"}'></textarea>
    <div class="row" style="margin-top:10px"><button class="btn" id="send">Send</button><label class="inline"><input type="checkbox" id="auth" ${session ? "checked" : "disabled"}> send my session (Authorization)</label></div>
    <h3 class="section-title">History</h3><div id="hist" class="small"></div></div></div>
  <div class="card"><div class="row"><h3 style="margin:0">Response</h3><span class="grow"></span><span id="st"></span><button class="btn sm ghost" id="cp">Copy</button></div>
    <details style="margin:10px 0"><summary class="small muted">headers</summary><pre class="term tiny" id="hdr"></pre></details><pre class="term res" id="res">Send a request.</pre></div></div>`;
  const hist = () => $("#hist", v).innerHTML = apiHist.map((h, k) => `<div><a href="#" data-h="${k}" class="mono">${esc(h.m)} ${esc(h.p)}</a> <span class="muted">${h.s} · ${h.ms} ms</span></div>`).join("") || `<span class="muted">none yet</span>`;
  hist();
  const send = async (m, p, body) => {
    const st = $("#st", v); st.innerHTML = `<span class="spin"></span>`;
    const headers = { "x-bt-client": "desktop-devtools/" + VER }; if (body) headers["content-type"] = "application/json";
    if ($("#auth", v).checked && session) headers.authorization = "Bearer " + session;
    try {
      if (body) JSON.parse(body);
      const r = await request({ method: m, url: p, headers, body: body || null });
      st.innerHTML = `<span class="pill ${r.status < 300 ? "ok" : r.status < 500 ? "warn" : "bad"}">${r.status}</span> <span class="small muted">${r.ms} ms</span>`;
      $("#res", v).textContent = r.json ? JSON.stringify(r.json, null, 2) : r.text; $("#hdr", v).textContent = Object.entries(r.headers || {}).map(([k, x]) => k + ": " + x).join("\n");
      apiHist.unshift({ m, p, b: body, s: r.status, ms: r.ms }); apiHist.splice(12); store.set("apiHist", apiHist); hist();
    } catch (e) { st.innerHTML = `<span class="pill bad">error</span>`; $("#res", v).textContent = e.message + (window.btDev ? "" : "\n\n(In a plain browser the API blocks file:// pages by CORS — the desktop app routes requests through its main process.)"); }
  };
  $$("[data-p]", v).forEach(b => b.onclick = () => { const [m, p] = b.dataset.p.split(" "); $("#m", v).value = m; $("#path", v).value = p; $("#body", v).value = ""; send(m, p); });
  $("#send", v).onclick = () => send($("#m", v).value, $("#path", v).value.trim(), $("#m", v).value === "POST" ? $("#body", v).value.trim() || "{}" : null);
  $("#hist", v).onclick = e => { const a = e.target.closest("[data-h]"); if (!a) return; e.preventDefault(); const h = apiHist[+a.dataset.h]; $("#m", v).value = h.m; $("#path", v).value = h.p; $("#body", v).value = h.b || ""; };
  $("#cp", v).onclick = () => { navigator.clipboard?.writeText($("#res", v).textContent); toast("Copied"); };
};

/* =================== Cloud account =================== */
VIEWS.account = v => {
  if (session && account) {
    v.innerHTML = head("Cloud account", "Owner session used by Log upload, Config cloud save, Simulator and the authenticated API calls") + `
    <div class="cols2"><div class="card"><h3>Signed in</h3><div class="kv" style="margin:12px 0"><b>Email</b><span>${esc(account.email)}</span><b>Name</b><span>${esc(account.name || "—")}</span><b>Org</b><span>${esc(account.org || "—")}</span><b>Role</b><span>${esc(account.role || "—")}</span></div>
      <div class="row"><button class="btn ghost" id="chk">Check session</button><button class="btn danger" id="so">Sign out</button></div><div id="msg" class="small" style="margin-top:10px"></div>
      <p class="tiny muted" style="margin-top:12px">This session belongs to the Developer tools on this computer. The Dashboard keeps its own sign-in.</p></div>
    <div class="card"><h3>Berries &amp; trips</h3><div id="lists" class="small muted">Loading…</div></div></div>`;
    $("#chk", v).onclick = e => withBusy(e.target, "Checking…", async () => { const j = await api("/me"); account = j.account || account; store.set("account", account); $("#msg", v).innerHTML = `<span class="pill ok">valid</span>`; pills(); }).catch(er => $("#msg", v).textContent = er.message);
    $("#so", v).onclick = async () => { try { await api("/signout", { body: {} }); } catch {} signOutLocal(); toast("Signed out"); route(); };
    Promise.all([myDevices(true), myTrips(true)]).then(([d, t]) => { const l = $("#lists", v); if (!l) return; l.classList.remove("muted");
      l.innerHTML = `<b>${d.length} berries</b><table class="t" style="margin:6px 0 16px"><tr><th>Name</th><th>ID</th><th>fw</th><th>Link</th><th>Last seen</th></tr>${d.map(x => `<tr><td>${esc(x.name)}</td><td class="mono">${x.id}</td><td>${esc(x.fw)}</td><td>${esc(x.link)}</td><td>${x.last_seen ? new Date(x.last_seen).toLocaleString("en-IN") : "—"}</td></tr>`).join("")}</table>
      <b>${t.length} trips</b><table class="t" style="margin-top:6px"><tr><th>Name</th><th>Status</th><th>Start</th><th>GPS</th></tr>${t.slice(0, 15).map(x => `<tr><td>${esc(x.name)}</td><td>${x.status}</td><td>${new Date(x.start).toLocaleString("en-IN")}</td><td>${x.points}</td></tr>`).join("")}</table>`; })
      .catch(er => { const l = $("#lists", v); if (l) l.textContent = er.message; });
    return;
  }
  v.innerHTML = head("Cloud account", "Sign in as an owner (email + 6-digit code) to upload logs and test data") + `
  <div class="card" style="max-width:460px"><div id="s1"><div class="field"><label>Email</label><input id="em" type="email" placeholder="you@example.com" value="${esc(store.get("lastEmail", ""))}"></div>
    <button class="btn" id="req">Email me a code</button></div>
    <div id="s2" class="hide"><p class="small">We sent a 6-digit code to <b id="emShow"></b>. It expires in 10 minutes.</p><div class="field"><input id="code" class="code-input" inputmode="numeric" maxlength="6" placeholder="••••••"></div>
    <div class="row"><button class="btn" id="ver">Sign in</button><button class="btn ghost" id="back">Use another email</button></div></div>
    <div id="msg" class="small" style="margin-top:12px"></div></div>`;
  const msg = (s, bad) => $("#msg", v).innerHTML = `<span style="color:${bad ? "var(--bad)" : "var(--leaf)"}">${esc(s)}</span>`;
  $("#req", v).onclick = e => withBusy(e.target, "Sending…", async () => {
    const email = $("#em", v).value.trim(); await api("/auth/request", { body: { email }, auth: false }); store.set("lastEmail", email);
    $("#emShow", v).textContent = email; $("#s1", v).classList.add("hide"); $("#s2", v).classList.remove("hide"); $("#code", v).focus(); msg("Code sent.");
  }).catch(er => msg(er.message, true));
  $("#back", v).onclick = () => { $("#s1", v).classList.remove("hide"); $("#s2", v).classList.add("hide"); };
  const verify = e => withBusy(e.target, "Signing in…", async () => {
    const j = await api("/auth/verify", { body: { email: store.get("lastEmail"), code: $("#code", v).value.trim(), client: "desktop-devtools" }, auth: false });
    session = j.session; account = j.account; store.set("session", session); store.set("account", account); cloudCache = {}; pills(); toast("Signed in as " + account.email); route();
  }).catch(er => msg(er.message, true));
  $("#ver", v).onclick = verify; $("#code", v).onkeydown = e => { if (e.key === "Enter") verify({ target: $("#ver", v) }); };
};

/* =================== Help + walkthrough =================== */
const VIDEO = BASE + "/media/berry-setup.mp4", POSTER = BASE + "/media/berry-setup.jpg";
function renderHelp() {
  const h = $("#help");
  h.innerHTML = head("Help", `BerryTwin ${esc(VER)} for ${window.btDev ? (btDev.info.platform === "darwin" ? "macOS" : "Windows") : "desktop"}`, `<button class="btn ghost" id="wt">${I("play")} Show walkthrough</button>`) + `
  <div class="cols2"><div class="card"><h3>Set up an assembled berry (video)</h3>
    <video class="setup" id="vid" controls preload="metadata" poster="${POSTER}"><source src="${VIDEO}" type="video/mp4"></video>
    <div id="vidFail" class="notice info small hide" style="margin-top:10px">The setup video isn't available right now (offline, or not published yet). <a href="#" id="vidLink">Open it in your browser</a> later, or follow the steps on the right.</div></div>
  <div class="card"><h3>Steps</h3><ol class="small" style="padding-left:20px">
    <li><b>Charge and switch on</b> the berry. The LED blinks once each log interval.</li>
    <li>In <b>Dashboard</b>, sign in with your email (6-digit code) and activate your kit (Account → Activate kit).</li>
    <li><b>Hold BOOT for 2 s</b> on the berry, then Dashboard → Berries → Pair (or Developer tools → Devices → Pair it to my account).</li>
    <li>Give the berry the <b>driver's phone hotspot</b> (Dashboard or Developer tools → Hotspot) and run the hotspot test.</li>
    <li>Create a <b>trip</b> and send the 6-letter <b>driver code</b> to the driver. The driver app shares GPS every minute; berries sync every <b>8 minutes</b>.</li>
    <li>Watch it live in the Dashboard. If a berry loses the hotspot it shows <span class="flag l">hotspot lost</span> and later <span class="flag b">hotspot back</span>.</li></ol>
    <h3 class="section-title">Developer tools</h3><div class="kv small">
    <b>Devices</b><span>connect, INFO, blink, reboot, forget, clear log</span><b>BLE console</b><span>raw JSON commands and all notifications</span>
    <b>Live sensors</b><span>real-time charts + CSV recording</span><b>Config editor</b><span>thresholds, intervals, squeeze calibration</span>
    <b>Hotspot</b><span>3 slots + wifitest</span><b>Log</b><span>dump, CSV, ack, cloud upload</span><b>Firmware</b><span>OTA over Bluetooth, USB flashing</span>
    <b>Serial monitor</b><span>115200 baud, reset, save</span><b>Simulator</b><span>test trips without hardware</span><b>API tester</b><span>health, firmware, app releases</span></div>
    <h3 class="section-title">Shortcuts</h3><div class="kv small"><b>Ctrl/⌘ + 1 / 2 / 3</b><span>Dashboard / Developer tools / Help</span><b>F5</b><span>reload</span><b>Ctrl+Shift+I / ⌥⌘I</b><span>Chromium DevTools</span></div>
    <div class="row" style="margin-top:16px"><button class="btn ghost" id="upd">Check for updates</button><button class="btn ghost" id="sup">Support</button></div></div></div>`;
  $("#wt").onclick = () => walkthrough(0);
  const vid = $("#vid"), fail = () => { $("#vidFail").classList.remove("hide"); vid.classList.add("hide"); };
  vid.addEventListener("error", fail, true); $("source", vid).addEventListener("error", fail);
  const ext = url => window.btDev ? btDev.openExternal(url) : window.open(url);
  $("#vidLink").onclick = e => { e.preventDefault(); ext(VIDEO); };
  $("#upd").onclick = () => window.btDesktop ? btDesktop.checkUpdate() : toast("Updates are checked by the desktop app");
  $("#sup").onclick = () => ext(BASE + "/support/");
}
/* Each line is one whole sentence, so it translates as a whole (assets/i18n.js). */
const WT = [
  ["logo", "Welcome to BerryTwin", ["This app has three parts in the top bar: Dashboard, Developer tools and Help.", "Dashboard shows your trips and berries, live from the cloud.", "Developer tools manage and test berries over Bluetooth and USB.", "Help has the setup video and steps."]],
  ["monitor", "Dashboard", ["Sign in with your email and the 6-digit code we send.", "Create trips, share the driver code, message the driver and watch berries live.", "Data refreshes every 8 minutes, and GPS comes from the driver's phone."]],
  ["globe", "The top bar", ["Online shows whether this computer has the internet.", "The berry badge shows the berry connected over Bluetooth, and the account badge shows who is signed in.", "Click a badge to open its tool.", "Use the globe button to pick your language.", "The app checks for updates by itself, or use Help → Check for updates."]],
  ["bluetooth", "Connect a berry", ["Open Developer tools → Devices and click Scan & connect.", "Keep the berry within 2 metres.", "To pair it to an account, hold its BOOT button for 2 seconds first.", "On a Mac, allow Bluetooth for BerryTwin when asked."]],
  ["wrench", "Test and manage", ["Watch Live sensors, send raw commands in the BLE console and tune thresholds in Config.", "Save hotspots, pull the Log, and update Firmware over Bluetooth or USB.", "The Serial monitor shows the board's boot line."]],
  ["truck", "No hardware? Simulate", ["The Simulator makes a realistic Mahabaleshwar → Ahmedabad trip with knocks, temperatures and hotspot drop-outs.", "It can upload the trip to your account so you can try the Dashboard.", "Reopen this walkthrough any time from Help."]]
];
function walkthrough(i = 0) {
  document.querySelectorAll(".modal-bg.wt").forEach(x => x.remove());
  const [ic, t, lines] = WT[i];
  const close = modal(`<div class="wt-ic">${ic === "logo" ? `<img src="logo.svg" alt="">` : I(ic)}</div><div class="wt-step">Step ${i + 1} of ${WT.length}</div><h2 class="wt-h">${t}</h2><p class="wt-p">${lines.map(x => `<span>${esc(x)}</span>`).join(" ")}</p>
    <div class="wt-dots">${WT.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div>
    <div class="row"><button class="btn text" id="wSkip">Skip</button><span class="grow"></span>${i ? `<button class="btn ghost" id="wBack">Back</button>` : ""}<button class="btn" id="wNext">${i === WT.length - 1 ? "Done" : "Next"}</button></div>`,
    (m, cl) => {
      m.classList.add("wt");
      const onKey = e => { if (e.key === "Escape") { e.preventDefault(); done(); } };
      const shut = () => { document.removeEventListener("keydown", onKey, true); cl(); };
      const done = () => { store.set("walkthroughDone", true); shut(); };
      document.addEventListener("keydown", onKey, true);
      m.addEventListener("click", e => { if (e.target === m) { store.set("walkthroughDone", true); document.removeEventListener("keydown", onKey, true); } });
      $("#wSkip", m).onclick = done; $("#wNext", m).onclick = () => { if (i === WT.length - 1) done(); else { shut(); walkthrough(i + 1); } };
      const b = $("#wBack", m); if (b) b.onclick = () => { shut(); walkthrough(i - 1); };
    });
  return close;
}

/* =================== Developer tools walkthrough (first visit + "Walkthrough" in the menu) =================== */
const DW_KEY = "bt.devtools.walked";
const dwSeen = () => { try { return !!localStorage.getItem(DW_KEY); } catch { return false; } };
const dwMark = () => { try { localStorage.setItem(DW_KEY, "1"); } catch {} };
const dwSvg = inner => `<svg class="wt-art" viewBox="0 0 240 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const dwBerry = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="a s" d="M0-13C11-13 15-4 12 5 9 13 3 18 0 18-3 18-9 13-12 5-15-4-11-13 0-13z"/><path class="a" d="M-8-15 0-9 8-15M0-9v-6"/><g class="af"><circle cx="-4" cy="-2" r="1.3"/><circle cx="4" cy="-2" r="1.3"/><circle cx="0" cy="5" r="1.3"/><circle cx="-5" cy="9" r="1.3"/><circle cx="5" cy="9" r="1.3"/></g></g>`;
const DW_ART = {
  intro: `<rect x="30" y="14" width="180" height="92" rx="8"/><path d="M78 14v92"/><path d="M42 32h24M42 58h24M42 70h24M42 82h24"/><rect class="a s" x="38" y="38" width="32" height="12" rx="3"/><path class="a" d="M44 44h20"/><rect x="92" y="28" width="104" height="16" rx="3"/><rect x="92" y="52" width="48" height="40" rx="4"/><rect x="148" y="52" width="48" height="40" rx="4"/><path class="a" d="M100 80l10-10 8 6 14-14"/>`,
  devices: `<rect x="24" y="30" width="80" height="52" rx="4"/><path d="M14 90h100"/><path class="a" d="m56 46 16 16-8 8V38l8 8-16 16"/><path class="a" d="M124 46a20 20 0 0 1 0 28M136 38a32 32 0 0 1 0 44" stroke-dasharray="2 6"/>${dwBerry(184, 58, 1.7)}`,
  console: `<rect x="36" y="16" width="168" height="88" rx="8"/><path d="M36 32h168"/><circle cx="48" cy="24" r="2"/><circle cx="56" cy="24" r="2"/><circle cx="64" cy="24" r="2"/><path class="a" d="m50 46 8 6-8 6"/><path class="a" d="M66 58h56"/><path d="M50 72h90M50 84h120M50 96h70"/><rect class="a s" x="150" y="44" width="40" height="14" rx="7"/>`,
  sensors: `<path d="M34 18v80h176"/><path d="M34 78h176M34 58h176M34 38h176" stroke-dasharray="2 6" opacity=".5"/><path class="a" d="M38 72l18-6 14 8 14-30 10 36 16-14 18 4 18-20 18 10 18-6 18 2"/><circle class="af" cx="196" cy="24" r="6"/><circle class="a" cx="196" cy="24" r="10"/>`,
  config: `<path d="M30 34h110M30 60h110M30 86h110"/><circle class="a s" cx="62" cy="34" r="7"/><circle class="a s" cx="112" cy="60" r="7"/><circle class="a s" cx="84" cy="86" r="7"/><path d="M160 86a30 30 0 0 1 60 0"/><path class="a" d="M190 86l14-20"/><circle class="af" cx="190" cy="86" r="4"/><path d="M166 98h48"/>`,
  hotspot: `<path class="a" d="M30 54a40 40 0 0 1 56 0M40 66a26 26 0 0 1 36 0M50 78a12 12 0 0 1 16 0"/><circle class="af" cx="58" cy="90" r="4"/><rect x="112" y="22" width="102" height="80" rx="6"/><path d="M112 42h102M112 62h102M112 82h102M146 22v80"/><rect class="a s" x="116" y="46" width="94" height="12" rx="3"/>`,
  firmware: `<rect class="a s" x="96" y="26" width="48" height="48" rx="6"/><rect class="a" x="110" y="40" width="20" height="20" rx="2"/><path d="M106 26v-8M120 26v-8M134 26v-8M106 82v-8M120 82v-8M134 82v-8"/><path d="m30 36 14 14-7 7V29l7 7-14 14"/><path d="M58 50h26m-6-6 6 6-6 6"/><path d="M198 28v10M210 28v10"/><rect x="192" y="38" width="24" height="18" rx="3"/><path d="M204 56v16"/><path d="M182 50h-26m6-6-6 6 6 6"/><rect x="40" y="96" width="160" height="8" rx="4"/><rect class="af" x="40" y="96" width="104" height="8" rx="4"/>`,
  serial: `<rect x="20" y="40" width="54" height="40" rx="4"/><rect class="a" x="34" y="52" width="16" height="16" rx="2"/><path d="M74 60h22"/><path class="a" d="M96 60c20 0 20-30 40-30h10"/><rect x="146" y="16" width="76" height="88" rx="6"/><path class="a" d="m156 34 6 4-6 4"/><path d="M168 42h40M156 56h50M156 68h40M156 80h54M156 92h30"/>`,
  sim: `<path d="M20 104C64 104 74 66 118 66s62-18 86-22"/><path class="a" d="M20 104C64 104 74 66 118 66s62-18 86-22" stroke-dasharray="1 9"/><path class="a s" d="M196 22a12 12 0 0 1 24 0c0 10-12 22-12 22s-12-12-12-22z"/><circle class="a" cx="208" cy="22" r="4"/><g transform="translate(104 34)"><rect class="s" x="0" y="0" width="30" height="20" rx="2"/><path d="M30 6h9l7 8v6H30zM0 20h46"/><circle class="b" cx="9" cy="25" r="4"/><circle class="b" cx="37" cy="25" r="4"/></g><path d="M30 44h40a10 10 0 0 0 0-20 14 14 0 0 0-27-4 10 10 0 0 0-13 24z"/><path class="a" d="M50 38V26m-5 5 5-5 5 5"/>`
};
const DW_STEPS = [
  ["intro", "Welcome to Developer tools", ["These tools talk to a berry directly over Bluetooth and USB.", "Pick a tool from the menu on the left.", "They keep working when the laptop is offline."]],
  ["devices", "Devices: connect a berry", ["Switch the berry on, keep it within 2 metres and click Scan & connect.", "Then refresh its info, blink it to find it, sync its clock, reboot it or clear its log."]],
  ["console", "BLE console", ["Send raw JSON commands to the berry and see every reply and notification with a timestamp.", "Use the quick buttons for common commands and the filters to hide what you don't need."]],
  ["sensors", "Live sensors", ["Click Start to watch knocks, temperature, squeeze and battery as live charts.", "Click Record to capture the readings, then save them as a CSV file."]],
  ["config", "Config editor and calibration", ["Read the berry's settings, change thresholds and intervals, and push them over Bluetooth.", "To calibrate the squeeze sensor, click Set zero with nothing on the lid, then Set full while pressing hard."]],
  ["hotspot", "Hotspot and Log", ["Save up to three hotspots and run the Wi-Fi test before a trip.", "In Log, dump the berry's rows, check them, export a CSV or upload them to the cloud."]],
  ["firmware", "Firmware: Bluetooth or USB", ["Over Bluetooth, pick a cloud release or a local .bin file and click Start update.", "Over USB, plug in a data cable and click Connect & flash to set up a new or broken board."]],
  ["serial", "Serial monitor", ["See the board's USB serial output, reset the board and save what it printed.", "Close the Serial monitor before flashing, because only one program can use the port."]],
  ["sim", "Simulator, API tester and account", ["The Simulator makes a realistic test trip without hardware, to export or send to the cloud.", "The API tester checks the server, and Cloud account signs you in for uploads."]]
];
function devWalkthrough(start = 0) {
  document.querySelectorAll(".modal-bg.dwt").forEach(x => x.remove());
  let i = start;
  const bg = document.createElement("div"); bg.className = "modal-bg dwt";
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Developer tools walkthrough" style="max-width:480px"></div>`;
  const m = bg.firstChild;
  const close = () => { dwMark(); bg.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "ArrowRight" && i < DW_STEPS.length - 1) { i++; draw(); }
    else if (e.key === "ArrowLeft" && i > 0) { i--; draw(); }
  };
  const draw = () => {
    const [art, title, lines] = DW_STEPS[i], last = i === DW_STEPS.length - 1;
    m.innerHTML = `<div class="center"><div class="wt-pic">${dwSvg(DW_ART[art])}</div>
      <div class="tiny muted wt-n">${i + 1} / ${DW_STEPS.length}</div><h2 style="margin-top:6px">${esc(title)}</h2>
      <p class="muted wt-txt">${lines.map(s => `<span>${esc(s)}</span>`).join(" ")}</p>
      ${last ? `<p class="tiny muted"><span>Open this again any time with Walkthrough at the bottom of the menu.</span></p>` : ""}
      <div class="row wt-bars">${DW_STEPS.map((_, k) => `<span style="width:${k === i ? 20 : 6}px;background:${k <= i ? "var(--acc)" : "var(--line)"}"></span>`).join("")}</div>
      <div class="row" style="justify-content:space-between"><button class="btn ghost sm" id="dwSkip" type="button">${last ? "Close" : "Skip"}</button>
      <div class="row">${i > 0 ? `<button class="btn ghost" id="dwPrev" type="button">Back</button>` : ""}<button class="btn" id="dwNext" type="button">${last ? "Done" : "Next"}</button></div></div></div>`;
    $("#dwSkip", m).onclick = close;
    $("#dwNext", m).onclick = () => { if (last) close(); else { i++; draw(); } };
    const pv = $("#dwPrev", m); if (pv) pv.onclick = () => { i--; draw(); };
    $("#dwNext", m).focus();
  };
  bg.addEventListener("click", e => { if (e.target === bg) close(); });
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(bg); draw();
}
/* Shown once, the first time Developer tools opens — after the app's own welcome walkthrough has closed. */
let dwWait = null;
function devWalkFirst() {
  if (dwWait || dwSeen()) return;
  const t0 = Date.now();
  const tryOpen = () => {
    dwWait = null;
    if (dwSeen() || currentSection !== "tools") return;
    if (document.querySelector(".modal-bg") || (!store.get("walkthroughDone") && Date.now() - t0 < 1500)) { dwWait = setTimeout(tryOpen, 600); return; }
    devWalkthrough(0);
  };
  dwWait = setTimeout(tryOpen, 450);
}
(() => { const b = $("#dwBtn"); if (b) b.onclick = e => { e.preventDefault(); devWalkthrough(0); }; })();

/* ---------- start ---------- */
(function start() {
  pills();
  const h = location.hash;
  let m;
  if ((m = h.match(/^#tool=(\w+)/))) { location.hash = "#/" + m[1]; showSection("tools"); }
  else if (h === "#help") showSection("help");
  else if (h === "#walkthrough") { showSection("dashboard"); walkthrough(0); }
  else if (/^#\/\w/.test(h)) showSection("tools");
  else if ((m = h.match(/^#dashboard=(.*)$/))) { showSection("dashboard"); ensureDash(decodeURIComponent(m[1])); }
  else showSection(store.get("section", "dashboard") === "help" ? "help" : store.get("section", "dashboard"));
  if (!store.get("walkthroughDone")) setTimeout(() => walkthrough(0), 400);
})();
