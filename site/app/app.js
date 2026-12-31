/* BerryTwin app — one page, used by the website, the Windows app and the phone apps.
   Routes live in the hash (#/trips, #/berry/<id> …). Everything talks to /api. */
import { Berry, bleSupported, nativeBridge, sleep } from "./ble.js";
import { demoApi, DEMO_ACCOUNT } from "./demo.js";
import { icon } from "/assets/icons.js";

export const APP_VERSION = "2.1.0";
const REFRESH_MS = 8 * 60 * 1000;   // everyone sees new data every 8 minutes
const NATIVE = window.__btNativeInfo || null;          // set by the phone app: {platform, version, apiBase}
const DESKTOP = window.btDesktop || null;              // set by the Windows app (preload.js)
/* iPhone: the owner app is a Home Screen web app at /iphone/ that only opens on iPhones. */
const IPHONE_MODE = window.BT_MODE === "iphone";
const IS_IPHONE = /iPhone|iPod/.test(navigator.userAgent) && !/iPad/.test(navigator.userAgent);
const STANDALONE = window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const PLATFORM = NATIVE ? NATIVE.platform : DESKTOP ? "desktop" : IPHONE_MODE && IS_IPHONE ? "ios-web" : "web";
const RUNNING = NATIVE ? NATIVE.version : DESKTOP ? DESKTOP.version : APP_VERSION;
const API = (NATIVE && NATIVE.apiBase) || (DESKTOP && DESKTOP.apiBase) || "";
const root = document.getElementById("root");
/* The website (/app/) is a SIMULATION with made-up data. The real app (/application/)
   only runs inside the downloaded BerryTwin apps (Windows, Mac, Android, iPhone). */
const DEMO = window.BT_MODE === "demo";
const GATED = !DEMO && PLATFORM === "web";
const IPHONE_WRONG_DEVICE = IPHONE_MODE && !IS_IPHONE;
const SIM_MSG = "This is the website simulation with made-up data. Download the BerryTwin app to do this with real berries.";

/* ---------------- utilities ---------------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* User content (names, places, messages…) is never translated: wrap it in data-no-tr. */
const U = s => `<span data-no-tr>${esc(s)}</span>`;
/* Translate a string that never reaches the page as HTML (confirm boxes, the chart canvas). */
const T = s => (window.btI18n ? window.btI18n.t(s) : s);
const LOCALE = () => (window.btI18n && window.btI18n.locale) || "en-IN";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("bt." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("bt." + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("bt." + k); } catch {} }
};
let session = DEMO ? "demo" : store.get("session"), me = DEMO ? DEMO_ACCOUNT : store.get("me");
function toast(msg, ms = 3200) {
  if (!msg) return;
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
async function api(path, opts = {}) {
  if (DEMO && !path.startsWith("/share/")) {
    try { return await demoApi(path, opts); }
    catch (e) { if (e.message === SIM_MSG || e.message.startsWith("This is the website simulation")) { simOnly(); const q = new Error(""); q.sim = true; throw q; } throw e; }
  }
  const headers = { "x-bt-client": PLATFORM + "/" + RUNNING, ...(opts.headers || {}) };
  if (session) headers.authorization = "Bearer " + session;
  let body = opts.body;
  if (body && !(body instanceof ArrayBuffer) && typeof body !== "string") { body = JSON.stringify(body); headers["content-type"] = "application/json"; }
  let r;
  try { r = await fetch(API + "/api" + path, { method: opts.method || (body ? "POST" : "GET"), headers, body }); }
  catch { throw new Error("No internet connection. Your data is safe and will sync later."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && j.signin && !opts.noSignout) { signOutLocal(); throw new Error("Please sign in again."); }
  if (!r.ok) throw new Error(j.error || "Request failed (" + r.status + ")");
  return j;
}
const fmtTime = t => t ? `<span data-no-tr>${fmtTime0(t)}</span>` : "–";
const fmtTime0 = t => t ? new Date(t > 1e12 ? t : t * 1000).toLocaleString(LOCALE(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";
const fmtAgo = t => { if (!t) return "never"; const s = (Date.now() - t) / 1000; if (s < 60) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago"; };
const batIcon = b => b == null ? "–" : `<span class="${b > 20 ? "muted" : "bad-t"}" style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap">${icon(b > 20 ? "battery" : "battery-low", 15)}${b}%</span>`;
function modal(html, onMount) {
  const bg = document.createElement("div"); bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal">${html}</div>`;
  bg.addEventListener("click", e => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  const close = () => bg.remove();
  onMount && onMount(bg.firstChild, close);
  return close;
}
function busy(btn, on, text) {
  if (!btn) return;
  if (on) { btn.dataset.t = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${text || ""}`; }
  else { btn.disabled = false; btn.innerHTML = btn.dataset.t || btn.innerHTML; }
}
async function sha256hex(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

/* A small dependency-free line chart. series: [{name, color, pts:[[t,v]...]}], lines: [{v,color,label}] */
function drawChart(canvas, series, { lines = [], unit = "", min = null, max = null } = {}) {
  const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const c = canvas.getContext("2d"); c.scale(dpr, dpr); c.clearRect(0, 0, W, H);
  const all = series.flatMap(s => s.pts.filter(p => p[1] != null));
  const css = getComputedStyle(document.documentElement);
  c.font = "11px " + css.getPropertyValue("--font"); c.fillStyle = css.getPropertyValue("--ink-3");
  if (!all.length) { c.fillText(T("No readings in this period"), 12, H / 2); return; }
  let t0 = Math.min(...all.map(p => p[0])), t1 = Math.max(...all.map(p => p[0]));
  let v0 = min ?? Math.min(...all.map(p => p[1]), ...lines.map(l => l.v)), v1 = max ?? Math.max(...all.map(p => p[1]), ...lines.map(l => l.v));
  if (v1 === v0) { v1 += 1; v0 -= 1; } if (t1 === t0) t1 += 60;
  const pad = { l: 40, r: 10, t: 10, b: 22 };
  const X = t => pad.l + (t - t0) / (t1 - t0) * (W - pad.l - pad.r), Y = v => H - pad.b - (v - v0) / (v1 - v0) * (H - pad.t - pad.b);
  c.strokeStyle = css.getPropertyValue("--line"); c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const v = v0 + (v1 - v0) * i / 4, y = Y(v); c.beginPath(); c.moveTo(pad.l, y); c.lineTo(W - pad.r, y); c.stroke();
    c.fillText((Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)) + unit, 2, y + 4); }
  for (let i = 0; i <= 3; i++) { const t = t0 + (t1 - t0) * i / 3; const d = new Date(t * 1000);
    c.fillText(d.toLocaleTimeString(LOCALE(), { hour: "2-digit", minute: "2-digit" }), X(t) - (i === 3 ? 34 : i ? 16 : 0), H - 6); }
  for (const l of lines) { c.strokeStyle = l.color; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(pad.l, Y(l.v)); c.lineTo(W - pad.r, Y(l.v)); c.stroke(); c.setLineDash([]); }
  for (const s of series) {
    c.strokeStyle = s.color; c.lineWidth = 2; c.beginPath(); let first = true;
    for (const [t, v] of s.pts) { if (v == null) { first = true; continue; } const x = X(t), y = Y(v); first ? c.moveTo(x, y) : c.lineTo(x, y); first = false; }
    c.stroke();
  }
}
const COLORS = ["#be123c", "#2563eb", "#0d9488", "#d97706", "#7c3aed", "#0891b2"];

/* ---------------- sign in ---------------- */
function signOutLocal() { session = null; me = null; store.del("session"); store.del("me"); render(); }

function viewSignIn() {
  root.innerHTML = `<div class="auth-wrap"><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button><div class="auth-card card" style="padding:28px">
    <a class="brand" href="/"><img src="/assets/logo.svg" alt="">BerryTwin</a>
    <div id="step1" style="margin-top:22px">
      <h2>Sign in</h2>
      <p class="muted small">We'll email you a 6-digit code. No password needed.</p>
      <form id="f1"><div class="field"><label>Email</label><input id="em" type="email" autocomplete="email" required placeholder="you@farm.in" value="${esc(store.get("lastEmail", ""))}"></div>
      <button class="btn" style="width:100%">Email me a code</button></form>
    </div>
    <div id="step2" class="hide" style="margin-top:22px">
      <h2>Check your email</h2>
      <p class="muted small">We sent a code to <b id="sentTo" data-no-tr></b>. It expires in 10 minutes. Check spam if you don't see it.</p>
      <form id="f2"><div class="field"><input id="code" class="code-input" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required placeholder="••••••"></div>
      <div id="newbits" class="hide"><div class="field"><label>Your name</label><input id="nm" placeholder="Full name"></div>
        <div class="grid g2" style="gap:10px"><div class="field"><label>Farm / company</label><input id="org"></div>
        <div class="field"><label>I am a</label><select id="role"><option value="farmer">Farmer / FPO</option><option value="transporter">Transporter</option><option value="buyer">Buyer / retailer</option><option value="researcher">Researcher / student</option></select></div></div></div>
      <button class="btn" style="width:100%">Sign in</button></form>
      <div class="row small" style="margin-top:12px;justify-content:space-between"><a href="#" id="back">Use a different email</a><a href="#" id="resend">Send a new code</a></div>
    </div>
    <div id="err" class="notice hide" style="margin-top:14px"></div>
    <p class="tiny muted" style="margin-top:20px">By signing in you agree to the <a href="/legal/terms.html" target="_blank">Terms</a> and <a href="/legal/privacy.html" target="_blank">Privacy policy</a>. · <span data-no-tr>v${APP_VERSION} · ${PLATFORM}</span></p>
  </div></div>`;
  let email = "", isNew = false;
  const err = m => { const e = $("#err"); e.textContent = m; e.classList.toggle("hide", !m); };
  const send = async btn => {
    err(""); busy(btn, true, "Sending…");
    try { const j = await api("/auth/request", { body: { email } }); isNew = j.isNew;
      $("#sentTo").textContent = email; $("#step1").classList.add("hide"); $("#step2").classList.remove("hide");
      $("#newbits").classList.toggle("hide", !isNew); $("#code").focus(); store.set("lastEmail", email); }
    catch (e) { err(e.message); }
    busy(btn, false);
  };
  $("#f1").onsubmit = e => { e.preventDefault(); email = $("#em").value.trim().toLowerCase(); send(e.submitter || $("#f1 button")); };
  $("#resend").onclick = e => { e.preventDefault(); send(e.target); };
  $("#back").onclick = e => { e.preventDefault(); $("#step2").classList.add("hide"); $("#step1").classList.remove("hide"); };
  $("#f2").onsubmit = async e => {
    e.preventDefault(); err(""); const btn = $("#f2 button"); busy(btn, true, "Checking…");
    try {
      const j = await api("/auth/verify", { body: { email, code: $("#code").value, client: PLATFORM,
        profile: isNew ? { name: $("#nm").value, org: $("#org").value, role: $("#role").value } : {} } });
      session = j.session; me = j.account; store.set("session", session); store.set("me", me);
      NATIVE && window.ReactNativeWebView.postMessage(JSON.stringify({ type: "session", session }));
      location.hash = j.isNew ? "#/welcome" : "#/"; render(); setTimeout(() => walkthrough(), 400);
    } catch (e2) { err(e2.message); busy(btn, false); }
  };
}

/* ---------------- shell ---------------- */
const NAV = [
  ["#/", "home", "Overview"], ["#/trips", "truck", "Trips"], ["#/berries", "cpu", "Berries"],
  ["#/alerts", "bell", "Alerts"], ["#/account", "user", "Account"], ["#/help", "help", "Help"]
];
let unread = 0, notice = null, updateInfo = null;
function shell(title, inner, actions = "") {
  const h = location.hash.split("/").slice(0, 2).join("/") || "#/";
  root.innerHTML = `<div class="shell">
    <aside class="side"><a class="brand" href="#/"><img src="/assets/logo.svg" alt="">BerryTwin</a>
      ${NAV.map(([href, ic, label]) => `<a class="nl ${(h === href || (href === "#/" && h === "#")) || (href !== "#/" && h.startsWith(href.replace(/s$/, ""))) ? "on" : ""}" href="${href}"><span class="ic">${icon(ic, 17)}</span>${label}${label === "Alerts" && unread ? `<span class="badge">${unread}</span>` : ""}</a>`).join("")}
      <div class="sp" style="flex:1"></div>
      <a class="nl hide-m" href="/support/" target="_blank"><span class="ic">${icon("message", 17)}</span>Support</a>
      ${me && me.admin ? `<a class="nl hide-m" href="/admin/" target="_blank"><span class="ic">${icon("shield", 17)}</span>Admin</a>` : ""}
      ${DEMO ? `<a class="nl hide-m" href="/download/"><span class="ic">${icon("download", 17)}</span>Get the app</a>` : ""}
      <div class="foot hide-m">${DEMO ? "<span>Simulation · made-up data</span>" : U(me?.email || "")}<br><span data-no-tr>v${RUNNING} · ${PLATFORM}</span></div>
    </aside>
    <main class="main">
      <div class="topbar"><h1>${title}</h1>${actions}<button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button></div>
      <div class="content"><div id="banners"></div>
      <div id="view">${inner}</div></div>
    </main></div>`;
  banners();
}
function banners() {
  const b = $("#banners"); if (!b) return;
  let html = "";
  if (DEMO) html += `<div class="notice sim row">${icon("flask", 16)}<span class="grow"><b>Simulation.</b> Everything here is made-up demo data that updates on its own. To use real berries, download the BerryTwin app.</span><a class="btn sm" href="/download/">${icon("download", 14)}Download the app</a></div>`;
  if (notice) html += `<div class="notice ${notice.level === "bad" ? "" : notice.level}">${icon("megaphone", 15)}${U(notice.text)}</div>`;
  if (updateInfo && updateInfo.update && !updateInfo.required) html += `<div class="notice info row">${icon("download", 15)}<span class="grow">BerryTwin ${U(updateInfo.latest)} is available. ${U(updateInfo.notes || "")}</span><button class="btn sm" id="doUpd">Update</button></div>`;
  b.innerHTML = html;
  const u = $("#doUpd"); if (u) u.onclick = () => doAppUpdate();
}

/* ---------------- app updates (OTA for the apps themselves) ---------------- */
async function checkAppUpdate() {
  try {
    const j = await api("/app/latest?platform=" + PLATFORM + "&v=" + encodeURIComponent(RUNNING), { noSignout: true });
    updateInfo = j; notice = j.notice;
    if (j.required) {
      root.innerHTML = `<div class="auth-wrap"><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button><div class="auth-card card center" style="padding:32px"><div class="ic-circle lg acc">${icon("download", 24)}</div>
        <h2>Update required</h2><p class="muted">This version (${U(RUNNING)}) is no longer supported. Please update to BerryTwin ${U(j.latest)}.</p>
        <p class="small muted">${U(j.notes || "")}</p><button class="btn lg" id="doUpd">Update now</button></div></div>`;
      $("#doUpd").onclick = () => doAppUpdate();
      return true;
    }
  } catch {}
  return false;
}
function doAppUpdate() {
  if (DESKTOP) return DESKTOP.installUpdate(updateInfo);         // Windows app downloads, checks SHA-256 and installs
  if (NATIVE) return window.ReactNativeWebView.postMessage(JSON.stringify({ type: "update", info: updateInfo }));
  location.reload(true);                                         // the web app updates on reload
}

/* ---------------- GPS trip recording (web/desktop; the phone app records natively) ---------------- */
const tracker = {
  watch: null, trip: null, buf: [], timer: null, wake: null,
  active() { return store.get("trackTrip"); },
  async start(tripId) {
    if (NATIVE) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: "track", tripId, session, apiBase: API || location.origin })); store.set("trackTrip", tripId); return; }
    if (!navigator.geolocation) throw new Error("This device can't share its location.");
    this.trip = tripId; store.set("trackTrip", tripId); this.buf = store.get("gpsBuf", []);
    this.watch = navigator.geolocation.watchPosition(p => {
      this.buf.push([Math.floor(p.timestamp / 1000), p.coords.latitude, p.coords.longitude, p.coords.speed != null ? p.coords.speed * 3.6 : null, Math.round(p.coords.accuracy)]);
      store.set("gpsBuf", this.buf); this.last = p; const el = $("#gpsState"); if (el) el.textContent = `Recording · ${this.buf.length} unsent points · ±${Math.round(p.coords.accuracy)} m`;
    }, e => toast("Location: " + e.message), { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
    this.timer = setInterval(() => this.flush(), 30000);
    try { this.wake = await navigator.wakeLock?.request("screen"); } catch {}
  },
  async flush() {
    const id = this.trip || store.get("trackTrip"); if (!id || !this.buf.length) return;
    const pts = this.buf.splice(0, 2000);
    try { await api(`/trips/${id}/gps`, { body: { points: pts } }); store.set("gpsBuf", this.buf); }
    catch { this.buf.unshift(...pts); }
  },
  async stop() {
    if (NATIVE) window.ReactNativeWebView.postMessage(JSON.stringify({ type: "trackStop" }));
    if (this.watch != null) navigator.geolocation.clearWatch(this.watch);
    clearInterval(this.timer); await this.flush(); try { await this.wake?.release(); } catch {}
    this.watch = null; this.trip = null; store.del("trackTrip");
  }
};

/* ---------------- Bluetooth helpers ---------------- */
let link = null;
async function connectBerry(expectId) {
  const sup = bleSupported(); if (!sup.ok) throw new Error(sup.why);
  if (link && link.connected && (!expectId || link.info?.id === expectId)) return link;
  link = new Berry();
  link.onDisconnect = () => { toast("Berry disconnected"); };
  const info = await link.connect();
  if (expectId && info.id !== expectId) { link.disconnect(); throw new Error(`That's berry ${info.id.slice(-4).toUpperCase()}, not this one. Pick the right one.`); }
  return link;
}

/* ---------------- views ---------------- */
async function viewHome() {
  const hr = new Date().getHours(), greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  shell(`<span>Overview</span> <span class="sub">${greet}${me?.name ? ", " + U(me.name.split(" ")[0]) : ""}</span>`, `<div class="empty"><span class="spin"></span></div>`,
        `<a class="btn" href="#/trips/new">${icon("plus", 15)}New trip</a>`);
  const [mj, dj, tj, aj] = await Promise.all([api("/me"), api("/devices"), api("/trips"), api("/alerts")]);
  me = { ...mj.account, admin: mj.admin }; store.set("me", me); unread = aj.unread; notice = mj.notice || notice;
  const live = tj.trips.find(t => t.status === "live");
  clearTimeout(window.__homeRefresh); window.__homeRefresh = setTimeout(() => { if ((location.hash || "#/") === "#/") render(); }, REFRESH_MS);
  const online = dj.devices.filter(d => d.online).length;
  const view = $("#view");
  view.innerHTML = `
    ${!mj.slots ? `<div class="notice warn" style="margin-bottom:16px">${icon("key", 15)}Activate your BerryTwin kit to pair berries. <a href="#/account">Enter the code from the kit box</a></div>` : ""}
    <div class="grid g4" style="margin-bottom:18px">
      <div class="card"><div class="stat-l">${icon("cpu", 15)}Berries</div><div class="kpi">${dj.devices.length}<small> / ${mj.slots} slots</small></div></div>
      <div class="card"><div class="stat-l">${icon("activity", 15)}Online now</div><div class="kpi">${online}</div></div>
      <div class="card"><div class="stat-l">${icon("truck", 15)}Trips</div><div class="kpi">${tj.trips.length}</div></div>
      <div class="card"><div class="stat-l">${icon("bell", 15)}Unread alerts</div><div class="kpi" style="color:${aj.unread ? "var(--bad)" : "inherit"}">${aj.unread}</div></div>
    </div>
    ${live ? `<div class="card" style="margin-bottom:18px;padding:14px 20px"><div class="row"><span class="pill live">Live</span><b class="grow" style="color:var(--ink)">${U(live.name)}</b>
      <span class="muted small">${U(live.from || "")} → ${U(live.to || "")} · since ${fmtTime(live.start)}</span><a class="btn ghost sm" href="#/trip/${live.id}">Open trip${icon("arrow-right", 14)}</a></div></div>` : ""}
    <div class="grid g2">
      <div class="card"><div class="card-h"><h3>Your berries</h3><a href="#/berries">View all${icon("arrow-right", 13)}</a></div>
        <div class="lst">${dj.devices.length ? dj.devices.map(d => `<a href="#/berry/${d.id}">
          <span class="dot ${d.online ? "on" : ""}"></span><b class="grow">${U(d.name)}</b><span class="small muted">${d.last ? (d.last[2] != null ? d.last[2] + " °C · " : "") + d.last[1] + " g" : "no data"}</span>${d.link === "lost" ? `<span class="pill vio">Hotspot lost</span>` : ""}<span class="small">${batIcon(d.battery)}</span></a>`).join("")
          : `<div class="empty" style="display:block"><div class="big">${icon("cpu")}</div>No berries yet.<br><a class="btn sm" style="margin-top:12px" href="#/berries">Pair a berry</a></div>`}</div>
      </div>
      <div class="card"><div class="card-h"><h3>Recent trips</h3><a href="#/trips">View all${icon("arrow-right", 13)}</a></div>
        <div class="lst">${tj.trips.length ? tj.trips.slice(0, 5).map(t => `<a href="#/trip/${t.id}">
          <b class="grow">${U(t.name)}</b><span class="small muted">${fmtTime(t.start)}</span>${t.status === "live" ? `<span class="pill live">Live</span>` : `<span class="tag" title="Berries on this trip">${icon("cpu", 12)}${t.devices.length}</span>`}</a>`).join("")
          : `<div class="empty" style="display:block"><div class="big">${icon("truck")}</div>No trips yet.</div>`}</div>
      </div>
    </div>
    <div class="card" style="margin-top:18px"><div class="card-h"><h3>Recent alerts</h3><a href="#/alerts">View all${icon("arrow-right", 13)}</a></div>
      <div class="lst">${aj.alerts.slice(0, 5).map(a => `<div class="small"><span class="pill ${a.level === "bad" ? "bad" : "warn"}" style="min-width:74px;text-transform:capitalize">${a.kind}</span><span class="grow"><b>${U(a.name)}</b> · <span>${a.kind === "message" ? U(a.text) : esc(a.text)}</span></span><span class="muted">${fmtTime(a.t)}</span></div>`).join("") || `<p class="muted small" style="margin:0">Nothing to worry about.</p>`}</div>
    </div>`;
}

function viewWelcome() {
  shell("Welcome to BerryTwin", `<div class="grid g3">
    <div class="card"><div class="ic-box">${icon("key", 18)}</div><h3>1 · Activate your kit</h3><p class="muted small">Find the card inside the kit box with a code like <code>BT-XXXX-XXXX-XXXX</code>.</p><a class="btn sm" href="#/account">Activate</a></div>
    <div class="card"><div class="ic-box">${icon("bluetooth", 18)}</div><h3>2 · Pair your berries</h3><p class="muted small">Switch a berry on, hold its BOOT button for 2 s (the light blinks 3 times), then pair it here.</p><a class="btn sm" href="#/berries">Pair a berry</a></div>
    <div class="card"><div class="ic-box">${icon("truck", 18)}</div><h3>3 · Start a trip</h3><p class="muted small">Pack the berries with the fruit, start a trip on the driver's phone and drive.</p><a class="btn sm" href="#/trips/new">New trip</a></div></div>`);
}

async function viewBerries() {
  const sup = bleSupported();
  shell("Berries", `<div class="empty"><span class="spin"></span></div>`, `<button class="btn" id="pair">${icon("plus", 15)}Pair a berry</button>`);
  const j = await api("/devices");
  $("#view").innerHTML = `
    ${!sup.ok ? `<div class="notice warn" style="margin-bottom:14px">${esc(sup.why)}</div>` : ""}
    <p class="muted small">${j.devices.length} of ${j.slots} berries paired on your kit${j.slots ? "" : " — activate a kit in Account first"}.</p>
    <div class="grid g3">${j.devices.map(d => `<a class="card" href="#/berry/${d.id}" style="color:inherit;text-decoration:none">
      <div class="row"><span class="ic-box" style="margin:0">${icon("cpu", 18)}</span><div class="grow"><b style="color:var(--ink)">${U(d.name)}</b><div class="tiny muted mono">${d.id.toUpperCase()}</div></div><span class="pill ${d.online ? "ok" : ""}">${d.online ? "Online" : fmtAgo(d.last_seen)}</span></div>
      <div class="grid g3 small" style="margin-top:16px;gap:8px;padding-top:14px;border-top:1px solid var(--line-2)"><div><div class="muted tiny">Knock</div><b>${d.last ? d.last[1] + " g" : "–"}</b></div><div><div class="muted tiny">Temp</div><b>${d.last && d.last[2] != null ? d.last[2] + " °C" : "–"}</b></div><div><div class="muted tiny">Battery</div><b>${d.battery ?? "–"}${d.battery != null ? "%" : ""}</b></div></div>
      <div class="tiny muted" style="margin-top:10px">Firmware ${U(d.fw || "?")} · ${d.rows} readings</div></a>`).join("") ||
      `<div class="card empty" style="grid-column:1/-1"><div class="big">${icon("cpu")}</div><b>No berries paired yet</b><p class="small">Hold the berry's BOOT button for 2 seconds, then press “Pair a berry”.</p></div>`}</div>`;
  $("#pair").onclick = () => pairFlow();
}

function simOnly() {
  modal(`<div class="center"><div class="ic-circle lg acc">${icon("smartphone", 24)}</div><h2>Do this in the BerryTwin app</h2><p class="muted">${SIM_MSG}</p>
    <div class="row" style="justify-content:center"><a class="btn" href="/download/">${icon("download", 15)}Download the app</a><button class="btn ghost" id="sx">Keep exploring</button></div></div>`, (m, close) => $("#sx", m).onclick = close);
}
function viewIphoneOnly() {
  root.innerHTML = `<div class="auth-wrap"><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button><div class="auth-card card center" style="padding:32px;max-width:520px">
    <a class="brand" href="/" style="justify-content:center"><img src="/assets/logo.svg" alt="">BerryTwin</a>
    <div class="ic-circle lg" style="margin-top:22px">${icon("smartphone", 24)}</div><h2>This web app is for iPhone</h2>
    <p class="muted">Open <b>berrytwin.netlify.app/iphone</b> in Safari on your iPhone and add it to your Home Screen. On other devices, use the Android, Windows or Mac app.</p>
    <div class="row" style="justify-content:center"><a class="btn" href="/download/">Downloads</a><a class="btn ghost" href="/app/">Try the simulation</a></div></div></div>`;
}
function viewIphoneInstall(cont) {
  root.innerHTML = `<div class="auth-wrap"><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button><div class="auth-card card" style="padding:28px">
    <a class="brand" href="/"><img src="/assets/logo.svg" alt="">BerryTwin</a>
    <h2 style="margin-top:18px">Add BerryTwin to your Home Screen</h2>
    <ol style="padding-left:20px;line-height:1.9;color:var(--text)"><li>Tap the <b>Share</b> button ${icon("share", 15)} at the bottom of Safari.</li><li>Scroll and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>, then open BerryTwin from your Home Screen.</li></ol>
    <p class="small muted">It then opens full-screen like a normal app and stays signed in.</p>
    <button class="btn ghost" id="cont" style="width:100%">Continue in Safari for now</button></div></div>`;
  $("#cont").onclick = () => { store.set("iphoneSkipInstall", true); cont(); };
}
function viewGate() {
  root.innerHTML = `<div class="auth-wrap"><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button><div class="auth-card card center" style="padding:32px;max-width:520px">
    <a class="brand" href="/" style="justify-content:center"><img src="/assets/logo.svg" alt="">BerryTwin</a>
    <div class="ic-circle lg acc" style="margin-top:22px">${icon("smartphone", 24)}</div><h2>BerryTwin runs in the app</h2>
    <p class="muted">To connect real berries, record trips and see your data, download BerryTwin for Windows, Mac, Android or iPhone. Drivers use the BerryTwin Driver app.</p>
    <div class="row" style="justify-content:center"><a class="btn lg" href="/download/">${icon("download", 16)}Download the app</a><a class="btn ghost lg" href="/app/">Try the simulation</a></div>
    <p class="tiny muted" style="margin-top:16px">Got a shared trip report link? It still opens here in the browser.</p></div></div>`;
}
function pairFlow() {
  if (DEMO) return simOnly();
  const ble = bleSupported().ok;
  modal(`<h2>Pair a berry</h2>
    <div class="tabs" id="pt"><button data-m="bt" class="${ble ? "on" : ""}" ${ble ? "" : "disabled"}>Bluetooth</button><button data-m="wifi" class="${ble ? "" : "on"}">Wi-Fi code${ble ? "" : " (iPhone)"}</button></div>
    <div id="mbt" class="${ble ? "" : "hide"}">
    <ol class="small muted" style="padding-left:18px"><li>Switch the berry on (slide switch).</li><li>Hold its <b>BOOT</b> button for 2 seconds — the light blinks 3 times. Pairing stays open for 2 minutes.</li><li>Press <b>Find berry</b> and pick “BerryTwin-XXXX”.</li></ol>
    <div id="pst" class="small" style="margin:12px 0"></div>
    <div id="pform" class="hide"><div class="field"><label>Name</label><input id="pname" placeholder="e.g. Top crate"></div>
      <div class="field"><label>Phone hotspot name (Wi-Fi)</label><input id="pssid" placeholder="Driver's phone hotspot name"></div>
      <div class="field"><label>Hotspot password</label><input id="ppass" type="password" autocomplete="off"></div>
      <p class="tiny muted">The hotspot details go straight to the berry over Bluetooth. They are not stored on our servers.</p></div>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="pgo">Find berry</button></div></div>
    <div id="mwifi" class="${ble ? "hide" : ""}">
    <ol class="small muted" style="padding-left:18px;line-height:1.7"><li>Switch the berry on and hold <b>BOOT</b> for 2 seconds (3 blinks).</li>
      <li>On this phone open <b>Settings → Wi-Fi</b> and join <b>BerryTwin-XXXX</b> (password <b>berrytwin</b>). A setup page opens — if not, open <b>192.168.4.1</b>.</li>
      <li>Enter the <b>driver's hotspot</b> name and password there and tap <b>Save and connect</b>. Turn the hotspot on.</li>
      <li>When the page says <b>Connected</b>, come back here and type the 6-digit code it shows.</li></ol>
    <div class="grid g2" style="gap:10px"><div class="field"><label>Pairing code</label><input id="wcode" inputmode="numeric" maxlength="6" placeholder="123456" style="letter-spacing:4px;font-weight:600"></div>
      <div class="field"><label>Name</label><input id="wname" placeholder="e.g. Top crate"></div></div>
    <div id="wst" class="small" style="margin-bottom:8px"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="wgo">Pair</button></div></div>`,
  (m, close) => {
    let b = null, info = null, pinfo = null;
    m.querySelectorAll("[data-close]").forEach(x => x.onclick = close);
    $("#pt", m).onclick = e => { const k = e.target.dataset.m; if (!k || e.target.disabled) return;
      m.querySelectorAll("#pt button").forEach(x => x.classList.toggle("on", x.dataset.m === k));
      $("#mbt", m).classList.toggle("hide", k !== "bt"); $("#mwifi", m).classList.toggle("hide", k !== "wifi"); };
    $("#wgo", m).onclick = async e => {
      const btn = e.target; busy(btn, true, "Pairing…"); $("#wst", m).textContent = "";
      try { const r = await api("/devices/pair-code", { body: { code: $("#wcode", m).value, name: $("#wname", m).value } });
        toast("Berry paired"); close(); location.hash = "#/berry/" + r.device.id; }
      catch (err) { $("#wst", m).innerHTML = `<span class="bad-t">${icon("alert-triangle", 15)} ${esc(err.message)}</span>`; busy(btn, false); }
    };
    $("#pgo", m).onclick = async e => {
      const btn = e.target, st = $("#pst", m);
      try {
        if (!b) {
          busy(btn, true, "Searching…"); st.textContent = "";
          b = await connectBerry(); info = b.info;
          st.innerHTML = `${icon("check-circle", 15, "ok-t")} Connected to <b>${U(b.name || info.id)}</b> · firmware ${U(info.fw)} ${info.bat != null ? ` · battery ${info.bat}%` : ""}`;
          pinfo = await b.pairInfo();
          $("#pform", m).classList.remove("hide"); $("#pname", m).value = "Berry " + info.id.slice(-4).toUpperCase();
          busy(btn, false); btn.textContent = "Pair";
          return;
        }
        busy(btn, true, "Pairing…");
        const r = await api("/devices/pair", { body: { device_id: pinfo.id, token: pinfo.token, name: $("#pname", m).value, fw: pinfo.fw, hw: pinfo.hw } });
        const ssid = $("#pssid", m).value.trim();
        if (ssid) { await b.setWifi(ssid, $("#ppass", m).value, 0); st.innerHTML += "<br>Testing the hotspot…";
          try { const t = await b.testWifi(); st.innerHTML += t.ok ? " connected." : " not reachable now (it will keep trying)."; } catch { st.innerHTML += " no answer."; } }
        await b.setConfig(r.device.config, r.device.cfg_ver);
        toast("Berry paired"); close(); location.hash = "#/berry/" + r.device.id;
      } catch (err) { st.innerHTML = `<span class="bad-t">${icon("alert-triangle", 15)} ${esc(err.message)}</span>`; busy(btn, false); }
    };
  });
}

async function viewBerry(id) {
  shell("Berry", `<div class="empty"><span class="spin"></span></div>`);
  const [{ device: d }, fw] = await Promise.all([api("/devices/" + id), api("/firmware/latest?v=" + "0")]);
  const latest = fw.firmware;
  const needsFw = latest && d.fw && cmpV(d.fw, latest.version) < 0;
  $(".topbar h1").innerHTML = `${U(d.name)} <span class="pill ${d.online ? "ok" : ""}">${d.online ? "Online" : "Last seen " + fmtAgo(d.last_seen)}</span> ${linkPill(d.link)}`;
  $("#view").innerHTML = `
    ${needsFw ? `<div class="notice info row" style="margin-bottom:16px">${icon("download", 15)}<span class="grow">Firmware ${U(latest.version)} is available (this berry has ${U(d.fw)}). ${U(latest.notes || "")}</span>${d.fw_pending ? `<span class="pill info">Installing ${U(d.fw_pending.version)} at next sync</span>` : `<button class="btn sm" data-t="fwwifi">Update over Wi-Fi</button>`}${bleSupported().ok ? `<button class="btn ghost sm" data-t="fw">Over Bluetooth</button>` : ""}</div>` : ""}
    <div class="grid g4" style="margin-bottom:16px">
      <div class="card"><div class="stat-l">${icon("zap", 15)}Last knock</div><div class="kpi">${d.last ? d.last[1] : "–"}<small> g</small></div></div>
      <div class="card"><div class="stat-l">${icon("thermometer", 15)}Temperature</div><div class="kpi">${d.last && d.last[2] != null ? d.last[2] : "–"}<small> °C</small></div></div>
      <div class="card"><div class="stat-l">${icon("compress", 15)}Squeeze</div><div class="kpi">${d.last && d.last[3] != null ? d.last[3] : "–"}<small> %</small></div></div>
      <div class="card"><div class="stat-l">${icon("battery", 15)}Battery</div>${d.battery != null ? `<div class="kpi">${d.battery}<small> %</small></div>` : `<div class="kpi" style="font-size:16px;padding-top:8px">Not measured</div><div class="tiny muted">Charge before every trip</div>`}</div>
    </div>
    <div class="tabs" id="tabs"><button data-tab="charts" class="on">Readings</button><button data-tab="settings">Settings</button><button data-tab="bt">Bluetooth tools</button><button data-tab="about">About</button></div>
    <div id="tab"></div>`;
  const tabs = {
    charts: async () => {
      $("#tab").innerHTML = `<div class="row" style="margin-bottom:12px"><select id="rng" style="width:auto"><option value="21600">Last 6 hours</option><option value="86400" selected>Last 24 hours</option><option value="259200">Last 3 days</option><option value="604800">Last 7 days</option></select>
        <span class="grow"></span><button class="btn ghost sm" id="csv">${icon("download", 14)}Export CSV</button></div>
        <div class="grid g2"><div class="card"><h3>Knocks (g)</h3><canvas class="chart" id="cg"></canvas></div><div class="card"><h3>Temperature (°C)</h3><canvas class="chart" id="ct"></canvas></div>
        <div class="card"><h3>Squeeze (%)</h3><canvas class="chart" id="cs"></canvas></div><div class="card"><h3>Pressure sensor</h3><p class="small muted" style="margin:0">Squeeze is measured by a thin pressure sensor under the soft button in the lid. Calibrate it with the lid closed and unloaded ("empty"), then with your reference press ("full") in Bluetooth tools or the Windows/Mac developer tools.</p><canvas class="chart hide" id="cb"></canvas></div></div>`;
      let rows = [];
      const load = async () => {
        const to = Math.floor(Date.now() / 1000), from = to - +$("#rng").value;
        rows = (await api(`/devices/${id}/readings?from=${from}&to=${to}`)).rows;
        const c = d.config;
        drawChart($("#cg"), [{ color: COLORS[0], pts: rows.map(r => [r[0], r[1]]) }], { lines: [{ v: c.shock_warn_g, color: "#d97706" }, { v: c.shock_bad_g, color: "#dc2626" }], min: 0 });
        drawChart($("#ct"), [{ color: COLORS[1], pts: rows.map(r => [r[0], r[2]]) }], { lines: [{ v: c.temp_hi_c, color: "#d97706" }, { v: c.temp_lo_c, color: "#2563eb" }] });
        drawChart($("#cs"), [{ color: COLORS[3], pts: rows.map(r => [r[0], r[3]]) }], { lines: [{ v: c.squeeze_warn, color: "#d97706" }, { v: c.squeeze_bad, color: "#dc2626" }], min: 0, max: 100 });
        drawChart($("#cb"), [{ color: COLORS[2], pts: rows.map(r => [r[0], r[4]]) }], { min: 0, max: 100 });
      };
      $("#rng").onchange = load; await load();
      $("#csv").onclick = () => downloadCsv(`${d.name}.csv`, ["time", "knock_g", "temp_c", "squeeze_pct", "battery_pct", "flags"], rows.map(r => [new Date(r[0] * 1000).toISOString(), ...r.slice(1)]));
    },
    settings: () => {
      const c = d.config;
      const f = (k, label, unit, step = 1) => `<div class="field"><label>${label}</label><div class="row" style="flex-wrap:nowrap"><input type="number" step="${step}" name="${k}" value="${c[k]}"><span class="small muted" style="min-width:40px">${unit}</span></div></div>`;
      $("#tab").innerHTML = `<form class="card" id="cfg"><h3>Limits and logging</h3><p class="muted small">Saved online; the berry picks them up the next time it reaches the hotspot. Connect over Bluetooth to send them at once.</p>
        <div class="grid g3">${f("shock_warn_g", "Knock warning", "g", .1)}${f("shock_bad_g", "Hard knock", "g", .1)}${f("log_interval_s", "Log every", "sec")}
        ${f("temp_lo_c", "Too cold below", "°C", .5)}${f("temp_hi_c", "Too warm above", "°C", .5)}${f("upload_interval_s", "Sync every", "sec")}
        ${f("squeeze_warn", "Squeeze warning", "%")}${f("squeeze_bad", "Crushed", "%")}<div class="field"><label>Light</label><select name="led"><option value="1" ${c.led ? "selected" : ""}>Blink on each reading</option><option value="0" ${!c.led ? "selected" : ""}>Off (save battery)</option></select></div></div>
        <div class="row"><button class="btn">Save</button><button type="button" class="btn ghost" id="sendbt">Save and send over Bluetooth</button></div>
        <p class="tiny muted" style="margin-top:12px">The default limits (3 g, 6 g, 0–10 °C, 40/70 %) are starting guesses until they are calibrated against real bruising.</p></form>
        <div class="card" style="margin-top:16px"><h3>Name & updates</h3><div class="grid g2"><div class="field"><label>Name</label><input id="nm" value="${esc(d.name)}"></div>
        <div class="field"><label>Firmware channel</label><select id="ch"><option value="stable">Stable</option><option value="beta">Beta (early updates)</option></select></div></div><button class="btn ghost" id="svn">Save</button></div>
        <div class="card" style="margin-top:16px"><h3>Remove this berry</h3><p class="muted small">Frees a slot on your kit. Its readings stay in your trips.</p><button class="btn danger" id="rm">Remove from my account</button></div>`;
      const save = async (bt) => {
        const fd = new FormData($("#cfg")); const config = {};
        for (const [k, v] of fd) config[k] = k === "led" ? v === "1" : +v;
        const r = await api(`/devices/${id}/config`, { body: { config } });
        d.config = r.device.config; d.cfg_ver = r.device.cfg_ver;
        if (bt) { const b = await connectBerry(id); await b.setConfig(d.config, d.cfg_ver); toast("Sent to the berry"); } else toast("Saved. " + r.note);
      };
      $("#cfg").onsubmit = async e => { e.preventDefault(); try { await save(false); } catch (er) { toast(er.message); } };
      $("#sendbt").onclick = async e => { busy(e.target, true, "Sending…"); try { await save(true); } catch (er) { toast(er.message); } busy(e.target, false); };
      $("#svn").onclick = async () => { await api("/devices/" + id, { body: { name: $("#nm").value, channel: $("#ch").value } }); toast("Saved"); };
      $("#rm").onclick = async () => { if (!confirm(T(`Remove ${d.name} from your account?`))) return; await api(`/devices/${id}/unpair`, { body: {} }); toast("Removed"); location.hash = "#/berries"; };
    },
    bt: () => {
      if (DEMO) { $("#tab").innerHTML = `<div class="card empty"><div class="big">${icon("bluetooth")}</div><b>Bluetooth tools are in the app</b><p class="small">Firmware updates, hotspot setup and log downloads talk to a real berry, so they only work in the BerryTwin app.</p><a class="btn" href="/download/">${icon("download", 15)}Download the app</a></div>`; return; }
      const sup = bleSupported();
      $("#tab").innerHTML = `
        <div class="card" style="margin-bottom:16px"><h3 class="row" style="gap:8px">${icon("wifi", 16)}Update over Wi-Fi <span class="pill">works on every phone</span></h3>
          <p class="muted small">The berry downloads the new firmware itself the next time it syncs through the hotspot (within 8 minutes), checks its SHA-256 and only then installs it. This berry: <b>${U(d.fw || "?")}</b> · latest: <b>${U(latest?.version || "none")}</b>.</p>
          <div class="row">${d.fw_pending ? `<span class="pill info">Waiting: ${U(d.fw_pending.version)} installs at the next sync</span><button class="btn ghost sm" id="fwcancel">Cancel</button>` : `<button class="btn" data-t="fwwifi" ${!latest || (d.fw && cmpV(d.fw, latest.version) >= 0) ? "disabled" : ""}>Update over Wi-Fi</button>`}</div></div>
        <div class="card" style="margin-bottom:16px"><h3 class="row" style="gap:8px">${icon("key", 16)}Change hotspot without Bluetooth</h3>
          <p class="muted small">Hold the berry's <b>BOOT</b> button for 2 seconds, join the Wi-Fi network <b>BerryTwin-${U(d.id.slice(-4).toUpperCase())}</b> (password <b>berrytwin</b>) and enter the new hotspot on the page that opens (or 192.168.4.1).</p></div>
        ${!sup.ok ? `<div class="notice warn" style="margin-bottom:16px">${esc(sup.why)}</div>` : ""}
        <div class="grid g2">
        <div class="card"><h3 class="row" style="gap:8px">${icon("download", 16)}Firmware update</h3><p class="muted small">This berry: <b>${U(d.fw || "?")}</b>. Latest: <b>${U(latest?.version || "none")}</b>. The app downloads the firmware, checks its SHA-256, and sends it over Bluetooth (about 2–4 minutes). Keep the phone next to the berry.</p>
          <div class="bar hide" id="fwbar"><i style="width:0"></i></div><div id="fwst" class="small" style="margin:8px 0"></div><button class="btn" data-t="fw" ${!latest ? "disabled" : ""}>Update firmware</button></div>
        <div class="card"><h3 class="row" style="gap:8px">${icon("wifi", 16)}Hotspot</h3><p class="muted small">The berry syncs through the driver's phone hotspot. Save up to 3.</p>
          <div class="grid g2" style="gap:8px"><input id="ws" placeholder="Hotspot name"><input id="wp" type="password" placeholder="Password"></div>
          <div class="row" style="margin-top:10px"><select id="wslot" style="width:auto"><option value="0">Slot 1</option><option value="1">Slot 2</option><option value="2">Slot 3</option></select><button class="btn ghost" id="wsave">Save & test</button></div><div id="wst" class="small" style="margin-top:8px"></div></div>
        <div class="card"><h3 class="row" style="gap:8px">${icon("file-down", 16)}Download log</h3><p class="muted small">No hotspot on the trip? Pull the readings over Bluetooth and upload them.</p><div id="dlst" class="small" style="margin-bottom:8px"></div><button class="btn ghost" id="dl">Download and upload</button></div>
        <div class="card"><h3 class="row" style="gap:8px">${icon("wrench", 16)}Tools</h3><div class="row"><button class="btn ghost sm" id="idf">Blink the light</button><button class="btn ghost sm" id="up">Sync now</button><button class="btn ghost sm" id="cz">Calibrate squeeze: empty</button><button class="btn ghost sm" id="cf">Calibrate: full press</button></div><pre id="live" class="tiny mono" style="white-space:pre-wrap;margin-top:12px;color:var(--ink-3)"></pre></div>
        </div>`;
      const live = $("#live");
      const withB = async (btn, label, fn) => { busy(btn, true, label); try { const b = await connectBerry(id); b.onInfo = i => live.textContent = JSON.stringify(i, null, 1); live.textContent = JSON.stringify(b.info, null, 1); await fn(b); } catch (e) { toast(e.message); } busy(btn, false); };
      $("#idf").onclick = e => withB(e.target, "", b => b.identify());
      $("#up").onclick = e => withB(e.target, "", async b => { await b.cmd({ cmd: "upload" }); toast("The berry will try the hotspot after you disconnect"); });
      $("#cz").onclick = e => withB(e.target, "", async b => { const r = await b.calSqueeze("zero"); toast("Empty level saved (" + r.raw + ")"); });
      $("#cf").onclick = e => withB(e.target, "", async b => { const r = await b.calSqueeze("full"); toast("Full-press level saved (" + r.raw + ")"); });
      $("#wsave").onclick = e => withB(e.target, "Testing…", async b => { await b.setWifi($("#ws").value.trim(), $("#wp").value, +$("#wslot").value);
        const t = await b.testWifi(); $("#wst").innerHTML = t.ok ? `<span class="ok-t">${icon("check-circle", 15)} The berry reached the internet through it</span>` : `<span class="warn-t">${icon("alert-triangle", 15)}</span> Saved, but the berry couldn't connect right now. Check the hotspot is on and 2.4 GHz.`; });
      $("#dl").onclick = e => withB(e.target, "Downloading…", async b => {
        const { rows, upto } = await b.dump(false, n => $("#dlst").textContent = n + " readings…");
        $("#dlst").textContent = `${rows.length} readings downloaded. Uploading…`;
        const r = await api(`/devices/${id}/upload`, { body: { rows, fw: b.info.fw, bat: b.info.bat } });
        await b.ack(upto); $("#dlst").textContent = `Done: ${r.accepted} new readings saved${r.alerts ? `, ${r.alerts} alerts` : ""}.`;
      });
    },
    about: () => {
      $("#tab").innerHTML = `<div class="card"><div class="kv"><b>ID</b><span class="mono">${d.id.toUpperCase()}</span><b>Firmware</b><span>${U(d.fw || "?")} (${U(d.hw)})</span>
        <b>Paired</b><span>${fmtTime(d.paired_at)}</span><b>Last seen</b><span>${fmtTime(d.last_seen)}</span><b>Readings stored</b><span>${d.rows}</span>
        <b>Wi-Fi signal</b><span>${d.rssi != null ? d.rssi + " dBm" : "–"}</span><b>Settings version</b><span>${d.cfg_ver}</span></div></div>`;
    }
  };
  const go = t => { $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t)); tabs[t](); };
  $("#tabs").onclick = e => { if (e.target.dataset.tab) go(e.target.dataset.tab); };
  $("#view").addEventListener("click", async e => {
    const b = e.target.closest("[data-t=fw]"); if (b) firmwareUpdate(d, latest, b);
    const w = e.target.closest("[data-t=fwwifi]");
    if (w) { if (DEMO) return simOnly(); busy(w, true, "Requesting…");
      try { const r = await api(`/devices/${id}/ota-wifi`, { body: {} }); toast(r.note, 6000); viewBerry(id); } catch (er) { toast(er.message); busy(w, false); } }
    if (e.target.closest("#fwcancel")) { await api(`/devices/${id}/ota-wifi`, { body: { cancel: true } }); toast("Cancelled"); viewBerry(id); }
  });
  go("charts");
}
const cmpV = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

async function firmwareUpdate(d, latest, btn) {
  if (DEMO) return simOnly();
  if (!latest) return;
  if (!$("#fwbar")) { $$("#tabs button").find(b => b.dataset.tab === "bt")?.click(); await sleep(50); btn = $("#tab [data-t=fw]"); }
  const bar = $("#fwbar"), st = $("#fwst");
  busy(btn, true, "Updating…"); bar.classList.remove("hide");
  try {
    st.textContent = "Downloading firmware " + latest.version + "…";
    const r = await fetch(API + latest.url); if (!r.ok) throw new Error("Download failed");
    const bin = await r.arrayBuffer();
    const sha = await sha256hex(bin);
    if (sha !== latest.sha256) throw new Error("The downloaded file failed its SHA-256 check. Nothing was sent to the berry.");
    st.textContent = "Connecting to the berry…";
    const b = await connectBerry(d.id);
    st.textContent = "Sending to the berry — keep the phone close…";
    await b.ota(bin, sha, (p, bps) => { bar.firstChild.style.width = (p * 100).toFixed(1) + "%"; st.textContent = `Sending… ${(p * 100).toFixed(0)}% · ${(bps / 1024).toFixed(1)} KB/s`; });
    st.textContent = "Installed. The berry is restarting with " + latest.version + ".";
    await api(`/devices/${d.id}/firmware-done`, { body: { version: latest.version } });
    toast("Firmware updated to " + latest.version);
  } catch (e) { st.textContent = "Update failed: " + e.message + " The berry keeps its current firmware."; }
  busy(btn, false);
}

function downloadCsv(name, head, rows) {
  const csv = [head, ...rows].map(r => r.map(v => v == null ? "" : String(v).includes(",") ? `"${v}"` : v).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; a.click();
}

async function viewTrips() {
  shell("Trips", `<div class="empty"><span class="spin"></span></div>`, `<a class="btn" href="#/trips/new">${icon("plus", 15)}New trip</a>`);
  const j = await api("/trips");
  $("#view").innerHTML = j.trips.length ? `<div class="card" style="padding:0;overflow-x:auto"><table class="t"><tr><th>Trip</th><th>Route</th><th>Started</th><th>Berries</th><th>GPS</th><th></th></tr>
    ${j.trips.map(t => `<tr style="cursor:pointer" onclick="location.hash='#/trip/${t.id}'"><td><b>${U(t.name)}</b><div class="tiny muted">${U(t.crop)}</div></td><td class="small">${U(t.from || "?")} → ${U(t.to || "?")}</td>
      <td class="small">${fmtTime(t.start)}</td><td>${t.devices.length}</td><td class="small">${t.points}</td><td>${t.status === "live" ? `<span class="pill live">Live</span>` : `<span class="pill">Completed</span>`}</td></tr>`).join("")}</table></div>`
    : `<div class="card empty"><div class="big">${icon("truck")}</div><b>No trips yet</b><p class="small">Start a trip when the truck leaves the farm.</p><a class="btn" href="#/trips/new">Start a trip</a></div>`;
}

async function viewNewTrip() {
  shell("New trip", `<div class="empty"><span class="spin"></span></div>`);
  const j = await api("/devices");
  $("#view").innerHTML = `<form class="card" id="nt" style="max-width:720px">
    <div class="grid g2"><div class="field"><label>Trip name</label><input name="name" value="Trip ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}"></div>
    <div class="field"><label>Crop</label><input name="crop" value="Strawberry"></div>
    <div class="field"><label>From</label><input name="from" placeholder="Farm / town"></div><div class="field"><label>To</label><input name="to" placeholder="Market / buyer"></div>
    <div class="field"><label>Vehicle</label><input name="vehicle" placeholder="e.g. GJ01 AB 1234, open pickup"></div><div class="field"><label>Driver</label><input name="driver"></div></div>
    <label>Berries on this trip, and where each one is packed</label>
    ${j.devices.map(d => `<div class="row" style="margin:6px 0"><label class="row" style="margin:0;flex:1;font-weight:500"><input type="checkbox" name="dev" value="${d.id}" checked style="width:auto"> ${U(d.name)}</label><input name="label_${d.id}" placeholder="e.g. top crate, foam liner" style="max-width:260px"></div>`).join("") || `<p class="muted small">No berries paired — you can still record the route.</p>`}
    <div class="field" style="margin-top:12px"><label>Notes</label><textarea name="notes" rows="2" placeholder="Packing method, crate type, stacking…"></textarea></div>
    <div class="notice info small" style="margin-top:6px">${icon("truck", 15)}After you start, you'll get a <b>6-letter driver code</b>. Send it to the driver — the <b>BerryTwin Driver</b> app records the route from their phone and shows them the berries' status.</div>
    <label class="row small" style="font-weight:500;margin-top:10px"><input type="checkbox" id="rec" style="width:auto"> Also record the route with <i>this</i> device's GPS (only if you are travelling with the truck)</label>
    <button class="btn lg" style="margin-top:16px">${icon("play", 16)}Start trip</button></form>`;
  $("#nt").onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(e.target), devices = fd.getAll("dev"), labels = {};
    for (const id of devices) labels[id] = fd.get("label_" + id);
    const btn = $("#nt button.btn.lg"); busy(btn, true, "Starting…");
    try {
      const r = await api("/trips", { body: { name: fd.get("name"), crop: fd.get("crop"), from: fd.get("from"), to: fd.get("to"), vehicle: fd.get("vehicle"), driver: fd.get("driver"), notes: fd.get("notes"), devices, labels } });
      if ($("#rec").checked) await tracker.start(r.trip.id).catch(er => toast(er.message));
      store.set("showDriverCode", r.trip.id);
      location.hash = "#/trip/" + r.trip.id;
    } catch (er) { toast(er.message); busy(btn, false); }
  };
}

let map = null;
const linkPill = l => l === "ok" ? `<span class="pill ok">Hotspot OK</span>` : l === "lost" ? `<span class="pill vio">Hotspot lost</span>` : `<span class="pill">Waiting for hotspot</span>`;
function driverCodeModal(t) {
  if (DEMO) return simOnly();
  modal(`<h2>Send the trip to the driver</h2><p class="muted small">The driver installs <b>BerryTwin Driver</b> and types this code. Their phone then records the route and shows the berries' status. The code stops working when you end the trip.</p>
    <div id="dc" class="center mono" style="font-size:34px;font-weight:600;letter-spacing:10px;color:var(--ink);margin:16px 0;padding:14px;border:1px solid var(--line);border-radius:8px;background:var(--bg)"><span class="spin"></span></div>
    <div class="row" style="justify-content:center"><a class="btn" id="wa" target="_blank">${icon("send", 15)}Send on WhatsApp</a><button class="btn ghost" id="cp">${icon("copy", 15)}Copy message</button><button class="btn ghost" id="nw">${icon("refresh", 15)}New code</button></div>
    <p class="tiny muted center" style="margin-top:12px">Driver app: <a href="/driver/" target="_blank">berrytwin.netlify.app/driver</a></p>`, async (m) => {
    let msg = "";
    const load = async () => {
      const r = await api(`/trips/${t.id}/driver`, { body: {} });
      $("#dc", m).textContent = r.code;
      msg = r.message + "\nApp: " + r.link;
      $("#wa", m).href = "https://wa.me/?text=" + encodeURIComponent(msg);
    };
    try { await load(); } catch (e) { $("#dc", m).textContent = "–"; toast(e.message); }
    $("#cp", m).onclick = () => { navigator.clipboard?.writeText(msg); toast("Copied"); };
    $("#nw", m).onclick = () => load().catch(e => toast(e.message));
  });
}
async function viewTrip(id, shared = false) {
  clearTimeout(window.__tripRefresh);
  if (!shared) shell("Trip", `<div class="empty"><span class="spin"></span></div>`);
  else root.innerHTML = `<div class="main" style="font-size:14px"><div class="topbar"><a class="brand" href="/"><img src="/assets/logo.svg" alt="">BerryTwin</a><h1 style="margin-left:14px;padding-left:14px;border-left:1px solid var(--line)">Trip report</h1><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button></div><div class="content" style="margin:0 auto"><div id="view"><div class="empty"><span class="spin"></span></div></div></div></div>`;
  const rep = await api(shared ? "/share/" + id : "/trips/" + id, { noSignout: shared });
  const t = rep.trip, live = t.status === "live" && !shared;
  const lv = live ? await api(`/trips/${id}/live`).catch(() => null) : null;
  const recording = tracker.active() === t.id;
  if (!shared) $(".topbar h1").innerHTML = `${U(t.name)} ${live ? `<span class="pill live">Live</span>` : ""}`;
  const lost = rep.link_events.filter(e => e.kind === "lost");
  const nextAt = Date.now() + REFRESH_MS;
  $("#view").innerHTML = `
    <div class="card" style="margin-bottom:16px"><div class="row" style="align-items:flex-start;gap:14px"><div class="grow"><div class="meta"><span>${icon("route", 15)}<b>${U(t.from || "?")} → ${U(t.to || "?")}</b></span><span>${U(t.crop)}</span><span>${rep.distance_km} km</span><span>${icon("clock", 15)}${fmtTime(t.start)} – ${t.end ? fmtTime(t.end) : "now"}</span>
      ${t.vehicle ? `<span>${icon("truck", 15)}${U(t.vehicle)}</span>` : ""}${t.driver?.name || t.driver_name ? `<span>${icon("user", 15)}${U(t.driver?.name || t.driver_name)}</span>` : ""}</div>
      ${t.notes ? `<p class="small muted" style="margin:10px 0 0;display:flex;gap:6px">${icon("file", 15)}${U(t.notes)}</p>` : ""}</div>
      ${shared ? "" : `<div class="row" style="gap:6px">${live ? `<button class="btn sm" id="dcode">${icon("truck", 14)}Driver code</button>` + (recording ? `<span id="gpsState" class="small muted">Recording here</span>` : "") + `<button class="btn ghost sm" id="end">${icon("stop", 14)}End trip</button>` : ""}
        <button class="btn ghost sm" id="mail">${icon("mail", 14)}Email report</button><button class="btn ghost sm" id="share">${icon("share", 14)}Share</button><button class="btn ghost sm" id="csv">${icon("download", 14)}CSV</button><button class="btn danger sm icon" id="del" title="Delete trip" aria-label="Delete trip">${icon("trash", 14)}</button></div>`}</div></div>
    ${lv ? `<div class="card" style="margin-bottom:16px"><div class="row" style="margin-bottom:14px"><h3 class="grow" style="margin:0;display:flex;align-items:center;gap:8px;min-width:150px">${icon("activity", 16)}Live status</h3><span class="tiny muted" id="upd">Updated <span data-no-tr>${new Date().toLocaleTimeString(LOCALE(), { hour: "2-digit", minute: "2-digit" })}</span> · next in <b id="updN" style="font-weight:inherit">8</b> min</span><button class="btn ghost sm" id="rf">${icon("refresh", 14)}Refresh</button></div>
      <div class="grid g3" style="gap:10px;padding-bottom:12px">
        <div><div class="tiny muted">Driver</div><b class="row" style="gap:7px;color:var(--ink)"><span class="dot ${lv.driver?.active ? "on" : ""}"></span>${lv.driver?.active ? `<span data-no-tr>${esc(lv.driver.name || T("Driver"))}</span> connected` : lv.driver?.joined ? "Driver left" : "Not joined yet"}</b>
          <div class="tiny muted">${lv.driver?.last_gps ? "last GPS " + fmtAgo(lv.driver.last_gps) : "no GPS from the driver yet"}</div>${lv.driver?.phone ? `<div class="row" style="gap:6px;margin-top:8px"><a class="btn ghost sm" href="tel:${esc(lv.driver.phone.replace(/\s/g, ""))}">${icon("phone", 14)}${U(lv.driver.phone)}</a><a class="btn ghost sm" target="_blank" href="https://wa.me/${esc(waNumber(lv.driver.phone))}">WhatsApp</a></div>` : ""}</div>
        <div><div class="tiny muted">Position</div><b>${lv.position ? `${lv.position[1].toFixed(4)}, ${lv.position[2].toFixed(4)}` : "–"}</b><div class="tiny muted">${lv.position ? (lv.position[3] != null ? Math.round(lv.position[3]) + " km/h · " : "") + fmtAgo(lv.position[0] * 1000) : ""}</div></div>
        <div><div class="tiny muted">Hotspot</div><b>${lost.length ? `lost ${lost.length}× this trip` : "no drops so far"}</b></div></div>
      <div class="lst">${lv.devices.map(d => `<div class="small"><b class="grow">${U(d.name)}${d.label ? ` <span class="muted">(${U(d.label)})</span>` : ""}</b>
        ${linkPill(d.link)}<span class="muted">${d.last_upload ? "synced " + fmtAgo(d.last_upload) : "not synced yet"}</span><span>${batIcon(d.battery)}</span>${d.driver_ble?.connected && Date.now() - d.driver_ble.t < 15 * 60000 ? `<span class="pill info">Driver's phone nearby</span>` : ""}</div>`).join("")}</div></div>` : ""}
    ${!shared && (t.driver?.joined || lv?.driver?.joined || live) ? `<div class="card" id="chat" style="margin-bottom:16px"></div>` : ""}
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin-bottom:16px">${rep.summary.map(s => `<div class="card"><div class="row"><div class="grade ${s.grade}">${s.grade}</div><div class="grow"><b style="color:var(--ink)">${U(s.name)}</b><div class="tiny muted">${U(s.label || "")} · score ${s.score}/100</div></div></div>
      <div class="kv small" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line-2)"><b>Hard knocks</b><span>${s.bad} (of ${s.shocks} knocks), peak ${s.peak_g} g</span><b>Temperature</b><span>${s.temp_avg ?? "–"} °C avg, ${s.temp_min ?? "–"}–${s.temp_max ?? "–"} °C</span>
      <b>Time too warm</b><span>${s.minutes_warm} min</span><b>Max squeeze</b><span>${s.squeeze_max}%</span><b>Hotspot lost</b><span>${s.lost_count || 0}× · ${s.offline_minutes || 0} min offline</span><b>Readings</b><span>${s.rows}</span></div></div>`).join("") || `<div class="card muted small">No berries on this trip.</div>`}</div>
    <div class="card" style="padding:10px;margin-bottom:16px"><div id="map" class="map"></div><div class="legend"><span><i style="background:#15803d"></i>Start</span><span><i style="background:#0f172a"></i>${live ? "Now" : "End"}</span><span><i style="background:#d97706"></i>Knock / squeeze warning</span><span><i style="background:#dc2626"></i>Hard knock / crushed</span><span><i style="background:#6d28d9"></i>Hotspot lost</span><span><i class="ln"></i>No hotspot</span><span><i style="background:#1d4ed8"></i>Hotspot back</span><span class="grow"></span><span>${rep.gps.length} GPS points · ${rep.events.length} events</span></div></div>
    <div class="grid g2"><div class="card"><h3>Knocks (g)</h3><canvas class="chart" id="tg"></canvas></div><div class="card"><h3>Temperature (°C)</h3><canvas class="chart" id="tt"></canvas></div></div>
    <div class="card" style="margin-top:16px;padding:0;overflow-x:auto"><h3 style="padding:16px 14px 6px">Hotspot connection</h3><table class="t"><tr><th>Time</th><th>Berry</th><th>What</th><th>Where</th></tr>
      ${rep.link_events.slice().reverse().map(e => `<tr><td class="small">${fmtTime(e.t)}</td><td>${U(e.name)}</td><td>${e.kind === "lost" ? `<span class="pill vio">Lost${e.src === "server" ? " (no sync)" : ""}</span>` : `<span class="pill info">Back${e.minutes != null ? " after " + e.minutes + " min" : ""}</span>`}</td>
        <td class="small">${e.lat != null ? `<a href="https://maps.google.com/?q=${e.lat},${e.lon}" target="_blank">${e.lat.toFixed(4)}, ${e.lon.toFixed(4)}</a>` : "no GPS fix"}</td></tr>`).join("") || `<tr><td colspan="4" class="muted small">The berries never lost the driver's hotspot.</td></tr>`}</table></div>
    <div class="card" style="margin-top:16px;padding:0;overflow-x:auto"><h3 style="padding:16px 14px 6px">Damage events</h3><table class="t"><tr><th>Time</th><th>Berry</th><th>What</th><th>Speed</th><th>Where</th></tr>
      ${rep.events.slice(-300).reverse().map(e => `<tr><td class="small">${fmtTime(e.t)}</td><td>${U(e.name)}</td><td><span class="pill ${e.level === "bad" ? "bad" : "warn"}">${e.kind === "shock" ? e.g + " g knock" : e.sq + "% squeeze"}</span></td>
      <td class="small">${e.speed != null ? Math.round(e.speed) + " km/h" : "–"}</td><td class="small">${e.lat != null ? `<a href="https://maps.google.com/?q=${e.lat},${e.lon}" target="_blank">${e.lat.toFixed(4)}, ${e.lon.toFixed(4)}</a>` : "no GPS fix"}</td></tr>`).join("") || `<tr><td colspan="5" class="muted small">No knocks or squeezes over the limits.</td></tr>`}</table></div>
    <p class="tiny muted" style="margin-top:12px">${esc(rep.method)} Berries sync every 8 minutes through the driver's hotspot; GPS comes from the driver's phone.</p>`;
  if (map) { map.remove(); map = null; }
  map = L.map("map", { zoomControl: true });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map);
  const line = rep.gps.map(p => [p[1], p[2]]);
  if (line.length) {
    L.polyline(line, { color: "#be123c", weight: 4, opacity: .85 }).addTo(map);
    L.circleMarker(line[0], { radius: 8, color: "#fff", weight: 3, fillColor: "#15803d", fillOpacity: 1 }).addTo(map).bindPopup("Start");
    L.circleMarker(line[line.length - 1], { radius: 9, color: "#fff", weight: 3, fillColor: "#0f172a", fillOpacity: 1 }).addTo(map).bindPopup(live ? "Truck now (driver's phone)" : "End");
  }
  // Stretches with no hotspot: dashed purple along the route between "lost" and "back".
  for (const e of rep.link_events.filter(x => x.kind === "lost")) {
    const back = rep.link_events.find(x => x.kind === "back" && x.device === e.device && x.t > e.t);
    const seg = rep.gps.filter(p => p[0] >= e.t && p[0] <= (back ? back.t : 9e9)).map(p => [p[1], p[2]]);
    if (seg.length > 1) L.polyline(seg, { color: "#6d28d9", weight: 6, opacity: .75, dashArray: "8 8" }).addTo(map).bindPopup(`${U(e.name)}: no hotspot${back && back.minutes != null ? " for " + back.minutes + " min" : ""}`);
  }
  const evPts = [];
  for (const e of rep.link_events) if (e.lat != null) {
    evPts.push([e.lat, e.lon]);
    L.circleMarker([e.lat, e.lon], { radius: 8, color: "#fff", weight: 2, fillColor: e.kind === "lost" ? "#6d28d9" : "#1d4ed8", fillOpacity: .95 })
      .addTo(map).bindPopup(`<b>${U(e.name)}</b><br>${e.kind === "lost" ? "Hotspot lost" : "Hotspot back" + (e.minutes != null ? " after " + e.minutes + " min" : "")}<br>${fmtTime(e.t)}`);
  }
  for (const e of rep.events) if (e.lat != null) {
    evPts.push([e.lat, e.lon]);
    L.circleMarker([e.lat, e.lon], { radius: e.level === "bad" ? 10 : 7, color: "#fff", weight: 2, fillColor: e.level === "bad" ? "#dc2626" : "#d97706", fillOpacity: .95 })
      .addTo(map).bindPopup(`<b>${U(e.name)}</b><br>${e.kind === "shock" ? e.g + " g knock" : e.sq + "% squeeze"}<br>${fmtTime(e.t)}${e.speed != null ? "<br>" + Math.round(e.speed) + " km/h" : ""}`);
  }
  const all = [...line, ...evPts];
  if (all.length) map.fitBounds(all, { padding: [30, 30] }); else map.setView([22.99, 72.6], 7);
  drawChart($("#tg"), rep.devices.map((d, i) => ({ name: d.name, color: COLORS[i % 6], pts: d.rows.map(r => [r[0], r[1]]) })), { min: 0 });
  drawChart($("#tt"), rep.devices.map((d, i) => ({ name: d.name, color: COLORS[i % 6], pts: d.rows.map(r => [r[0], r[2]]) })));
  if (shared) return;
  const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
  on("#dcode", () => driverCodeModal(t));
  if ($("#chat")) driverChat(id, live, lv);
  on("#rf", () => viewTrip(id));
  if (live && store.get("showDriverCode") === t.id) { store.del("showDriverCode"); driverCodeModal(t); }
  on("#end", async () => { if (!confirm(T("End this trip? The driver's code stops working."))) return; await tracker.stop(); await api(`/trips/${id}/end`, { body: {} }); toast("Trip ended"); viewTrip(id); });
  on("#mail", () => modal(`<h2>Email this report</h2><div class="field"><label>Send to</label><input id="mto" type="email" value="${esc(me?.email || "")}"></div><div class="row" style="justify-content:flex-end"><button class="btn" id="msend">Send</button></div>`,
    (m, close) => $("#msend", m).onclick = async e => { busy(e.target, true); try { const r = await api(`/trips/${id}/email`, { body: { to: $("#mto", m).value } }); toast("Sent to " + r.sent_to); close(); } catch (er) { toast(er.message); busy(e.target, false); } }));
  on("#share", async () => { const r = await api(`/trips/${id}/share`, { body: {} }); const url = location.origin + "/app/#/shared/" + r.share;
    modal(`<h2>Share link</h2><p class="small muted">Anyone with this link can see this trip report (no sign-in).</p><input value="${url}" readonly onclick="this.select()"><div class="row" style="margin-top:12px;justify-content:space-between"><button class="btn danger sm" id="soff">Turn the link off</button><button class="btn" id="scp">Copy</button></div>`,
      (m, close) => { $("#scp", m).onclick = () => { navigator.clipboard?.writeText(url); toast("Copied"); }; $("#soff", m).onclick = async () => { await api(`/trips/${id}/share`, { body: { off: true } }); toast("Link turned off"); close(); }; }); });
  on("#csv", () => { const rows = []; for (const d of rep.devices) for (const r of d.rows) rows.push([d.name, new Date(r[0] * 1000).toISOString(), ...r.slice(1), r[5] & 4 ? "hotspot lost" : r[5] & 8 ? "hotspot back" : ""]);
    downloadCsv(`${t.name}.csv`, ["berry", "time", "knock_g", "temp_c", "squeeze_pct", "battery_pct", "flags", "note"], rows); });
  on("#del", async () => { if (!confirm(T("Delete this trip and its GPS track? Berry readings are kept."))) return; await api(`/trips/${id}/delete`, { body: {} }); location.hash = "#/trips"; });
  if (live) {
    const tick = () => { const el = $("#updN"); if (!el) return; el.textContent = Math.max(0, Math.ceil((nextAt - Date.now()) / 60000)); };
    window.__tripTick && clearInterval(window.__tripTick); window.__tripTick = setInterval(tick, 30000);
    window.__tripRefresh = setTimeout(() => { if (location.hash === "#/trip/" + id) viewTrip(id); }, REFRESH_MS);
  }
}

/* ---------------- messages with the driver ----------------
   The driver's app reads the owner's messages aloud, translated into the driver's language;
   the driver replies by typing or with one-tap replies. Replies are shown here with an English
   translation when they were written in another language. */
const LANG_NAME = { en: "English", hi: "Hindi", bn: "Bengali", mr: "Marathi", te: "Telugu", ta: "Tamil", gu: "Gujarati", ur: "Urdu", kn: "Kannada", or: "Odia", ml: "Malayalam", pa: "Punjabi", as: "Assamese" };
const myLang = () => (window.btI18n && window.btI18n.lang) || "en";
const waNumber = p => { const d = String(p || "").replace(/\D/g, ""); return d.length === 10 ? "91" + d : d; };
const OWNER_QUICK = ["Please call me", "Where are you now?", "Drive slowly on bad roads", "Please stop and check the crates", "Keep your hotspot on", "Thank you"];
async function driverChat(id, live, lv) {
  const box = $("#chat"); if (!box) return;
  clearInterval(window.__chatPoll);
  const st = { msgs: [], since: 0, orig: new Set() };
  box.innerHTML = `<div class="row" style="margin-bottom:10px"><h3 class="grow" style="margin:0;display:flex;align-items:center;gap:8px">${icon("message", 16)}Messages with the driver <span class="badge-n hide" id="chatN"></span></h3><span class="tiny muted" id="chatLang"></span></div>
    <div class="chat-list" id="chatList"><div class="empty small"><span class="spin"></span></div></div>
    ${live ? `<div class="chips" id="chatQuick">${OWNER_QUICK.map(q => `<button class="chip" type="button">${esc(q)}</button>`).join("")}</div>
    <form class="row" id="chatForm" style="gap:8px;flex-wrap:nowrap"><input id="chatIn" maxlength="500" placeholder="Write to the driver…" autocomplete="off"><button class="btn" id="chatSend">${icon("send", 15)}Send</button></form>` : `<p class="tiny muted" style="margin:8px 0 0">The trip has ended, so the driver can no longer receive messages.</p>`}`;
  const list = $("#chatList", box);
  const bubble = m => {
    const mine = m.from === "owner", showOrig = st.orig.has(m.id);
    const body = mine ? m.text : (showOrig || !m.translated ? m.text : m.shown);
    const tick = mine ? (m.read_driver ? `<span title="Read by the driver">${icon("check", 12)}${icon("check", 12)}</span>` : `<span title="Sent">${icon("check", 12)}</span>`) : "";
    return `<div class="msg ${mine ? "me" : "them"}"><div class="b">${U(body)}${m.quick ? ` <span class="tiny muted">· quick reply</span>` : ""}</div>
      <div class="m"><span>${fmtAgo(m.t)}</span>${!mine && m.translated ? ` · <a href="#" data-orig="${m.id}">${showOrig ? "show translation" : "translated from " + (LANG_NAME[m.lang] || m.lang) + " · show original"}</a>` : ""} ${tick}</div></div>`;
  };
  const paint = () => {
    list.innerHTML = st.msgs.length ? st.msgs.map(bubble).join("") : `<div class="small muted" style="padding:14px 4px">No messages yet. ${live ? "Your messages are read aloud to the driver in their language." : ""}</div>`;
    list.scrollTop = list.scrollHeight;
    list.querySelectorAll("[data-orig]").forEach(a => a.onclick = e => { e.preventDefault(); const k = a.dataset.orig; st.orig.has(k) ? st.orig.delete(k) : st.orig.add(k); paint(); });
  };
  const load = async () => {
    try {
      const j = await api(`/trips/${id}/messages?lang=${myLang()}${st.since ? "&since=" + st.since : ""}`);
      if (!st.since) st.msgs = j.messages; else for (const m of j.messages) { const i = st.msgs.findIndex(x => x.id === m.id); i >= 0 ? st.msgs[i] = m : st.msgs.push(m); }
      if (st.msgs.length) st.since = Math.max(...st.msgs.map(m => m.t)) - 1;
      const d = j.driver;
      $("#chatLang", box).innerHTML = d ? `<span data-no-tr>${esc(d.name || T("Driver"))}</span> reads in ${LANG_NAME[d.lang] || "English"}${d.active ? "" : " · not in the app right now"}` : "";
      paint();
    } catch (e) { list.innerHTML = `<div class="small muted">${esc(e.message)}</div>`; }
  };
  // refresh read ticks every so often (they change on old messages, which `since` skips)
  let n = 0;
  const poll = async () => { if (!document.body.contains(box)) { clearInterval(window.__chatPoll); return; } if (++n % 6 === 0) st.since = 0; await load(); };
  await load();
  if (!live) return;
  window.__chatPoll = setInterval(poll, 10000);
  const send = async text => {
    text = text.trim(); if (!text) return;
    const b = $("#chatSend", box); busy(b, true);
    try { const r = await api(`/trips/${id}/messages`, { body: { text } }); st.msgs.push(r.message); paint(); $("#chatIn", box).value = ""; }
    catch (e) { toast(e.message); } finally { busy(b, false); }
  };
  $("#chatForm", box).onsubmit = e => { e.preventDefault(); send($("#chatIn", box).value); };
  $("#chatQuick", box).querySelectorAll(".chip").forEach(c => c.onclick = () => send(c.textContent));
}

async function viewAlerts() {
  shell("Alerts", `<div class="empty"><span class="spin"></span></div>`, `<button class="btn ghost" id="rd">${icon("check", 15)}Mark all read</button>`);
  const j = await api("/alerts");
  $("#view").innerHTML = j.alerts.length ? `<div class="card" style="padding:0;overflow-x:auto"><table class="t"><tr><th>When</th><th>Berry</th><th>Alert</th><th></th></tr>
    ${j.alerts.map(a => `<tr style="${a.read ? "" : "font-weight:600"}"><td class="small">${fmtTime(a.t)}</td><td>${U(a.name)}</td><td><span class="pill ${a.level === "bad" ? "bad" : a.level === "info" ? "info" : "warn"}" style="text-transform:capitalize;margin-right:6px">${a.kind}</span> <span>${a.kind === "message" ? U(a.text) : esc(a.text)}</span></td><td style="text-align:right">${a.trip ? `<a href="#/trip/${a.trip}" class="small" style="display:inline-flex;align-items:center;gap:4px">Open chat${icon("arrow-right", 13)}</a>` : `<a href="#/berry/${a.device}" class="small" style="display:inline-flex;align-items:center;gap:4px">View berry${icon("arrow-right", 13)}</a>`}</td></tr>`).join("")}</table></div>`
    : `<div class="card empty"><div class="big">${icon("bell")}</div><b>No alerts yet</b>Alerts appear here when a berry is knocked hard, crushed or gets too warm.</div>`;
  $("#rd").onclick = async () => { await api("/alerts/read", { body: {} }); unread = 0; viewAlerts(); };
}

async function viewAccount() {
  shell("Account", `<div class="empty"><span class="spin"></span></div>`);
  const [m, s, tk] = await Promise.all([api("/me"), api("/sessions"), api("/tickets")]);
  const a = m.account; me = { ...a, admin: m.admin }; store.set("me", me);
  $("#view").innerHTML = `<div class="grid g2">
    <form class="card" id="prof"><h3>Profile</h3><div class="field"><label>Email</label><input value="${esc(a.email)}" disabled></div>
      <div class="field"><label>Name</label><input name="name" value="${esc(a.name)}"></div><div class="field"><label>Farm / company</label><input name="org" value="${esc(a.org)}"></div>
      <div class="grid g2" style="gap:10px"><div class="field"><label>Phone</label><input name="phone" value="${esc(a.phone)}"></div><div class="field"><label>Role</label><select name="role">${["farmer", "transporter", "buyer", "researcher"].map(r => `<option value="${r}" ${a.role === r ? "selected" : ""}>${r}</option>`).join("")}</select></div></div>
      <button class="btn">Save</button></form>
    <div class="card"><h3>Kit</h3><p class="muted small">${m.slots ? `Your kit${a.kits.length > 1 ? "s allow" : " allows"} <b>${m.slots}</b> berries; ${m.paired} paired.` : "No kit activated yet."}</p>
      <form id="act" class="row" style="flex-wrap:nowrap"><input name="code" placeholder="BT-XXXX-XXXX-XXXX" style="text-transform:uppercase"><button class="btn">Activate</button></form>
      <h3 style="margin-top:22px;padding-top:18px;border-top:1px solid var(--line-2)">Language</h3>
      <p class="muted small">The app's words, and the driver's replies, are shown in this language.</p>
      <select data-lang-picker class="lang-sel" aria-label="Language"></select>
      <h3 style="margin-top:22px;padding-top:18px;border-top:1px solid var(--line-2)">Notifications</h3>
      <label class="row" style="font-weight:500"><input type="checkbox" id="ae" ${a.settings.alert_email !== false ? "checked" : ""} style="width:auto"> Email me about hard knocks and crushing (at most once an hour per berry)</label>
      <h3 style="margin-top:22px;padding-top:18px;border-top:1px solid var(--line-2)">This app</h3><p class="small muted">BerryTwin ${U(RUNNING)} · ${U(PLATFORM)}${updateInfo ? ` · latest ${U(updateInfo.latest)}` : ""}</p>
      <div class="row"><button class="btn ghost sm" id="chk">Check for updates</button>${PLATFORM === "web" ? `<a class="btn ghost sm" href="/download/" target="_blank">Get the apps</a>` : ""}${bleSupported().ok ? "" : ""}<a class="btn ghost sm" href="#/flash">USB setup tool</a><a class="btn ghost sm" href="#/help">Help & video</a></div></div>
    <div class="card"><h3>Signed-in devices</h3>${s.sessions.map(x => `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line-2)"><span class="grow">${U(x.client || "?")} · ${U((x.ua || "").slice(0, 46))}</span><span class="muted">${fmtTime(x.issued)}</span>${x.current ? `<span class="pill ok">This device</span>` : ""}</div>`).join("")}
      <div class="row" style="margin-top:12px"><button class="btn ghost sm" id="others">Sign out other devices</button><button class="btn danger sm" id="so">Sign out</button></div></div>
    <div class="card"><h3>Support</h3>${tk.tickets.slice(0, 5).map(t => `<div class="small" style="padding:7px 0;border-top:1px solid var(--line-2)"><b>${t.id}</b> · ${U(t.topic)} <span class="pill ${t.status === "open" ? "warn" : "ok"}">${t.status}</span>${t.replies.length ? `<div class="muted">Reply: ${U(t.replies[t.replies.length - 1].text.slice(0, 120))}</div>` : ""}</div>`).join("") || `<p class="small muted">No messages.</p>`}
      <a class="btn ghost sm" href="/support/?email=${encodeURIComponent(a.email)}" target="_blank" style="margin-top:10px">Contact support</a></div></div>`;
  $("#prof").onsubmit = async e => { e.preventDefault(); const fd = Object.fromEntries(new FormData(e.target)); await api("/me", { body: fd }); toast("Saved"); };
  $("#act").onsubmit = async e => { e.preventDefault(); try { const r = await api("/kit/activate", { body: { code: new FormData(e.target).get("code") } }); toast(`Kit activated — ${r.slots} berry slots`); viewAccount(); } catch (er) { toast(er.message); } };
  $("#ae").onchange = async e => { await api("/me", { body: { settings: { alert_email: e.target.checked } } }); toast("Saved"); };
  $("#chk").onclick = async () => { await checkAppUpdate(); if (NATIVE) window.ReactNativeWebView.postMessage(JSON.stringify({ type: "checkUpdates" })); toast(updateInfo?.update ? "Update available: " + updateInfo.latest : "You have the latest version."); banners(); };
  $("#others").onclick = async () => { const r = await api("/sessions/signout-others", { body: {} }); toast(r.signed_out + " other devices signed out"); viewAccount(); };
  $("#so").onclick = async () => { if (DEMO) { location.href = "/download/"; return; } try { await api("/signout", { body: {} }); } catch {} NATIVE && window.ReactNativeWebView.postMessage(JSON.stringify({ type: "session", session: null })); signOutLocal(); };
}

/* First-time USB setup: writes the BerryTwin firmware to a blank berry board from the browser
   (Web Serial + esptool-js). Each file is checked against its SHA-256 before writing. */
async function viewFlash() {
  if (DEMO) { shell("USB setup tool", `<div class="card empty"><div class="big">${icon("plug")}</div><b>The USB setup tool is in the Windows and Mac app</b><p class="small">It writes firmware to a real berry board.</p><a class="btn" href="/download/">${icon("download", 15)}Download the app</a></div>`); return; }
  shell("USB setup tool", `<div class="card" style="max-width:720px">
    <p class="muted">For a <b>new</b> berry board that has never had BerryTwin firmware. Plug the berry board into this computer with a USB-C data cable. Berries that already run BerryTwin update over Bluetooth instead.</p>
    ${"serial" in navigator ? "" : `<div class="notice warn">This needs Chrome or Edge on a computer, or the BerryTwin Windows app.</div>`}
    <div class="bar" style="margin:14px 0"><i id="fb" style="width:0"></i></div><pre id="flog" class="tiny mono" style="height:180px;overflow:auto;background:var(--bg);padding:10px;border-radius:6px"></pre>
    <button class="btn" id="flash" ${"serial" in navigator ? "" : "disabled"}>Connect and install</button>
    <p class="tiny muted" style="margin-top:10px">If it can't connect: hold BOOT, tap RESET (or re-plug), release BOOT, then try again.</p></div>`);
  const log = s => { const l = $("#flog"); l.textContent += s + "\n"; l.scrollTop = 1e9; };
  $("#flash").onclick = async e => {
    busy(e.target, true, "Installing…");
    try {
      const man = await (await fetch(API + "/firmware/stable.json", { cache: "no-store" })).json();
      const parts = [];
      for (const p of man.usb_flash.parts) {
        const buf = await (await fetch(API + p.file)).arrayBuffer();
        if ((await sha256hex(buf)) !== p.sha256) throw new Error(p.file + " failed its SHA-256 check");
        let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
        parts.push({ data: s, address: p.offset }); log(`${p.file} (${u.length} bytes) checked`);
      }
      const { ESPLoader, Transport } = await import("/vendor/esptool.js");
      const port = await navigator.serial.requestPort();
      const transport = new Transport(port, true);
      const loader = new ESPLoader({ transport, baudrate: 460800, terminal: { clean() {}, writeLine: log, write: s => log(s) } });
      const chip = await loader.main(); log("Connected: " + chip);
      await loader.writeFlash({ fileArray: parts, flashSize: "keep", flashMode: "keep", flashFreq: "keep", eraseAll: false, compress: true,
        reportProgress: (i, w, t) => { $("#fb").style.width = ((i + w / t) / parts.length * 100).toFixed(1) + "%"; } });
      try { await loader.after("hard_reset"); } catch { try { await transport.setRTS(true); await sleep(100); await transport.setRTS(false); } catch {} }
      await transport.disconnect();
      log("Done. The berry restarts with BerryTwin " + man.usb_flash.version + ". Now pair it from Berries.");
    } catch (er) { log("Error: " + er.message); }
    busy(e.target, false);
  };
}

/* ---------------- walkthrough + help ---------------- */
const VIDEO = "/media/berry-setup.mp4";
const WALK = [
  ["cpu", "Welcome to BerryTwin", "A strawberry-shaped logger rides in the punnet and feels every knock, squeeze and temperature change on the way to market."],
  ["key", "Activate & pair", "Account → enter the kit code from the box. Then switch a berry on, hold its BOOT button for 2 seconds (3 blinks) and tap Berries → Pair a berry."],
  ["truck", "Start a trip, send the driver code", "Trips → New trip. You get a 6-letter code: send it to the driver on WhatsApp. The driver opens BerryTwin Driver, types the code and keeps the phone hotspot on."],
  ["message", "Message the driver", "Open a live trip and write to the driver, or tap a quick message. Their app reads it aloud in their own language. Their replies show here, translated into yours. The driver's phone number is on the trip page, with Call and WhatsApp buttons."],
  ["map", "Watch it live", "The berries sync through the driver's hotspot every 8 minutes and the map follows the driver's phone. If the hotspot drops, you'll see when and where in purple."],
  ["award", "Read the report", "After the trip: a bruise map, an A–D grade for every berry, and a report to email or share. Firmware updates install over Bluetooth when the app says so."]
];
function walkthrough(force = false) {
  if (!force && store.get("walked")) return;
  if (NATIVE && NATIVE.app === "owner" && !force) return;          // the phone app shows its own native walkthrough
  let i = 0;
  const close = modal(`<div id="wk"></div>`, (m, closeFn0) => {
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); store.set("walked", true); closeFn(); } };
    const closeFn = () => { document.removeEventListener("keydown", onKey, true); closeFn0(); };
    document.addEventListener("keydown", onKey, true);
    // closing by clicking outside also counts as seen
    m.parentNode.addEventListener("click", e => { if (e.target === m.parentNode) { store.set("walked", true); document.removeEventListener("keydown", onKey, true); } });
    const draw = () => {
      const [ic, h, p] = WALK[i];
      $("#wk", m).innerHTML = `<div class="center"><div class="ic-circle lg acc" style="margin-top:6px">${icon(ic, 24)}</div><div class="tiny muted" style="text-transform:uppercase;letter-spacing:.06em">Step ${i + 1} of ${WALK.length}</div><h2 style="margin-top:6px">${h}</h2><p class="muted" style="max-width:420px;margin:0 auto 1em">${p}</p>
        <div class="row" style="justify-content:center;gap:5px;margin:16px 0 20px">${WALK.map((_, k) => `<span style="width:${k === i ? 20 : 6}px;height:6px;border-radius:3px;background:${k <= i ? "var(--acc)" : "var(--line)"};transition:width .2s"></span>`).join("")}</div>
        <div class="row" style="justify-content:space-between"><button class="btn ghost sm" id="wskip">${i === WALK.length - 1 ? "Close" : "Skip"}</button>
        <div class="row">${i === WALK.length - 1 ? `<button class="btn ghost" id="wvid">${icon("play", 14)}Setup video</button>` : ""}${i > 0 ? `<button class="btn ghost" id="wprev">Back</button>` : ""}<button class="btn" id="wnext">${i === WALK.length - 1 ? "Get started" : "Next"}</button></div></div></div>`;
      $("#wskip", m).onclick = () => { store.set("walked", true); closeFn(); };
      $("#wnext", m).onclick = () => { if (i === WALK.length - 1) { store.set("walked", true); closeFn(); } else { i++; draw(); } };
      const pv = $("#wprev", m); if (pv) pv.onclick = () => { i--; draw(); };
      const vd = $("#wvid", m); if (vd) vd.onclick = () => { store.set("walked", true); closeFn(); location.hash = "#/help"; };
    };
    draw();
  });
}
function viewHelp() {
  shell("Help", `<div class="grid g2" style="align-items:start">
    <div class="card"><h3 class="row" style="gap:8px">${icon("video", 16)}Set up your berry</h3><p class="muted small">How to charge, switch on, pair and connect an assembled BerryTwin, and how the driver joins a trip.</p>
      <video controls preload="metadata" poster="/media/berry-setup.jpg" style="width:100%;border-radius:6px;background:#0f172a;border:1px solid var(--line);margin-bottom:8px" src="${API}${VIDEO}"></video>
      <p class="tiny muted">Video not playing? <a href="${API}${VIDEO}" target="_blank">Open it directly</a>.</p>
      <div class="row"><button class="btn ghost" id="walk">Show the walkthrough again</button><a class="btn ghost" href="/support/" target="_blank">Contact support</a></div></div>
    <div class="card"><h3 class="row" style="gap:8px">${icon("list", 16)}Quick guide</h3><ol class="small" style="padding-left:18px;line-height:1.7">
      <li><b>Charge</b>: switch the berry <b>off</b>, plug in USB-C and charge until full.</li><li><b>Switch on</b> — the light blinks twice (5 blinks = sensor problem, contact support).</li>
      <li><b>Activate</b> the kit: Account → kit code from the box.</li><li><b>Pair</b>: hold BOOT 2 s (3 blinks) → Berries → Pair a berry → enter the <b>driver's hotspot</b> name and password (2.4 GHz / "maximise compatibility").</li>
      <li><b>Pack</b> the berry in a punnet among real fruit — top crate, bottom crate or door side.</li><li><b>Trip</b>: New trip → send the 6-letter driver code on WhatsApp.</li>
      <li><b>Driver</b>: installs <b>BerryTwin Driver</b>, enters the code, keeps the hotspot on. Nothing else to do.</li>
      <li><b>Live</b>: data every 8 minutes; the map follows the driver's phone; hotspot drops show in purple.</li>
      <li><b>After</b>: open the trip — bruise map, grades, email or share.</li><li><b>Updates</b>: when a berry says "Update available", keep the phone next to it and tap Update.</li></ol>
      <h3 style="margin-top:16px">Apps</h3><p class="small muted">Owner: BerryTwin (Android, Windows, Mac, iPhone web app). Driver: BerryTwin Driver (Android, iPhone web app). <a href="/download/" target="_blank">Downloads</a></p></div></div>`);
  $("#walk").onclick = () => { if (NATIVE && NATIVE.app === "owner") window.ReactNativeWebView.postMessage(JSON.stringify({ type: "walkthrough" })); else walkthrough(true); };
}

/* ---------------- router ---------------- */
let rendering = false;
async function render() {
  const h = location.hash || "#/";
  const shared = h.match(/^#\/shared\/([0-9a-f]{20})/);
  if (shared) { try { await viewTrip(shared[1], true); } catch (e) { root.innerHTML = `<div class="auth-wrap"><button data-lang-picker></button><button class="theme-btn" data-theme-toggle type="button"></button><div class="card">${esc(e.message)}</div></div>`; } return; }
  if (IPHONE_WRONG_DEVICE) return viewIphoneOnly();
  if (IPHONE_MODE && !STANDALONE && !store.get("iphoneSkipInstall")) return viewIphoneInstall(render);
  if (GATED) return viewGate();
  if (!session) return viewSignIn();
  if (rendering) return; rendering = true;
  try {
    let m;
    if (h === "#/" || h === "#") await viewHome();
    else if (h === "#/welcome") viewWelcome();
    else if (h === "#/berries") await viewBerries();
    else if ((m = h.match(/^#\/berry\/([0-9a-f]{12})/))) await viewBerry(m[1]);
    else if (h === "#/trips/new") await viewNewTrip();
    else if (h === "#/trips") await viewTrips();
    else if ((m = h.match(/^#\/trip\/([0-9a-z]+)/))) await viewTrip(m[1]);
    else if (h === "#/alerts") await viewAlerts();
    else if (h === "#/account") await viewAccount();
    else if (h === "#/flash") await viewFlash();
    else if (h === "#/help") viewHelp();
    else { location.hash = "#/"; }
  } catch (e) {
    const v = $("#view"); if (v) v.innerHTML = `<div class="notice">${icon("alert-triangle", 15)}${esc(e.message)} <a href="#" onclick="location.reload();return false">Try again</a></div>`;
    else if (!session) viewSignIn();
  }
  rendering = false;
}
window.addEventListener("hashchange", render);
// Charts are drawn with the theme colours, so redraw the page when the theme changes.
window.addEventListener("bt-theme", () => { if (document.querySelector("#view canvas")) render(); });
window.addEventListener("online", () => tracker.flush());

(async () => {
  if (!DEMO && !GATED && await checkAppUpdate()) return;
  if (!DEMO && tracker.active() && !NATIVE) tracker.start(tracker.active()).catch(() => {});
  if ("serviceWorker" in navigator && PLATFORM === "web" && DEMO) navigator.serviceWorker.register("/app/sw.js").catch(() => {});
  render();
  if (session) setTimeout(() => walkthrough(), 800);
  setInterval(() => checkAppUpdate().then(banners), 30 * 60 * 1000);
})();
