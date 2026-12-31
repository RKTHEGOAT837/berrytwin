// Collects every English UI string of the web apps into site/assets/i18n/en.json.
// Needs the local test server running:   node test/server.mjs   (http://localhost:8888)
// Then:                                   node tools/i18n-harvest.mjs
// It creates its own test account, berries, trips, messages, alerts, a ticket and an invite
// through the API, walks every view and dialog of /app/ (simulation), /application/ (signed in),
// /iphone/, /admin/ and desktop/ui/shell.html with assets/i18n.js in "collect" mode, adds strings
// from a static scan of toast()/confirm()/error messages, drops user data, turns numbers into
// {n0}, {n1}… placeholders and merges the hand-written pattern keys in tools/i18n-patterns.json.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "/home/claude/.npm-global/lib/node_modules/playwright/index.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const HOST = process.env.BT_HOST || "http://localhost:8888";
const B = HOST + "/api";
const OUT = path.join(ROOT, "site/assets/i18n/en.json");
const MARK = "Zq";                      // every piece of test data carries this, so it can be dropped
const mail = () => JSON.parse(fs.readFileSync("/tmp/bt-mail.json"));
const lastCode = to => { const m = mail().filter(x => !to || JSON.stringify(x.to || "").includes(to)).at(-1); return m && (m.subject.match(/\d{6}/) || [])[0]; };
async function call(p, body, tok, extra = {}) {
  const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-bt-client": "desktop/harvest", ...(tok ? { authorization: "Bearer " + tok } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return r.json().catch(() => ({}));
}
const log = (...a) => console.log(...a);
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");

/* ---------------- test data ---------------- */
async function setup() {
  // (if codes are rate-limited, the last one emailed to the owner is usually still valid)
  await call("/admin/auth/request", { email: "owner@test.in" });
  const adm = process.env.BT_ADMIN_SESSION || (await call("/admin/auth/verify", { email: "owner@test.in", code: lastCode("owner@test.in") })).session;
  if (!adm) throw new Error("admin sign-in failed — is test/server.mjs running on :8888?");
  const kc = await call("/admin/kits", { count: 1, slots: 3, label: MARK + " harvest" }, adm);
  const email = `zq-harvest-${Date.now()}@test.in`;
  await call("/auth/request", { email });
  const v = await call("/auth/verify", { email, code: lastCode(email), profile: { name: MARK + "owner Harvest", org: MARK + "farm", role: "farmer" } });
  const s = v.session;
  await call("/kit/activate", { code: kc.codes[0] }, s);
  const ids = [hex(6), hex(6)], toks = ["c".repeat(40), "d".repeat(40)];
  for (let i = 0; i < 2; i++) await call("/devices/pair", { device_id: ids[i], token: toks[i], name: MARK + "berry " + i, fw: "2.0.0" }, s);
  const now = Math.floor(Date.now() / 1000);
  const rows = []; for (let i = 0; i <= 60; i++) rows.push([now - 3600 + i * 60, i === 20 ? 6.8 : i === 40 ? 3.1 : 0.3, 6 + (i > 50 ? 6 : 0), i === 30 ? 75 : 10, 90, i === 10 ? 4 : i === 25 ? 8 : 0]);
  await call("/ingest", { fw: "2.0.0", hw: "bt-c3", bat: 90, rows }, toks[0], { "x-device-id": ids[0] });
  // an ended trip with a report
  const t1 = (await call("/trips", { name: MARK + "trip done", from: MARK + "from", to: MARK + "to", crop: MARK + "crop", devices: ids, labels: { [ids[0]]: MARK + "top" }, start: (now - 3600) * 1000 }, s)).trip;
  const pts = []; for (let i = 0; i <= 60; i++) pts.push([now - 3600 + i * 60, 23 + i * 0.002, 72.5 + i * 0.003, 40, 8]);
  await call(`/trips/${t1.id}/gps`, { points: pts }, s);
  await call(`/trips/${t1.id}/end`, {}, s);
  const share = (await call(`/trips/${t1.id}/share`, {}, s)).share;
  // a live trip with a driver, GPS and messages
  const t2 = (await call("/trips", { name: MARK + "trip live", from: MARK + "a", to: MARK + "b", devices: [ids[0]], vehicle: MARK + "van", driver: MARK + "driver", notes: MARK + "notes", start: (now - 3000) * 1000 }, s)).trip;
  const dc = await call(`/trips/${t2.id}/driver`, {}, s);
  const dj = await call("/driver/join", { code: dc.code, name: MARK + "driver", phone: "98765 43210", lang: "hi" });
  const g2 = []; for (let i = 0; i <= 50; i++) g2.push([now - 3000 + i * 60, 22.5 + i * 0.003, 72.9 + i * 0.002, 50, 5]);
  await call("/driver/gps", { points: g2 }, dj.driver_token);
  await call("/driver/ble", { device_id: ids[0], connected: true, rssi: -60, bat: 77 }, dj.driver_token);
  await call(`/trips/${t2.id}/messages`, { text: MARK + " hello driver" }, s);
  await call("/driver/messages", { text: MARK + " ok", lang: "en", quick: "ok" }, dj.driver_token);
  await call("/support", { name: MARK + "name", email, topic: MARK + "topic", message: MARK + " message" });
  await call("/admin/invites", { email: `zq-invite-${Date.now()}@test.in`, name: MARK + "invitee", kind: "app" }, adm);
  return { adm, s, ids, t1: t1.id, t2: t2.id, share };
}

/* ---------------- browser ---------------- */
const seen = new Set();
async function harvest(page) {
  try { const a = await page.evaluate(() => (window.btI18n ? window.btI18n.seen() : [])); a.forEach(x => seen.add(x)); } catch {}
}
const COLLECT = () => { window.__btI18nCollect = true; try { localStorage.setItem("bt-lang", "en"); } catch {} };
async function settle(page, ms = 900) { await page.waitForTimeout(ms); try { await page.waitForFunction(() => !document.querySelector("#view .spin, #root > .auth-wrap > .spin"), null, { timeout: 4000 }); } catch {} await page.waitForTimeout(250); }
async function clickAll(page, sel, ms = 400) { for (const h of await page.$$(sel)) { try { await h.click({ timeout: 1500 }); await page.waitForTimeout(ms); await harvest(page); } catch {} } }
async function closeModals(page) { await page.evaluate(() => document.querySelectorAll(".modal-bg").forEach(m => m.remove())); }
async function walkSteps(page, nextSel, max = 12) {
  for (let i = 0; i < max; i++) { await harvest(page); const n = await page.$(nextSel); if (!n) break; try { await n.click({ timeout: 1500 }); } catch { break; } await page.waitForTimeout(250); }
  await harvest(page);
}

async function ownerApp(br, d) {
  // 1. website simulation
  const c1 = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await c1.addInitScript(COLLECT);
  const p = await c1.newPage(); p.on("dialog", x => x.dismiss());
  await p.goto(HOST + "/app/#/"); await settle(p, 1500);
  await walkSteps(p, "#wnext"); await closeModals(p);
  for (const r of ["#/", "#/welcome", "#/berries", "#/berry/a1b2c3d4e5f6", "#/trips", "#/trips/new", "#/trip/simlive", "#/trip/simpast1", "#/trip/simpast2", "#/alerts", "#/account", "#/flash", "#/help"]) {
    await p.goto(HOST + "/app/" + r); await settle(p, 1200); await harvest(p);
    if (r.startsWith("#/berry/")) { for (const t of ["settings", "bt", "about", "charts"]) { await p.click(`#tabs [data-tab=${t}]`).catch(() => {}); await p.waitForTimeout(500); await harvest(p); } }
    if (r === "#/berries") { await p.click("#pair").catch(() => {}); await p.waitForTimeout(400); await harvest(p); await closeModals(p); }
    if (r === "#/help") { await p.click("#walk").catch(() => {}); await p.waitForTimeout(300); await walkSteps(p, "#wnext"); await closeModals(p); }
  }
  await c1.close();
  // 2. the real app inside the desktop/phone apps (stub window.btDesktop), signed in
  const c2 = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await c2.addInitScript(COLLECT);
  await c2.addInitScript(([tok]) => { if (tok) localStorage.setItem("bt.session", JSON.stringify(tok)); localStorage.setItem("bt.walked", "true"); window.btDesktop = { platform: "desktop", version: "2.1.1", apiBase: "", installUpdate() {}, setTheme() {} }; }, [d.s]);
  const q = await c2.newPage(); q.on("dialog", x => x.dismiss());
  const R = ["#/", "#/welcome", "#/berries", "#/berry/" + d.ids[0], "#/trips", "#/trips/new", "#/trip/" + d.t2, "#/trip/" + d.t1, "#/alerts", "#/account", "#/flash", "#/help"];
  for (const r of R) {
    await q.goto(HOST + "/application/" + r); await settle(q, 1800); await harvest(q);
    if (r.startsWith("#/berry/")) { for (const t of ["settings", "bt", "about", "charts"]) { await q.click(`#tabs [data-tab=${t}]`).catch(() => {}); await q.waitForTimeout(600); await harvest(q); } }
    if (r === "#/berries") { await q.click("#pair").catch(() => {}); await q.waitForTimeout(400); await harvest(q); await q.click("#pt [data-m=wifi]").catch(() => {}); await q.waitForTimeout(200); await harvest(q); await closeModals(q); }
    if (r === "#/trip/" + d.t2) {
      for (const sel of ["#dcode", "#mail", "#share"]) { await closeModals(q); await q.click(sel).catch(() => {}); await q.waitForTimeout(900); await harvest(q); }
      await closeModals(q);
      await q.click("[data-orig]").catch(() => {}); await q.waitForTimeout(300); await harvest(q);
    }
    if (r === "#/help") { await q.click("#walk").catch(() => {}); await q.waitForTimeout(300); await walkSteps(q, "#wnext"); await closeModals(q); }
  }
  await c2.close();
  // 3. sign-in screens, the gate, the shared report and the iPhone pages
  const c3 = await br.newContext({ viewport: { width: 1100, height: 900 } });
  await c3.addInitScript(COLLECT);
  await c3.addInitScript(() => { window.btDesktop = { platform: "desktop", version: "2.1.1", apiBase: "", setTheme() {} }; });
  const r3 = await c3.newPage();
  await r3.goto(HOST + "/application/"); await settle(r3); await harvest(r3);
  await r3.fill("#em", `zq-new-${Date.now()}@test.in`); await r3.click("#f1 button"); await r3.waitForTimeout(1200); await harvest(r3);
  await r3.goto(HOST + "/app/#/shared/" + d.share); await settle(r3, 1800); await harvest(r3);
  // a brand-new account with nothing in it: the empty states
  await c3.close();
  const email2 = `zq-empty-${Date.now()}@test.in`;
  await call("/auth/request", { email: email2 });
  const s2 = (await call("/auth/verify", { email: email2, code: lastCode(email2), profile: { name: MARK + "empty" } })).session;
  if (s2) {
    const tEmpty = (await call("/trips", { name: MARK + "trip empty" }, s2)).trip;
    const c6 = await br.newContext({ viewport: { width: 1280, height: 900 } });
    await c6.addInitScript(COLLECT);
    await c6.addInitScript(([tok]) => { localStorage.setItem("bt.session", JSON.stringify(tok)); localStorage.setItem("bt.walked", "true"); window.btDesktop = { platform: "desktop", version: "2.1.1", apiBase: "", setTheme() {} }; }, [s2]);
    const r6 = await c6.newPage(); r6.on("dialog", x => x.dismiss());
    for (const r of ["#/", "#/berries", "#/trips", "#/alerts", "#/account", "#/trips/new", "#/trip/" + (tEmpty && tEmpty.id)]) { await r6.goto(HOST + "/application/" + r); await settle(r6, 1600); await harvest(r6); }
    if (tEmpty) { await call(`/trips/${tEmpty.id}/end`, {}, s2); await r6.goto(HOST + "/application/#/trips"); await r6.goto(HOST + "/application/#/trip/" + tEmpty.id); await settle(r6, 1600); await harvest(r6); }
    await c6.close();
  }
  const c4 = await br.newContext(); await c4.addInitScript(COLLECT);
  const r4 = await c4.newPage();
  await r4.goto(HOST + "/application/"); await settle(r4); await harvest(r4);     // the "runs in the app" gate
  await r4.goto(HOST + "/iphone/"); await settle(r4); await harvest(r4);          // not an iPhone
  await c4.close();
  const c5 = await br.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", viewport: { width: 390, height: 844 } });
  await c5.addInitScript(COLLECT); const r5 = await c5.newPage();
  await r5.goto(HOST + "/iphone/"); await settle(r5); await harvest(r5);
  await c5.close();
}

async function adminPortal(br, d) {
  const c = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addInitScript(COLLECT);
  const p = await c.newPage(); p.on("dialog", x => x.dismiss());
  await p.goto(HOST + "/admin/"); await settle(p); await harvest(p);
  await p.click("#f1 button").catch(() => {}); await p.waitForTimeout(300); await harvest(p);
  await p.evaluate(tok => { sessionStorage.setItem("bt.admin", tok); localStorage.removeItem("bt.admin.walked"); }, d.adm);
  await p.goto(HOST + "/admin/#/"); await p.reload(); await settle(p, 1500);
  await walkSteps(p, "#awNext"); await closeModals(p);
  for (const r of ["#/", "#/users", "#/berries", "#/kits", "#/firmware", "#/releases", "#/email", "#/invite", "#/tickets", "#/audit", "#/admins"]) {
    await p.goto(HOST + "/admin/" + r); await settle(p, 1200); await harvest(p);
    if (r === "#/kits") { await p.click("#mk").catch(() => {}); await p.waitForTimeout(300); await harvest(p); await closeModals(p); }
    if (r === "#/email") { await p.click("#mt").catch(() => {}); await p.waitForTimeout(1200); await harvest(p); await p.evaluate(() => document.querySelectorAll("details").forEach(x => x.open = true)); await harvest(p); }
  }
  await c.close();
}

async function desktopShell(br) {
  const c = await br.newContext({ viewport: { width: 1360, height: 900 } });
  await c.addInitScript(COLLECT);
  await c.addInitScript(() => { window.btDesktop = { platform: "desktop", version: "2.1.1", apiBase: "https://berrytwin.netlify.app", setTheme() {}, checkUpdate() {} }; });
  const p = await c.newPage(); p.on("dialog", x => x.dismiss());
  const url = "file://" + path.join(ROOT, "desktop/ui/shell.html");
  await p.goto(url); await p.waitForTimeout(1200);
  await walkSteps(p, "#wNext"); await closeModals(p);
  for (const s of ["dashboard", "help"]) { await p.click(`.sections [data-sec=${s}]`).catch(() => {}); await p.waitForTimeout(500); await harvest(p); }
  await p.evaluate(() => { const o = document.getElementById("dashOffline"); if (o) o.classList.remove("hide"); }); await harvest(p);
  await p.click(".sections [data-sec=tools]").catch(() => {}); await p.waitForTimeout(800);
  await walkSteps(p, "#dwNext"); await closeModals(p);
  for (const r of ["devices", "console", "sensors", "config", "hotspot", "log", "firmware", "serial", "simulator", "api", "account"]) {
    await p.evaluate(h => { location.hash = "#/" + h; }, r); await p.waitForTimeout(700); await harvest(p);
    // open the visible tabs/segments inside each tool once
    await clickAll(p, "#view .tabs button, #view .seg button, #view [data-src]", 250);
    await closeModals(p);
  }
  await c.close();
}

/* ---------------- static scan ---------------- */
function staticScan() {
  const files = ["site/app/app.js", "site/app/demo.js", "site/app/ble.js", "site/admin/admin.js", "desktop/ui/devtools.js", "desktop/ui/ble.js"];
  const out = new Set();
  const CALL = /\b(?:toast|confirm|T|err|say|log|Error|confirmBox|busy|withBusy|bindPopup|simMsg|fail)\s*\(/g;
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    let m;
    CALL.lastIndex = 0;
    while ((m = CALL.exec(src))) {
      // read the call's argument list up to the matching ")"
      let i = CALL.lastIndex, depth = 1, q = null, start = i;
      for (; i < src.length && depth; i++) {
        const ch = src[i];
        if (q) { if (ch === "\\") { i++; continue; } if (ch === q) q = null; continue; }
        if (ch === '"' || ch === "'" || ch === "`") q = ch; else if (ch === "(") depth++; else if (ch === ")") depth--;
      }
      const args = src.slice(start, i - 1);
      for (const lit of literals(args)) out.add(lit);
    }
    // messages assigned to the page: .textContent = "…", st.textContent = "…" + x
    const ASG = /\.textContent\s*=\s*([^;]+);/g;
    while ((m = ASG.exec(src))) for (const lit of literals(m[1])) out.add(lit);
  }
  return out;
}
// String literals of an expression; "a" + x + "b" becomes "a{x0}b", `a ${x} b` becomes "a {x0} b".
// Only pieces joined by "+" are glued together; anything else (?:, commas, calls) separates them.
function literals(expr) {
  const tokens = []; let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1, s = ""; for (; j < expr.length && expr[j] !== ch; j++) { if (expr[j] === "\\") { j++; s += expr[j] === "n" ? " " : expr[j]; continue; } s += expr[j]; }
      tokens.push({ lit: s }); i = j + 1; continue;
    }
    if (ch === "`") {
      let j = i + 1, s = "";
      for (; j < expr.length; j++) {
        if (expr[j] === "\\") { s += expr[++j]; continue; }
        if (expr[j] === "$" && expr[j + 1] === "{") { let k = j + 2, dd = 1; for (; k < expr.length && dd; k++) { if (expr[k] === "{") dd++; else if (expr[k] === "}") dd--; } s += "\u0001"; j = k - 1; continue; }
        if (expr[j] === "`") break; s += expr[j];
      }
      tokens.push({ lit: s }); i = j + 1; continue;
    }
    if (ch === "+") { tokens.push({ plus: 1 }); i++; continue; }
    if (/[\w$.]/.test(ch)) { let j = i; while (j < expr.length && /[\w$.]/.test(expr[j])) j++; tokens.push({ expr: 1 }); i = j; continue; }
    if (!/\s/.test(ch)) tokens.push({ sep: 1 });
    i++;
  }
  const res = []; let chain = [], wantPlus = false;
  const flush = () => { if (chain.some(x => x.lit != null && /[A-Za-z]{2}/.test(x.lit))) res.push(chain.map(x => x.lit != null ? x.lit : "\u0001").join("")); chain = []; wantPlus = false; };
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.sep) { flush(); continue; }
    if (t.plus) { if (!chain.length) continue; wantPlus = false; continue; }
    if (chain.length && wantPlus) flush();           // two pieces without "+" between them
    // a bare identifier only joins a chain that has a literal next to it
    chain.push(t); wantPlus = true;
  }
  flush();
  return res.map(s => { let n = 0; return s.replace(/\u0001+/g, () => "{x" + n++ + "}").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); })
    .filter(s => /[A-Za-z]{2}/.test(s) && /\s/.test(s) && !/[#=\/]|^\{x\d+\}$|\{x\d+\}\s*\{x/.test(s) && (s.match(/\{x/g) || []).length <= 3 || /^[A-Z][a-z]+(?:…)?$/.test(s));
}

/* ---------------- clean up ---------------- */
const MONTHS = /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|am|pm|AM|PM)$/;
function generalise(k) {
  // numbers -> {n0}, {n1}… (never inside the <1>…</1> markers or existing {…} placeholders)
  let n = 0;
  return k.split(/(<\/?\d+\/?>|\{[nx]\d*\})/).map(part => /^(<\/?\d+\/?>|\{[nx]\d*\})$/.test(part) ? part : part.replace(/\d+(?:[.,:]\d+)*/g, () => "{n" + n++ + "}")).join("");
}
function keep(k) {
  if (!/\p{L}/u.test(k)) return false;
  if (k.includes(MARK) || /zq-/i.test(k)) return false;                         // our test data
  if (/@[\w-]+\.\w/.test(k) || /https?:\/\//.test(k) || /^www\./.test(k)) return false;
  if (/^[0-9a-f]{8,}$/i.test(k.replace(/[^0-9a-f]/gi, "")) && !/\s/.test(k)) return false;
  if (/^[\w.-]+\.(bin|js|json|csv|exe|dmg|apk|png|mp4)$/i.test(k)) return false;
  if (/^[{[]/.test(k) && /[}\]]$/.test(k) && /":/.test(k)) return false;       // JSON
  if (/^[a-z_]+=/.test(k) || /^[a-z]+_[a-z_]+$/.test(k)) return false;          // config dumps, snake_case
  const words = k.replace(/\{[nx]\d*\}|<\/?\d+\/?>/g, " ").split(/[^\p{L}]+/u).filter(Boolean);
  if (!words.length || words.every(w => MONTHS.test(w))) return false;            // dates and times
  if (/^(BerryTwin|Wi-Fi|Bluetooth|GPS|OTA|CSV|APK|USB|BLE|API|JSON|SHA-256|ESP32|Electron|Windows|macOS|Android|iPhone|Mac|Linux|WhatsApp|Brevo|Netlify|desktop|web|linux|darwin|ios|android|mac|win32|x64|arm64|ok|OK|ON|OFF)$/.test(k)) return false;
  if (/^BerryTwin-[\w{}-]+$/.test(k) || /^(BT|v)[\-{]/.test(k)) return false;
  if (/^[A-Z0-9-]{6,}$/.test(k) || /^TMYBV/.test(k)) return false;      // codes, board ids                                   // codes
  if (k.length > 600 || k.replace(/\s/g, "").length < 2) return false;
  return true;
}

/* ---------------- run ---------------- */
const d = await setup();
log("test data ready");
const br0 = await chromium.launch();
// no map tiles needed; keep the run offline-friendly
const br = { newContext: async o => { const c = await br0.newContext(o); await c.route(/tile\.openstreetmap\.org|berrytwin\.netlify\.app/, r => r.abort()); return c; }, close: () => br0.close() };
await ownerApp(br, d); log("owner app:", seen.size);
await adminPortal(br, d); log("+ admin:", seen.size);
await desktopShell(br); log("+ desktop:", seen.size);
await br.close();
const fromStatic = staticScan(); log("static scan:", fromStatic.size);
const patterns = fs.existsSync(path.join(ROOT, "tools/i18n-patterns.json")) ? JSON.parse(fs.readFileSync(path.join(ROOT, "tools/i18n-patterns.json"), "utf8")) : [];
const all = new Set();
for (const k of [...seen, ...fromStatic]) { const g = generalise(k.replace(/\s+/g, " ").trim()); if (keep(g)) all.add(g); }
// hand-written pattern keys replace the harvested strings they match
const pre = patterns.map(p => new RegExp("^" + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{x\d*\\\}/g, "(.+?)").replace(/\\\{n\d*\\\}/g, "(\\{n\\d+\\}|-?\\d[\\d.,:]*)") + "$"));
for (const k of [...all]) if (!patterns.includes(k) && pre.some(r => r.test(k))) all.delete(k);
patterns.forEach(p => all.add(p));
// strings that are code, data or units, not words (see tools/i18n-skip.json)
const skip = fs.existsSync(path.join(ROOT, "tools/i18n-skip.json")) ? JSON.parse(fs.readFileSync(path.join(ROOT, "tools/i18n-skip.json"), "utf8")) : [];
skip.forEach(k => all.delete(k));
// static strings ending in a bare {x0} whose literal part is already a key are redundant
const keys = [...all].sort((a, b) => a.localeCompare(b, "en"));
const obj = Object.fromEntries(keys.map(k => [k, k]));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(obj, null, 1) + "\n");
log(`wrote ${keys.length} strings to ${path.relative(ROOT, OUT)}`);
log("test data (prefix Zq, emails zq-*@test.in) stays in the local test server only (/tmp/bt-blobs).");
