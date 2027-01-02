/* BerryTwin API — one Netlify Function serving everything under /api/*.

   Who talks to it:
   - the web app (/app), the Windows app and the phone apps: a person signed
     in with an emailed 6-digit code, sent as `Authorization: Bearer <session>`;
   - the berry loggers themselves, over the driver's phone hotspot:
     `X-Device-Id` + `Authorization: Bearer <device token>`;
   - the admin portal (/admin): an admin session, issued only to addresses
     on the admin list (seeded with BERRYTWIN_SUPPORT_EMAIL).

   Storage is Netlify Blobs, store "berrytwin", strong consistency, so a code
   written by one request is visible to the next.

   Environment (set in Netlify, never in code):
     BREVO_API_KEY            Brevo transactional email key
     BREVO_SENDER_EMAIL       verified sender address in Brevo
     BERRYTWIN_SUPPORT_EMAIL  owner/support inbox; also the first admin
   None of these values is ever returned to a caller. */

import { getStore } from "@netlify/blobs";

const VERSION = "2.3.0";
const CODE_TTL = 10 * 60 * 1000;          // sign-in codes last 10 minutes
const SESSION_TTL = 60 * 24 * 3600 * 1000; // app sessions last 60 days
const ADMIN_TTL = 12 * 3600 * 1000;        // admin sessions last 12 hours
const PAIR_SLOTS_DEFAULT = 2;              // berries per kit (A/B trial)
const MAX_ROWS = 2000;                     // rows accepted per upload

const DEFAULT_CONFIG = {
  log_interval_s: 60,      // how often the berry writes a row
  upload_interval_s: 480,  // how often it syncs over the hotspot (8 minutes)
  shock_warn_g: 3,         // starting guesses, to be calibrated on real routes
  shock_bad_g: 6,
  temp_lo_c: 0,
  temp_hi_c: 10,
  squeeze_warn: 40,        // % of the lid sensor's calibrated range
  squeeze_bad: 70,
  led: true
};

/* ---------------- tiny helpers ---------------- */

const env = k => (globalThis.Netlify ? Netlify.env.get(k) : process.env[k]) || "";
const db = () => getStore({ name: "berrytwin", consistency: "strong" });
const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), {
    status, headers: { "content-type": "application/json; charset=utf-8",
                       "cache-control": "no-store", ...extra } });
const now = () => Date.now();
const isEmail = e => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
const clean = (s, n = 200) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function rand(bytes = 24) {
  const a = new Uint8Array(bytes); crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(s) {
  const d = typeof s === "string" ? new TextEncoder().encode(s) : s;
  const h = await crypto.subtle.digest("SHA-256", d);
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, "0")).join("");
}
function cmpVer(a, b) {
  const pa = String(a || "0").split(".").map(n => parseInt(n) || 0);
  const pb = String(b || "0").split(".").map(n => parseInt(n) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
}
const get = (k) => db().get(k, { type: "json" });
const set = (k, v) => db().setJSON(k, v);
const del = (k) => db().delete(k);
async function list(prefix) {
  const { blobs } = await db().list({ prefix });
  return blobs.map(b => b.key);
}
async function pepper() {
  let p = await get("sys/pepper");
  if (!p) { p = { v: rand(32) }; await set("sys/pepper", p); }
  return p.v;
}
async function audit(who, action, detail = "") {
  const t = now();
  await set(`audit/${t}-${rand(3)}`, { t, who, action, detail: clean(detail, 300) });
}
const dayKey = t => new Date(t * 1000).toISOString().slice(0, 10).replace(/-/g, "");

/* ---------------- email (Brevo) ----------------

   The earlier version reported "code sent" even when Brevo refused the
   message, so a person waited for an email that was never going to come.
   Here a refusal is returned to the caller with Brevo's own reason, and the
   admin portal has a mail check that names the usual causes (sender not
   verified, account not activated for transactional email, or Brevo's
   "Authorised IPs" setting blocking Netlify's servers). */

class MailError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

/* BerryTwin email layout v1.0 — the red and white BerryTwin look, the same colours as site/assets/bt-theme.css.
   White card on a lightly tinted page, a BerryTwin colour band on top, logo header, company footer.
   Inline styles only, tables for layout, so Gmail, Outlook and phone mail apps show it the same. */
const MAIL_BRAND = { name: "BerryTwin", accent: "#be123c", site: "https://berrytwin.netlify.app", tagline: "Fresh produce transit monitoring" };
const MAIL = { page: "#fff5f6", card: "#ffffff", line: "#f3e3e6", ink: "#1c1416", text: "#453b3d", muted: "#6b5a5e", soft: "#fff7f8" };
/** A call-to-action button for email bodies. kind "secondary" is an outline button. */
function mailButton(href, label, kind = "primary") {
  const p = kind === "primary";
  return `<a href="${esc(href)}" style="display:inline-block;background:${p ? MAIL_BRAND.accent : "#ffffff"};color:${p ? "#ffffff" : MAIL.ink};border:1px solid ${p ? MAIL_BRAND.accent : MAIL.line};padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">${esc(label)}</a>`;
}
/** A quoted block (a customer's message, a note). */
const mailQuote = html => `<div style="white-space:pre-wrap;background:${MAIL.soft};border:1px solid ${MAIL.line};border-left:3px solid ${MAIL_BRAND.accent};padding:12px 14px;border-radius:6px;margin:12px 0;color:${MAIL.text}">${html}</div>`;

function mailShell(title, bodyHtml) {
  const B = MAIL_BRAND, F = "Inter,Segoe UI,Helvetica,Arial,sans-serif";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>a{color:${B.accent}}</style></head>
<body style="margin:0;padding:0;background:${MAIL.page};font-family:${F};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${MAIL.page}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:${MAIL.card};border:1px solid ${MAIL.line};border-radius:10px;border-top:4px solid ${B.accent}">
<tr><td style="padding:22px 28px 18px;border-bottom:1px solid ${MAIL.line}"><a href="${B.site}" style="text-decoration:none"><img src="${B.site}/assets/email-logo.png" width="150" alt="${B.name}" style="display:block;border:0;outline:none;width:150px;height:auto;max-width:150px;font-family:${F};font-size:18px;font-weight:700;color:${B.accent}"></a></td></tr>
<tr><td style="padding:26px 28px 28px;color:${MAIL.text};font-size:15px;line-height:1.6">
<h1 style="font-size:19px;line-height:1.3;font-weight:600;color:${MAIL.ink};margin:0 0 14px">${esc(title)}</h1>${bodyHtml}</td></tr>
</table>
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px"><tr><td style="padding:18px 28px;color:${MAIL.muted};font-size:12px;line-height:1.6">
<b style="color:${MAIL.text}">${B.name}</b> · ${B.tagline}<br>
KhetLabs · Anand Niketan Satellite, Ahmedabad, India · <a href="${B.site}" style="color:${MAIL.muted}">${B.site.replace("https://", "")}</a><br>
You received this because this address was used with ${B.name}.</td></tr></table>
</td></tr></table></body></html>`;
}

async function sendMail({ to, subject, html, text, replyTo }) {
  const key = env("BREVO_API_KEY"), from = env("BREVO_SENDER_EMAIL");
  if (!key || !from) throw new MailError("Email is not configured on the server (BREVO_API_KEY / BREVO_SENDER_EMAIL).", "NO_MAILER");
  const body = {
    sender: { name: "BerryTwin", email: from },
    to: (Array.isArray(to) ? to : [to]).map(e => ({ email: e })),
    subject, htmlContent: html, textContent: text || subject
  };
  if (replyTo) body.replyTo = { email: replyTo };
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body)
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    let why = out.message || ("HTTP " + r.status);
    if (/ip/i.test(why) && /unrecogni|author/i.test(why))
      why += " — in Brevo, open Security → Authorised IPs and turn the restriction off (Netlify's servers have no fixed IP).";
    if (/sender/i.test(why)) why += " — verify the sender address in Brevo → Senders.";
    throw new MailError(why, "BREVO_" + r.status);
  }
  await set(`mail/${now()}-${rand(3)}`, { t: now(), to: body.to.map(x => x.email), subject, id: out.messageId || null });
  return out.messageId || true;
}

/* ---------------- shop ----------------
   Berry kits sold as order requests: the customer orders, the owner confirms by email and sends
   payment details, and on "Paid" or "Shipped" a kit code (berries × quantity slots) is emailed to
   the customer — a kit includes access to all the BerryTwin apps. Products and prices are edited
   in the admin portal (sys/products); these are the starting placeholders. */
const SHOP_DEFAULT = [
  { id: "starter", name: "Starter kit", berries: 2, price: 7999, mrp: 8999, active: true, badge: "",
    blurb: "Two berries to try on your own route: one in a normal punnet and one in your new packing.",
    features: ["2 BerryTwin berry loggers", "USB-C charging cable", "Owner app on Android, iPhone, Windows and Mac", "Driver app for your drivers", "Live trip map, bruise reports and alerts"] },
  { id: "farm", name: "Farm kit", berries: 5, price: 17999, mrp: 21999, active: true, badge: "Most popular",
    blurb: "Enough berries to cover a whole truck: top, middle, bottom and door side.",
    features: ["5 BerryTwin berry loggers", "USB-C charging cables", "All BerryTwin apps included", "Owner–driver messages in 13 languages", "Email reports and shareable trip links"] },
  { id: "fleet", name: "Fleet kit", berries: 10, price: 32999, mrp: 43999, active: true, badge: "Best value",
    blurb: "For packhouses and companies running several trucks every day.",
    features: ["10 BerryTwin berry loggers", "USB-C charging cables", "All BerryTwin apps included", "Priority support", "Help setting up your first trips"] }
];
const ORDER_STATUS = ["new", "confirmed", "paid", "shipped", "delivered", "cancelled"];
async function products() { return (await get("sys/products")) || SHOP_DEFAULT; }
const inr = n => "₹" + Math.round(+n || 0).toLocaleString("en-IN");
function publicOrder(o) { return { id: o.id, t: o.t, status: o.status, items: o.items, total: o.total, name: o.name, city: o.city, history: (o.history || []).map(h => ({ t: h.t, status: h.status, note: h.public_note || "" })) }; }
function orderTable(o) {
  return `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">${o.items.map(i =>
    `<tr><td style="border-bottom:1px solid #f3d3d8">${esc(i.name)} × ${i.qty}<br><span style="color:#8a6b70;font-size:12px">${i.berries * i.qty} berries</span></td><td align="right" style="border-bottom:1px solid #f3d3d8">${inr(i.price * i.qty)}</td></tr>`).join("")}
<tr><td><b>Total</b> <span style="color:#8a6b70;font-size:12px">(incl. GST, delivery extra if any)</span></td><td align="right"><b>${inr(o.total)}</b></td></tr></table>`;
}
async function newKit(label, slots, who) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const c = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => A[b % A.length]).join("");
  await set("kit/" + await sha256("btkit:BT" + c), { label, slots: Math.min(200, Math.max(1, slots)), created: now(), by: who });
  return "BT-" + c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8, 12);
}

/* ---------------- sessions ---------------- */

function bearer(req) {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}
async function sessionFor(req, kind = "user") {
  const tok = bearer(req);
  if (!tok || tok.length < 20) return null;
  const s = await get("sess/" + await sha256(tok));
  if (!s || s.kind !== kind || s.expires < now()) return null;
  const acct = await get("acct/" + s.email);
  if (!acct || acct.revoked) return null;
  return { ...s, acct, tokHash: await sha256(tok) };
}
async function isAdmin(email) {
  const owner = env("BERRYTWIN_SUPPORT_EMAIL").toLowerCase();
  if (owner && email === owner) return "owner";
  const admins = (await get("sys/admins")) || [];
  const a = admins.find(x => x.email === email);
  return a ? a.role || "admin" : null;
}

/* ---------------- sign-in with an emailed code ---------------- */

/* Owner accounts are used in the downloaded apps only (Windows, Mac, Android, iPhone);
   the website itself is a simulation. The apps identify themselves with x-bt-client. */
function appOnly(req) {
  const c = (req.headers.get("x-bt-client") || "").toLowerCase();
  if (/^ios-web\b/.test(c)) return /iPhone|iPod/.test(req.headers.get("user-agent") || "");   // iPhone Home Screen web app
  return /^(desktop|mac|android|ios|desktop-devtools)\b/.test(c);
}
const APP_ONLY_MSG = "Sign in from the BerryTwin app (Windows, Mac or Android) or the iPhone web app at berrytwin.netlify.app/iphone. The website is a simulation — download the app at berrytwin.netlify.app/download.";
async function authRequest(body, req, forAdmin) {
  if (!forAdmin && !appOnly(req)) return json(403, { error: APP_ONLY_MSG, app_only: true });
  const email = clean(body.email, 254).toLowerCase();
  if (!isEmail(email)) return json(400, { error: "Enter a valid email address." });
  if (forAdmin && !(await isAdmin(email)))
    return json(403, { error: "This address is not an administrator." });
  const acct = await get("acct/" + email);
  if (acct && acct.revoked) return json(403, { error: "This account has been suspended. Contact support." });

  const rlKey = "rl/" + email, t = now();
  const hits = ((await get(rlKey)) || []).filter(x => t - x < 10 * 60 * 1000);
  if (hits.length >= 4) return json(429, { error: "Too many codes requested. Wait a few minutes and try again." });
  await set(rlKey, [...hits, t]);

  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  await set("code/" + (forAdmin ? "admin/" : "") + email,
            { hash: await sha256(code + ":" + email + ":" + await pepper()), expires: t + CODE_TTL, tries: 0 });

  const first = (acct && acct.name ? acct.name.split(" ")[0] : "") || "";
  const html = mailShell(forAdmin ? "Your admin sign-in code" : "Your BerryTwin sign-in code", `
<p>${first ? "Hi " + esc(first) + "," : "Hello,"}</p>
<p>Use this code to sign in${forAdmin ? " to the BerryTwin admin portal" : ""}:</p>
<p style="font:600 30px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:8px;color:${MAIL_BRAND.accent};background:#fff7f8;border:1px solid #f3e3e6;border-radius:8px;padding:14px 0;text-align:center;margin:18px 0">${code}</p>
<p>It works once and expires in 10 minutes. If you did not ask for it, you can ignore this email.</p>`);
  try {
    await sendMail({ to: email, subject: `${code} is your BerryTwin ${forAdmin ? "admin " : ""}code`, html,
                     text: `Your BerryTwin code is ${code}. It expires in 10 minutes.` });
  } catch (e) {
    await del("code/" + (forAdmin ? "admin/" : "") + email);
    return json(e.code === "NO_MAILER" ? 503 : 502, { error: "We could not send the email: " + e.message });
  }
  return json(200, { ok: true, isNew: !acct, sentTo: email });
}

async function authVerify(body, req, forAdmin) {
  if (!forAdmin && !appOnly(req)) return json(403, { error: APP_ONLY_MSG, app_only: true });
  const email = clean(body.email, 254).toLowerCase();
  const code = clean(body.code, 10).replace(/\D/g, "");
  const key = "code/" + (forAdmin ? "admin/" : "") + email;
  const rec = await get(key);
  if (!rec || rec.expires < now()) return json(400, { error: "This code has expired. Ask for a new one." });
  if (rec.tries >= 5) { await del(key); return json(429, { error: "Too many wrong tries. Ask for a new code." }); }
  if (rec.hash !== await sha256(code + ":" + email + ":" + await pepper())) {
    await set(key, { ...rec, tries: rec.tries + 1 });
    return json(400, { error: "That code is not right. Check the latest email." });
  }
  await del(key);
  const t = now();
  let acct = await get("acct/" + email);
  const isNew = !acct;
  if (!acct) acct = { email, name: "", org: "", role: "farmer", phone: "", created: t, sign_ins: 0,
                      kits: [], settings: { alert_email: true, units: "metric" } };
  if (acct.revoked) return json(403, { error: "This account has been suspended." });
  const profile = body.profile || {};
  for (const f of ["name", "org", "role", "phone"]) if (profile[f]) acct[f] = clean(profile[f], 120);
  acct.sign_ins = (acct.sign_ins || 0) + 1; acct.last_seen = t;
  acct.last_client = clean(body.client || req.headers.get("x-bt-client") || "web", 40);
  await set("acct/" + email, acct);

  const token = rand(32);
  const kind = forAdmin ? "admin" : "user";
  await set("sess/" + await sha256(token),
            { email, kind, issued: t, expires: t + (forAdmin ? ADMIN_TTL : SESSION_TTL),
              client: acct.last_client, ua: clean(req.headers.get("user-agent"), 160) });
  if (forAdmin) await audit(email, "admin sign-in");
  if (isNew && !forAdmin) {
    try {
      await sendMail({ to: email, subject: "Welcome to BerryTwin",
        html: mailShell("Welcome to BerryTwin", `<p>Your account is ready.</p>
<p><b>Next steps</b></p><ol>
<li>Use the BerryTwin app (<a href="https://berrytwin.netlify.app/download/">download</a>) and enter the activation code printed inside your kit box (Account → Activate kit).</li>
<li>Hold the BOOT button on each berry for 2 seconds and pair it from the app.</li>
<li>Give the berry your phone's hotspot name and password, then start a trip.</li></ol>
<p>Questions? Reply to this email or use <a href="https://berrytwin.netlify.app/support/">Support</a>.</p>`),
        replyTo: env("BERRYTWIN_SUPPORT_EMAIL") || undefined });
    } catch { /* a welcome email failing must not block sign-in */ }
  }
  return json(200, { ok: true, session: token, isNew, account: publicAcct(acct),
                     admin: forAdmin ? await isAdmin(email) : undefined });
}

function publicAcct(a) {
  return { email: a.email, name: a.name || "", org: a.org || "", role: a.role || "farmer",
           phone: a.phone || "", created: a.created, kits: a.kits || [],
           settings: a.settings || {}, sign_ins: a.sign_ins || 0 };
}

/* ---------------- kits and berries ---------------- */

async function kitSlots(acct) {
  let slots = 0;
  for (const k of acct.kits || []) { const kit = await get("kit/" + k); if (kit && !kit.revoked) slots += kit.slots || PAIR_SLOTS_DEFAULT; }
  return slots;
}
async function devicesOf(email) {
  const keys = await list("dev/");
  const out = [];
  for (const k of keys) { const d = await get(k); if (d && d.owner === email) out.push(d); }
  return out;
}
function linkOf(d) {
  if (!d.last_seen) return "unknown";
  const iv = ({ ...DEFAULT_CONFIG, ...(d.config || {}) }).upload_interval_s * 1000;
  if (d.link_lost) return "lost";
  return now() - d.last_seen > 2 * iv + 120000 ? "lost" : "ok";
}
function publicDev(d) {
  const online = d.last_seen && now() - d.last_seen < 2 * (({ ...DEFAULT_CONFIG, ...(d.config || {}) }).upload_interval_s * 1000) + 120000;
  return { id: d.id, name: d.name, fw: d.fw || "", hw: d.hw || "", battery: d.battery ?? null,
           last_seen: d.last_seen || null, online: !!online, rssi: d.rssi ?? null,
           paired_at: d.paired_at, config: { ...DEFAULT_CONFIG, ...(d.config || {}) },
           cfg_ver: d.cfg_ver || 1, rows: d.rows || 0, last: d.last || null,
           fw_pending: d.fw_pending || null, link: linkOf(d), last_upload: d.last_upload || null,
           lost_since: linkOf(d) === "lost" ? (d.link_lost_at || d.last_seen || null) : null,
           driver_ble: d.driver_ble || null };
}

/* Readings are kept per berry per UTC day: rd/<device>/<yyyymmdd>.
   Each row: [t (unix s), peak g, temp °C, squeeze %, battery %, flags]. */
async function storeRows(dev, rows, via) {
  const byDay = {};
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 3) continue;
    const t = Math.round(+r[0]);
    if (!(t > 1.6e9 && t < now() / 1000 + 86400)) continue; // reject unsynced clocks
    const row = [t, +(+r[1]).toFixed(2), r[2] == null ? null : +(+r[2]).toFixed(2),
                 r[3] == null ? null : Math.round(+r[3]), r[4] == null ? null : Math.round(+r[4]),
                 r[5] | 0];
    (byDay[dayKey(t)] ||= []).push(row);
  }
  let added = 0, last = null;
  for (const [day, list_] of Object.entries(byDay)) {
    const key = `rd/${dev.id}/${day}`;
    const cur = (await get(key)) || [];
    const seen = new Set(cur.map(r => r[0]));
    for (const r of list_) if (!seen.has(r[0])) { cur.push(r); seen.add(r[0]); added++; }
    cur.sort((a, b) => a[0] - b[0]);
    await set(key, cur);
    const l = cur[cur.length - 1]; if (!last || l[0] > last[0]) last = l;
  }
  return { added, last, via };
}

async function readRows(id, from, to) {
  const out = [];
  const d0 = new Date(from * 1000); d0.setUTCHours(0, 0, 0, 0);
  for (let d = d0.getTime() / 1000; d <= to; d += 86400) {
    const rows = (await get(`rd/${id}/${dayKey(d)}`)) || [];
    for (const r of rows) if (r[0] >= from && r[0] <= to) out.push(r);
    if (out.length > 50000) break;
  }
  return out;
}

/* Raise alerts for rows over the berry's limits, and email the owner at most
   once an hour per berry when they want email alerts. */
async function checkAlerts(dev, rows) {
  const c = { ...DEFAULT_CONFIG, ...(dev.config || {}) };
  const found = [];
  for (const r of rows) {
    const [t, g, temp, sq] = r;
    if (g >= c.shock_bad_g) found.push({ t, kind: "shock", level: "bad", value: g, text: `Hard knock ${g} g` });
    else if (g >= c.shock_warn_g) found.push({ t, kind: "shock", level: "warn", value: g, text: `Knock ${g} g` });
    if (temp != null && temp > c.temp_hi_c) found.push({ t, kind: "temp", level: "warn", value: temp, text: `Warm: ${temp} °C` });
    if (temp != null && temp < c.temp_lo_c) found.push({ t, kind: "temp", level: "warn", value: temp, text: `Too cold: ${temp} °C` });
    if (sq != null && sq >= c.squeeze_bad) found.push({ t, kind: "squeeze", level: "bad", value: sq, text: `Crushed: ${sq}% squeeze` });
    else if (sq != null && sq >= c.squeeze_warn) found.push({ t, kind: "squeeze", level: "warn", value: sq, text: `Squeezed: ${sq}%` });
  }
  if (!found.length) return 0;
  const key = `alert/${dev.owner}`;
  const cur = (await get(key)) || [];
  for (const f of found.slice(-200)) cur.push({ ...f, device: dev.id, name: dev.name, id: rand(5), read: false });
  await set(key, cur.slice(-1000));
  const bad = found.filter(f => f.level === "bad");
  if (bad.length) {
    const acct = await get("acct/" + dev.owner);
    const lastMail = dev.last_alert_mail || 0;
    if (acct && acct.settings?.alert_email !== false && now() - lastMail > 3600 * 1000) {
      dev.last_alert_mail = now();
      try {
        await sendMail({ to: dev.owner, subject: `BerryTwin alert: ${dev.name} — ${bad[0].text}`,
          html: mailShell("Damage alert from your berry", `<p><b>${esc(dev.name)}</b> recorded ${bad.length} serious event(s).</p>
<ul>${bad.slice(0, 8).map(b => `<li>${new Date(b.t * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}: ${esc(b.text)}</li>`).join("")}</ul>
<p><a href="https://berrytwin.netlify.app/download/">Open the BerryTwin app</a> to see where it happened on the map.</p>
<p style="color:#8a6b70;font-size:12px">You can turn these emails off in Account → Settings.</p>`) });
      } catch { /* the reading is stored either way */ }
    }
  }
  return found.length;
}

/* ---------------- trips ---------------- */

async function tripReport(trip) {
  const from = Math.floor(trip.start / 1000), to = Math.ceil((trip.end || now()) / 1000);
  const gps = (await get("gps/" + trip.id)) || [];
  const devs = [];
  for (const id of trip.devices || []) {
    const d = await get("dev/" + id);
    const rows = await readRows(id, from, to);
    devs.push({ id, name: d ? d.name : id, label: (trip.labels || {})[id] || "",
                config: { ...DEFAULT_CONFIG, ...((d && d.config) || {}) }, rows });
  }
  // Put every reading on the route by nearest GPS fix in time (within 5 min).
  const near = t => {
    if (!gps.length) return null;
    let lo = 0, hi = gps.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (gps[m][0] < t) lo = m + 1; else hi = m; }
    let best = gps[lo];
    if (lo > 0 && Math.abs(gps[lo - 1][0] - t) < Math.abs(best[0] - t)) best = gps[lo - 1];
    return Math.abs(best[0] - t) <= 300 ? best : null;
  };
  const events = [];
  const summary = [];
  for (const d of devs) {
    const c = d.config;
    let shocks = 0, bad = 0, peak = 0, tsum = 0, tn = 0, tmax = -99, tmin = 99, sqmax = 0, warm = 0;
    for (const r of d.rows) {
      const [t, g, temp, sq] = r;
      peak = Math.max(peak, g || 0);
      if (g >= c.shock_warn_g) { shocks++; if (g >= c.shock_bad_g) bad++;
        const p = near(t); events.push({ t, device: d.id, name: d.name, kind: "shock", g,
          level: g >= c.shock_bad_g ? "bad" : "warn", lat: p ? p[1] : null, lon: p ? p[2] : null, speed: p ? p[3] : null }); }
      if (sq != null && sq >= c.squeeze_warn) { sqmax = Math.max(sqmax, sq);
        const p = near(t); events.push({ t, device: d.id, name: d.name, kind: "squeeze", sq,
          level: sq >= c.squeeze_bad ? "bad" : "warn", lat: p ? p[1] : null, lon: p ? p[2] : null }); }
      else if (sq != null) sqmax = Math.max(sqmax, sq);
      if (temp != null) { tsum += temp; tn++; tmax = Math.max(tmax, temp); tmin = Math.min(tmin, temp);
        if (temp > c.temp_hi_c) warm += 1; }
    }
    const minutesWarm = Math.round(warm * c.log_interval_s / 60);
    // A simple, explained score: start at 100, take off for knocks, heat and squeeze.
    const score = Math.max(0, Math.round(100 - bad * 12 - (shocks - bad) * 3 - minutesWarm * 0.5 -
                  (sqmax >= c.squeeze_bad ? 20 : sqmax >= c.squeeze_warn ? 8 : 0)));
    summary.push({ id: d.id, name: d.name, label: d.label, rows: d.rows.length, shocks, bad, peak_g: +peak.toFixed(2),
      temp_avg: tn ? +(tsum / tn).toFixed(1) : null, temp_max: tn ? tmax : null, temp_min: tn ? tmin : null,
      minutes_warm: minutesWarm, squeeze_max: sqmax, score,
      grade: score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D" });
  }
  // Hotspot connection: rows flagged 4 (berry could not reach the hotspot) / 8 (back),
  // plus gaps between uploads longer than 2 × the sync interval that the server saw.
  const linkEvents = [];
  for (const d of devs) {
    const iv = d.config.upload_interval_s;
    let lostAt = null, lost = 0, offMin = 0;
    const mark = (kind, t, src) => { const p = near(t); linkEvents.push({ t, device: d.id, name: d.name, kind, src, lat: p ? p[1] : null, lon: p ? p[2] : null }); };
    for (const r of d.rows) {
      if ((r[5] & 4) && lostAt == null) { lostAt = r[0]; lost++; mark("lost", r[0], "berry"); }
      if ((r[5] & 8) && lostAt != null) { const m = Math.round((r[0] - lostAt) / 60); offMin += m; mark("back", r[0], "berry"); linkEvents[linkEvents.length - 1].minutes = m; lostAt = null; }
    }
    const syncs = ((await get("sync/" + d.id)) || []).map(x => Math.floor(x / 1000)).filter(x => x >= from && x <= to + 600);
    for (let i = 1; i < syncs.length; i++) {
      const gap = syncs[i] - syncs[i - 1];
      if (gap > 2 * iv + 120) {
        const st = syncs[i - 1] + iv;
        if (!linkEvents.some(e => e.device === d.id && e.kind === "lost" && Math.abs(e.t - st) < iv)) {
          lost++; mark("lost", st, "server"); mark("back", syncs[i], "server");
          const m = Math.round((syncs[i] - st) / 60); linkEvents[linkEvents.length - 1].minutes = m; offMin += m;
        }
      }
    }
    if (lostAt != null) offMin += Math.round((to - lostAt) / 60);
    const sm = summary.find(x => x.id === d.id); if (sm) { sm.lost_count = lost; sm.offline_minutes = offMin; }
  }
  linkEvents.sort((a, b) => a.t - b.t);
  events.sort((a, b) => a.t - b.t);
  let km = 0;
  for (let i = 1; i < gps.length; i++) km += hav(gps[i - 1][1], gps[i - 1][2], gps[i][1], gps[i][2]);
  return { trip: publicTrip(trip), gps, devices: devs.map(d => ({ id: d.id, name: d.name, label: d.label, rows: d.rows })),
           events, summary, link_events: linkEvents, distance_km: +km.toFixed(1),
           method: "Score = 100 − 12 per hard knock − 3 per knock − 0.5 per warm minute − squeeze penalty (8 warn / 20 bad). Limits are each berry's own settings; they are starting guesses until calibrated." };
}
function publicTripForDriver(t) {
  return { id: t.id, name: t.name, from: t.from, to: t.to, crop: t.crop, vehicle: t.vehicle, start: t.start, end: t.end || null, status: t.end ? "done" : "live" };
}
function driverDev(d) {
  const p = publicDev(d);
  return { id: p.id, name: p.name, online: p.online, last_seen: p.last_seen, battery: p.battery, fw: p.fw, link: p.link,
           last_upload: p.last_upload, lost_since: p.lost_since, unsent_hint: null };
}
/* ---------------- owner <-> driver messages ----------------
   Stored per trip at msg/<trip>: [{id, t, from: "owner"|"driver", text, lang, tr: {en, hi, gu, ...}, quick, read_owner, read_driver}].
   Each message is translated once per language and the translation is kept, using the free
   MyMemory service (no key). If translation is unavailable the original text is shown. */
// The 13 languages of docs/CONTRACT.md ("Languages (v2.3)").
const MSG_LANGS = ["en", "hi", "bn", "mr", "te", "ta", "gu", "ur", "kn", "or", "ml", "pa", "as"];
function detectLang(text) {
  // from the script; Devanagari is read as Hindi and the Bengali script as Bengali
  // (Marathi and Assamese writers' apps send their language explicitly)
  const S = [["gu", /[\u0A80-\u0AFF]/], ["pa", /[\u0A00-\u0A7F]/], ["or", /[\u0B00-\u0B7F]/], ["ta", /[\u0B80-\u0BFF]/], ["te", /[\u0C00-\u0C7F]/],
             ["kn", /[\u0C80-\u0CFF]/], ["ml", /[\u0D00-\u0D7F]/], ["bn", /[\u0980-\u09FF]/], ["ur", /[\u0600-\u06FF]/], ["hi", /[\u0900-\u097F]/]];
  for (const [l, re] of S) if (re.test(text)) return l;
  return "en";
}
async function translate(text, from, to) {
  if (!text || from === to) return text;
  const key = "tr/" + await sha256(from + ">" + to + ":" + text);
  const hit = await get(key);
  if (hit) return hit.t;
  try {
    const u = new URL("https://api.mymemory.translated.net/get");
    u.searchParams.set("q", text.slice(0, 480)); u.searchParams.set("langpair", from + "|" + to);
    const de = env("BREVO_SENDER_EMAIL"); if (de) u.searchParams.set("de", de);
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(u, { signal: ctl.signal }); clearTimeout(tm);
    const j = await r.json();
    let out = j?.responseData?.translatedText;
    if (!out || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE PAIR/i.test(out) || +j?.responseStatus >= 400) return null;
    out = String(out).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    await set(key, { t: out, at: now() });
    return out;
  } catch { return null; }
}
async function msgIn(m, lang) {
  // the message as one side should see it: original + translation into `lang` when it differs
  if (!lang || m.lang === lang) return { ...m, shown: m.text, translated: false };
  if (!(m.tr && m.tr[lang])) {
    const tr = await translate(m.text, m.lang || "en", lang);
    if (tr) { m.tr = { ...(m.tr || {}), [lang]: tr }; m._dirty = true; }
  }
  const shown = m.tr?.[lang];
  return { ...m, shown: shown || m.text, translated: !!shown };
}
function msgOut(m) { const { _dirty, tr, ...rest } = m; return rest; }
async function readMessages(tripId) { return (await get("msg/" + tripId)) || []; }
async function addMessage(trip, from, text, lang, quick) {
  const list = await readMessages(trip.id);
  const m = { id: rand(6), t: now(), from, text, lang: MSG_LANGS.includes(lang) ? lang : detectLang(text), quick: quick || null,
              read_owner: from === "owner", read_driver: from === "driver" };
  // translate right away for the other side, so their next poll is instant
  const other = from === "owner" ? (trip.driver?.lang || "en") : (trip.owner_lang || "en");
  if (other !== m.lang) { const tr = await translate(text, m.lang, other); if (tr) m.tr = { [other]: tr }; }
  list.push(m);
  await set("msg/" + trip.id, list.slice(-500));
  return m;
}
async function listFor(trip, side, lang, since) {
  const list = await readMessages(trip.id);
  let dirty = false, out = [];
  const view = since ? list.filter(m => m.t > since) : list.slice(-100);
  for (const m of view) { const x = await msgIn(m, lang); if (m._dirty) { dirty = true; delete m._dirty; } out.push(msgOut(x)); }
  for (const m of list) {
    if (side === "owner" && m.from === "driver" && !m.read_owner) { m.read_owner = now(); dirty = true; }
    if (side === "driver" && m.from === "owner" && !m.read_driver) { m.read_driver = now(); dirty = true; }
  }
  if (dirty) await set("msg/" + trip.id, list);
  return out;
}
async function unreadFor(tripId, side) {
  const list = await readMessages(tripId);
  return list.filter(m => side === "owner" ? (m.from === "driver" && !m.read_owner) : (m.from === "owner" && !m.read_driver)).length;
}

async function addGps(t, points) {
  const pts = (Array.isArray(points) ? points : []).slice(0, 5000)
    .map(p => [Math.round(+p[0]), +(+p[1]).toFixed(6), +(+p[2]).toFixed(6), p[3] == null ? null : +(+p[3]).toFixed(1), p[4] == null ? null : Math.round(+p[4])])
    .filter(p => p[0] > 1.6e9 && Math.abs(p[1]) <= 90 && Math.abs(p[2]) <= 180);
  const cur = (await get("gps/" + t.id)) || [];
  const seen = new Set(cur.map(p => p[0]));
  for (const p of pts) if (!seen.has(p[0])) cur.push(p);
  cur.sort((a, b) => a[0] - b[0]);
  await set("gps/" + t.id, cur);
  t.points = cur.length;
  return cur.length;
}

function hav(a, b, c, d) {
  const R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function publicTrip(t) {
  return { id: t.id, name: t.name, crop: t.crop, from: t.from, to: t.to, vehicle: t.vehicle, driver_name: t.driver_name || (typeof t.driver === "string" ? t.driver : t.driver?.name) || "",
           devices: t.devices || [], labels: t.labels || {}, start: t.start, end: t.end || null,
           status: t.end ? "done" : "live", notes: t.notes || "", points: t.points || 0,
           owner: t.owner, share: t.share || null,
           driver: t.driver ? { name: t.driver.name || "", phone: t.driver.phone || "", joined: t.driver.joined || null, last_gps: t.driver.last_gps || null, code: t.driver.code || null } : null };
}

/* ---------------- releases (app + firmware OTA) ---------------- */

const RELEASE_DEFAULT = {
  desktop: { version: "2.1.0", min: "2.0.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-Setup-2.1.0.exe", sha256: "", notes: "Windows installer" },
  android: { version: "2.1.0", min: "2.0.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-2.1.0.apk", sha256: "", notes: "Android app (APK)" },
  ios: { version: "2.1.0", min: "2.0.0", url: "https://berrytwin.netlify.app/iphone/", notes: "iPhone web app: open in Safari, Add to Home Screen" },
  mac: { version: "2.1.0", min: "2.0.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-2.1.0-mac.dmg", sha256: "", notes: "Mac app (Apple Silicon and Intel)" },
  driver_android: { version: "2.1.0", min: "2.1.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-Driver-2.1.0.apk", sha256: "", notes: "Driver app (APK)" },
  driver_ios: { version: "2.1.0", min: "2.1.0", url: "https://berrytwin.netlify.app/iphone/driver/", notes: "iPhone web app for drivers" },
  web: { version: VERSION, min: "2.0.0" },
  notice: null
};

let ORIGIN = "";
async function releases() {
  // Per platform, the newest version wins, from: built-in defaults, site/releases.json, admin portal.
  const out = { ...RELEASE_DEFAULT };
  for (const src of [await staticReleases(), (await get("sys/releases")) || {}]) {
    for (const [k, v] of Object.entries(src || {})) {
      if (v && typeof v === "object" && v.version && out[k] && out[k].version) { if (cmpVer(out[k].version, v.version) <= 0) out[k] = { ...out[k], ...v }; }
      else out[k] = v;
    }
  }
  return out;
}
async function staticReleases() {
  // App versions published with the website (site/releases.json). Changing that file is a
  // plain website update (GitHub Pages), so a new app release never needs a Netlify deploy.
  // Anything set in the admin portal still wins.
  try { const r = await fetch(ORIGIN + "/releases.json", { cache: "no-store" }); if (r.ok) return await r.json(); } catch {}
  return {};
}
async function staticFirmware() {
  // Firmware that ships with the website (site/firmware/stable.json), so berries can
  // update before anyone has uploaded a build through the admin portal.
  try {
    const r = await fetch(ORIGIN + "/firmware/stable.json", { cache: "no-store" });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.releases || []).map(f => ({ ...f, static: true }));
  } catch { return []; }
}
async function latestFirmware(channel = "stable", model = "bt-c3") {
  const list_ = [...((await get("fw/index")) || []), ...(await staticFirmware())];
  const ok = list_.filter(f => f.model === model && !f.withdrawn &&
                               (channel === "beta" ? true : f.channel === "stable"));
  ok.sort((a, b) => cmpVer(b.version, a.version));
  return ok[0] || null;
}

/* ---------------- router ---------------- */

export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
  const method = req.method;
  ORIGIN = url.origin;
  let body = {};
  const ctype = req.headers.get("content-type") || "";
  if (method !== "GET" && method !== "HEAD" && ctype.includes("json")) {
    try { body = await req.json(); } catch { return json(400, { error: "Body is not valid JSON." }); }
  }
  try {
    return await route(req, url, path, method, body, context);
  } catch (e) {
    console.error("api error", path, e);
    return json(500, { error: "Server error: " + clean(e.message, 200) });
  }
};

async function route(req, url, path, method, body, context) {
  /* ---- public ---- */
  if (path === "/" || path === "/health") {
    return json(200, { ok: true, service: "berrytwin-api", version: VERSION, code: globalThis.__btCode || "built-in",
                       mailer: env("BREVO_API_KEY") && env("BREVO_SENDER_EMAIL") ? "brevo" : null, time: now() });
  }
  if (method === "POST" && path === "/auth/request") return authRequest(body, req, false);
  if (method === "POST" && path === "/auth/verify") return authVerify(body, req, false);
  if (method === "POST" && path === "/admin/auth/request") return authRequest(body, req, true);
  if (method === "POST" && path === "/admin/auth/verify") return authVerify(body, req, true);

  if (method === "GET" && path === "/app/latest") {
    const rel = await releases();
    const plat = clean(url.searchParams.get("platform"), 16) || "web";
    const running = clean(url.searchParams.get("v"), 20);
    const r = rel[plat] || rel.web;
    return json(200, { ok: true, platform: plat, latest: r.version, min: r.min || "", url: r.url || "",
      sha256: r.sha256 || "", notes: r.notes || "", notice: rel.notice || null,
      update: running ? cmpVer(running, r.version) < 0 : false,
      required: running && r.min ? cmpVer(running, r.min) < 0 : false });
  }
  if (method === "GET" && path === "/firmware/latest") {
    const fw = await latestFirmware(clean(url.searchParams.get("channel"), 10) || "stable",
                                    clean(url.searchParams.get("model"), 20) || "bt-c3");
    const running = clean(url.searchParams.get("v"), 20);
    if (!fw) return json(200, { ok: true, firmware: null });
    return json(200, { ok: true, update: running ? cmpVer(running, fw.version) < 0 : null,
      firmware: { version: fw.version, model: fw.model, channel: fw.channel, size: fw.size, sha256: fw.sha256,
                  notes: fw.notes, published: fw.published, url: "/api/firmware/file/" + encodeURIComponent(fw.version) } });
  }
  let m;
  if (method === "GET" && (m = path.match(/^\/firmware\/file\/([0-9A-Za-z.\-]+)$/))) {
    const bin = await db().get("fwbin/" + m[1], { type: "arrayBuffer" });
    if (!bin) {
      const st = (await staticFirmware()).find(f => f.version === m[1]);
      if (st) return Response.redirect(url.origin + st.file, 302);
      return json(404, { error: "No such firmware." });
    }
    return new Response(bin, { headers: { "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="berrytwin-${m[1]}.bin"`, "cache-control": "public, max-age=3600" } });
  }
  if (method === "POST" && path === "/support") {
    const name = clean(body.name, 100), email = clean(body.email, 254).toLowerCase();
    const topic = clean(body.topic, 60) || "General", message = clean(body.message, 4000);
    if (!isEmail(email) || message.length < 5) return json(400, { error: "Add your email and a message." });
    const ip = context?.ip || "x";
    const rk = "rl/support/" + await sha256(ip);
    const hits = ((await get(rk)) || []).filter(x => now() - x < 3600 * 1000);
    if (hits.length >= 5) return json(429, { error: "Too many messages. Try again in an hour." });
    await set(rk, [...hits, now()]);
    const id = "T" + Date.now().toString(36).toUpperCase();
    await set("ticket/" + id, { id, name, email, topic, message, t: now(), status: "open", replies: [] });
    const owner = env("BERRYTWIN_SUPPORT_EMAIL");
    let forwarded = false, acked = false;
    if (owner) {
      try { await sendMail({ to: owner, replyTo: email, subject: `[BerryTwin ${id}] ${topic} — ${name || email}`,
        html: mailShell("New support message", `<p><b>From:</b> ${esc(name)} &lt;${esc(email)}&gt;<br><b>Topic:</b> ${esc(topic)}<br><b>Ticket:</b> ${id}</p>
${mailQuote(esc(message))}`) }); forwarded = true; } catch {}
    }
    try { await sendMail({ to: email, subject: `We got your message (${id})`,
      html: mailShell("Thanks — we've got your message", `<p>Hi ${esc(name || "there")},</p><p>Your ticket number is <b>${id}</b>. We usually reply within one working day.</p>
${mailQuote(esc(message))}`) }); acked = true; } catch {}
    return json(200, { ok: true, ticket: id, forwarded, acked });
  }

  if (method === "GET" && path === "/shop/products") {
    return json(200, { ok: true, products: (await products()).filter(p => p.active !== false), currency: "INR" });
  }
  if (method === "POST" && path === "/shop/orders") {
    const name = clean(body.name, 100), email = clean(body.email, 254).toLowerCase(), phone = clean(body.phone, 20).replace(/[^0-9+ ]/g, "");
    const org = clean(body.org, 120), address = clean(body.address, 400), city = clean(body.city, 80), state = clean(body.state, 60);
    const pincode = clean(body.pincode, 6).replace(/\D/g, ""), gst = clean(body.gst, 15).toUpperCase(), notes = clean(body.notes, 1000);
    if (!name || !isEmail(email)) return json(400, { error: "Add your name and email." });
    if (phone.replace(/\D/g, "").length < 10) return json(400, { error: "Add a 10-digit mobile number." });
    if (!address || !city || pincode.length !== 6) return json(400, { error: "Add the delivery address, city and 6-digit PIN code." });
    const cat = await products();
    const items = [];
    for (const it of Array.isArray(body.items) ? body.items.slice(0, 10) : []) {
      const p = cat.find(x => x.id === it.id && x.active !== false), qty = Math.min(50, Math.max(0, parseInt(it.qty) || 0));
      if (p && qty) items.push({ id: p.id, name: p.name, berries: p.berries, price: p.price, qty });
    }
    if (!items.length) return json(400, { error: "Choose at least one kit." });
    const ip = context?.ip || "x", rk = "rl/order/" + await sha256(ip);
    const hits = ((await get(rk)) || []).filter(x => now() - x < 3600 * 1000);
    if (hits.length >= 5) return json(429, { error: "Too many orders from here. Try again in an hour, or write to support." });
    await set(rk, [...hits, now()]);
    const id = "BT" + Date.now().toString(36).toUpperCase().slice(-6) + rand(1).toUpperCase().slice(0, 2);
    const total = items.reduce((t, i) => t + i.price * i.qty, 0);
    const o = { id, t: now(), status: "new", items, total, name, email, phone, org, address, city, state, pincode, gst, notes, history: [{ t: now(), status: "new", by: "customer" }] };
    await set("order/" + id, o);
    await audit(email, "shop.order", `${id} ${items.map(i => i.qty + "×" + i.id).join(", ")} ${inr(total)}`);
    let mailed = false;
    const owner = env("BERRYTWIN_SUPPORT_EMAIL");
    if (owner) { try { await sendMail({ to: owner, replyTo: email, subject: `[BerryTwin order ${id}] ${inr(total)} — ${name}${org ? " (" + org + ")" : ""}`,
      html: mailShell("New order request", `<p><b>${esc(name)}</b>${org ? " · " + esc(org) : ""}<br>${esc(email)} · ${esc(phone)}<br>${esc(address)}, ${esc(city)}${state ? ", " + esc(state) : ""} ${esc(pincode)}${gst ? "<br>GSTIN " + esc(gst) : ""}</p>${orderTable(o)}${notes ? mailQuote(esc(notes)) : ""}<p>Confirm it in the admin portal → Orders. When you mark it Paid or Shipped, the customer gets their kit code automatically.</p>`) }); } catch {} }
    try { await sendMail({ to: email, subject: `Your BerryTwin order ${id}`,
      html: mailShell("Thanks — we've got your order", `<p>Hi ${esc(name.split(" ")[0])},</p><p>Your order number is <b>${id}</b>. We'll confirm it within one working day and send you the payment details (UPI or bank transfer).</p>${orderTable(o)}<p>Each kit comes with access to all the BerryTwin apps. Once it is on its way, you'll get your <b>kit code</b> by email — enter it in the app under Account → Kit.</p><p>You can check your order at <a href="https://berrytwin.netlify.app/pages/shop/?order=${id}">berrytwin.netlify.app/pages/shop</a>.</p>`) }); mailed = true; } catch {}
    return json(200, { ok: true, order: publicOrder(o), mailed });
  }
  if (method === "POST" && path === "/shop/orders/status") {
    const o = await get("order/" + clean(body.id, 16).toUpperCase());
    if (!o || o.email !== clean(body.email, 254).toLowerCase()) return json(404, { error: "No order with that number and email." });
    return json(200, { ok: true, order: publicOrder(o) });
  }

  if (method === "GET" && (m = path.match(/^\/share\/([0-9a-f]{20})$/))) {
    const sh = await get("share/" + m[1]);
    const t = sh && await get("trip/" + sh.trip);
    if (!t || t.share !== m[1]) return json(404, { error: "This link was turned off." });
    const rep = await tripReport(t);
    rep.trip.owner = undefined;
    return json(200, { ok: true, shared: true, ...rep });
  }


  /* Wi-Fi pairing (no Bluetooth, e.g. iPhone): the berry in setup mode registers a 6-digit
     code; the owner types it in the app within 20 minutes. */
  if (method === "POST" && path === "/devices/claim") {
    const id = clean(body.id, 20).toLowerCase(), code = clean(body.code, 6), tok = clean(body.token, 80);
    if (!/^[0-9a-f]{12}$/.test(id) || !/^\d{6}$/.test(code) || tok.length < 16) return json(400, { error: "bad claim" });
    const rk = "rl/claim/" + id;
    const hits = ((await get(rk)) || []).filter(x => now() - x < 3600 * 1000);
    if (hits.length >= 10) return json(429, { error: "too many claims" });
    await set(rk, [...hits, now()]);
    await set("claim/" + code, { id, token_hash: await sha256(tok), fw: clean(body.fw, 20), hw: clean(body.hw, 20), t: now() });
    return json(200, { ok: true });
  }
  /* ---- the berry itself (over the phone's hotspot) ---- */
  if (method === "POST" && path === "/ingest") {
    const id = clean(req.headers.get("x-device-id"), 20).toLowerCase();
    const tok = bearer(req);
    if (!/^[0-9a-f]{12}$/.test(id) || !tok) return json(401, { error: "device auth missing" });
    const dev = await get("dev/" + id);
    if (!dev || !dev.owner) return json(403, { error: "not paired", needs_pairing: true });
    if (dev.token_hash !== await sha256(tok)) return json(403, { error: "bad device token", needs_pairing: true });
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, MAX_ROWS) : [];
    const res = await storeRows(dev, rows, "hotspot");
    dev.last_seen = now(); dev.fw = clean(body.fw, 20) || dev.fw; dev.hw = clean(body.hw, 20) || dev.hw;
    if (body.bat != null) dev.battery = Math.round(+body.bat);
    if (body.rssi != null) dev.rssi = Math.round(+body.rssi);
    dev.rows = (dev.rows || 0) + res.added; if (res.last) dev.last = res.last;
    const alerts = await checkAlerts(dev, rows);
    dev.last_upload = now(); dev.link_lost = false; dev.link_lost_at = null;
    const syncs = ((await get("sync/" + id)) || []); syncs.push(now()); await set("sync/" + id, syncs.slice(-3000));
    await set("dev/" + id, dev);
    if (dev.fw_pending && dev.fw === dev.fw_pending.version) { dev.fw_pending = null; dev.fw_updated = now(); await set("dev/" + id, dev); }
    const fw = await latestFirmware(dev.channel || "stable", dev.hw || "bt-c3");
    return json(200, { ok: true, accepted: res.added, alerts, time: Math.floor(now() / 1000),
      ota: dev.fw_pending ? { version: dev.fw_pending.version, url: dev.fw_pending.url, sha256: dev.fw_pending.sha256, size: dev.fw_pending.size } : undefined,
      cfg_ver: dev.cfg_ver || 1, config: { ...DEFAULT_CONFIG, ...(dev.config || {}) },
      fw_latest: fw ? fw.version : null, fw_update: fw && dev.fw ? cmpVer(dev.fw, fw.version) < 0 : false });
  }

  /* ---- the driver (BerryTwin Driver app): joins one trip with a 6-character code ---- */
  if (method === "POST" && path === "/driver/join") {
    const code = clean(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const ip = context?.ip || "x";
    const rk = "rl/drv/" + await sha256(ip);
    const hits = ((await get(rk)) || []).filter(x => now() - x < 10 * 60 * 1000);
    if (hits.length >= 10) return json(429, { error: "Too many tries. Wait 10 minutes." });
    await set(rk, [...hits, now()]);
    const dc = code.length === 6 ? await get("dcode/" + code) : null;
    const trip = dc && await get("trip/" + dc.trip);
    if (!trip || trip.end || !trip.driver || trip.driver.code !== code) return json(404, { error: "That trip code is not valid. Ask the owner for the code." });
    const token = "drv_" + rand(28);
    trip.driver = { ...trip.driver, name: clean(body.name, 60) || trip.driver.name || "", phone: clean(body.phone, 20).replace(/[^0-9+ ]/g, "") || trip.driver.phone || "", lang: MSG_LANGS.includes(body.lang) ? body.lang : (trip.driver.lang || "en"), joined: now(), token_hash: await sha256(token) };
    await set("trip/" + trip.id, trip);
    await set("drv/" + await sha256(token), { trip: trip.id, owner: trip.owner, issued: now() });
    return json(200, { ok: true, driver_token: token, trip: publicTripForDriver(trip) });
  }
  if (path.startsWith("/driver/")) {
    const tok = bearer(req);
    const rec = tok.startsWith("drv_") ? await get("drv/" + await sha256(tok)) : null;
    const trip = rec && await get("trip/" + rec.trip);
    if (!trip || !trip.driver || trip.driver.token_hash !== await sha256(tok)) return json(401, { error: "This trip is no longer active on this phone.", signin: true });
    if (path === "/driver/trip" && method === "GET") {
      const devices = [];
      for (const id of trip.devices || []) { const d = await get("dev/" + id); if (d) devices.push({ ...driverDev(d), label: (trip.labels || {})[id] || "" }); }
      const lang = clean(url.searchParams.get("lang"), 5);
      if (MSG_LANGS.includes(lang) && trip.driver.lang !== lang) { trip.driver.lang = lang; await set("trip/" + trip.id, trip); }
      const own = await get("acct/" + trip.owner);
      return json(200, { ok: true, trip: publicTripForDriver(trip), devices, server_time: now(), upload_interval_s: DEFAULT_CONFIG.upload_interval_s,
        unread: await unreadFor(trip.id, "driver"), owner: { name: own?.name || "", org: own?.org || "" }, phone: trip.driver.phone || "" });
    }
    if (path === "/driver/messages" && method === "GET") {
      const lang = MSG_LANGS.includes(clean(url.searchParams.get("lang"), 5)) ? clean(url.searchParams.get("lang"), 5) : (trip.driver.lang || "en");
      const msgs = await listFor(trip, "driver", lang, +url.searchParams.get("since") || 0);
      return json(200, { ok: true, messages: msgs, lang, ended: !!trip.end });
    }
    if (trip.end) return json(410, { error: "The owner has ended this trip.", ended: true });
    if (path === "/driver/messages" && method === "POST") {
      const text = clean(body.text, 500);
      if (!text) return json(400, { error: "Write a message first." });
      const lang = MSG_LANGS.includes(body.lang) ? body.lang : detectLang(text);
      if (MSG_LANGS.includes(lang)) trip.driver.lang = trip.driver.lang || lang;
      const m = await addMessage(trip, "driver", text, lang, clean(body.quick, 30));
      trip.driver.last_msg = now(); await set("trip/" + trip.id, trip);
      // show it in the owner's Alerts too, so a reply is noticed even when the trip page is closed
      const ak = "alert/" + trip.owner; const al = (await get(ak)) || [];
      al.push({ t: Math.floor(now() / 1000), kind: "message", level: "info", text: `${trip.driver.name || "Driver"}: ${(m.tr?.en || text).slice(0, 140)}`, trip: trip.id, name: trip.name, id: rand(5), read: false });
      await set(ak, al.slice(-1000));
      return json(200, { ok: true, message: msgOut({ ...m, shown: m.text, translated: false }) });
    }
    if (path === "/driver/profile" && method === "POST") {
      if (body.name != null) trip.driver.name = clean(body.name, 60);
      if (body.phone != null) trip.driver.phone = clean(body.phone, 20).replace(/[^0-9+ ]/g, "");
      if (MSG_LANGS.includes(body.lang)) trip.driver.lang = body.lang;
      await set("trip/" + trip.id, trip);
      return json(200, { ok: true, name: trip.driver.name, phone: trip.driver.phone, lang: trip.driver.lang || "en" });
    }
    if (path === "/driver/gps" && method === "POST") {
      const n = await addGps(trip, body.points);
      trip.driver.last_gps = now(); await set("trip/" + trip.id, trip);
      return json(200, { ok: true, points: n });
    }
    if ((m = path.match(/^\/driver\/upload\/([0-9a-f]{12})$/)) && method === "POST") {
      if (!(trip.devices || []).includes(m[1])) return json(403, { error: "That berry is not on this trip." });
      const dev = await get("dev/" + m[1]);
      if (!dev) return json(404, { error: "Berry not found." });
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 20000) : [];
      const res = await storeRows(dev, rows, "driver-bluetooth");
      dev.rows = (dev.rows || 0) + res.added; if (res.last) dev.last = res.last;
      if (body.fw) dev.fw = clean(body.fw, 20); if (body.bat != null) dev.battery = Math.round(+body.bat);
      dev.last_seen = now();
      const alerts = await checkAlerts(dev, rows);
      await set("dev/" + dev.id, dev);
      return json(200, { ok: true, accepted: res.added, alerts });
    }
    if (path === "/driver/ble" && method === "POST") {
      const id = clean(body.device_id, 12);
      if (!(trip.devices || []).includes(id)) return json(403, { error: "That berry is not on this trip." });
      const dev = await get("dev/" + id); if (!dev) return json(404, { error: "Berry not found." });
      dev.driver_ble = { connected: !!body.connected, t: now(), rssi: body.rssi ?? null };
      if (body.bat != null) dev.battery = Math.round(+body.bat);
      await set("dev/" + id, dev);
      return json(200, { ok: true });
    }
    if (path === "/driver/leave" && method === "POST") {
      trip.driver.token_hash = null; trip.driver.left = now(); await set("trip/" + trip.id, trip);
      await del("drv/" + await sha256(tok));
      return json(200, { ok: true });
    }
    return json(404, { error: "Not found" });
  }

  /* ---- admin ---- */
  if (path.startsWith("/admin/")) return adminRoute(req, url, path, method, body);

  /* ---- signed-in app ---- */
  const s = await sessionFor(req, "user");
  if (!s) return json(401, { error: "Please sign in again.", signin: true });
  const me = s.acct;
  const email = me.email;

  if (path === "/me" && method === "GET") {
    const slots = await kitSlots(me);
    const devs = await devicesOf(email);
    const rel = await releases();
    return json(200, { ok: true, account: publicAcct(me), slots, paired: devs.length,
                       notice: rel.notice || null, admin: !!(await isAdmin(email)) });
  }
  if (path === "/me" && method === "POST") {
    for (const f of ["name", "org", "role", "phone"]) if (body[f] != null) me[f] = clean(body[f], 120);
    if (body.settings && typeof body.settings === "object") {
      me.settings = { ...(me.settings || {}),
        alert_email: body.settings.alert_email !== undefined ? !!body.settings.alert_email : me.settings?.alert_email,
        weekly_email: body.settings.weekly_email !== undefined ? !!body.settings.weekly_email : me.settings?.weekly_email,
        units: body.settings.units === "imperial" ? "imperial" : "metric" };
    }
    await set("acct/" + email, me);
    return json(200, { ok: true, account: publicAcct(me) });
  }
  if (path === "/signout" && method === "POST") { await del("sess/" + s.tokHash); return json(200, { ok: true }); }
  if (path === "/sessions" && method === "GET") {
    const out = [];
    for (const k of await list("sess/")) { const x = await get(k); if (x && x.email === email && x.kind === "user" && x.expires > now())
      out.push({ id: k.slice(5, 17), client: x.client, ua: x.ua, issued: x.issued, current: k === "sess/" + s.tokHash }); }
    return json(200, { ok: true, sessions: out });
  }
  if (path === "/sessions/signout-others" && method === "POST") {
    let n = 0;
    for (const k of await list("sess/")) { const x = await get(k); if (x && x.email === email && k !== "sess/" + s.tokHash) { await del(k); n++; } }
    return json(200, { ok: true, signed_out: n });
  }

  if (path === "/kit/activate" && method === "POST") {
    const code = clean(body.code, 40).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 8) return json(400, { error: "Enter the activation code from inside the kit box." });
    const h = await sha256("btkit:" + code);
    const kit = await get("kit/" + h);
    if (!kit || kit.revoked) return json(404, { error: "That code is not valid. Check the card in the kit box." });
    if (kit.owner && kit.owner !== email) return json(409, { error: "This kit is already activated on another account." });
    if (!kit.owner) { kit.owner = email; kit.activated = now(); await set("kit/" + h, kit); await audit(email, "kit activated", kit.label || h.slice(0, 8)); }
    me.kits = Array.from(new Set([...(me.kits || []), h]));
    await set("acct/" + email, me);
    return json(200, { ok: true, slots: await kitSlots(me), kit: { label: kit.label, slots: kit.slots } });
  }

  if (path === "/devices" && method === "GET") {
    return json(200, { ok: true, devices: (await devicesOf(email)).map(publicDev), slots: await kitSlots(me) });
  }
  if (path === "/devices/pair" && method === "POST") {
    const id = clean(body.device_id, 20).toLowerCase().replace(/[^0-9a-f]/g, "");
    const tok = clean(body.token, 80);
    if (id.length !== 12 || tok.length < 16) return json(400, { error: "Could not read the berry's ID. Hold BOOT for 2 s and try again." });
    const slots = await kitSlots(me);
    if (!slots) return json(403, { error: "Activate your kit first (Account → Activate kit).", needs_activation: true });
    const mine = await devicesOf(email);
    let dev = await get("dev/" + id);
    if (dev && dev.owner && dev.owner !== email) return json(409, { error: "This berry belongs to another account. Ask its owner to remove it first." });
    if (!dev || !dev.owner) { if (mine.length >= slots) return json(403, { error: `Your kit allows ${slots} berries. Remove one first.` }); }
    dev = { ...(dev || {}), id, owner: email, name: clean(body.name, 40) || dev?.name || ("Berry " + id.slice(-4).toUpperCase()),
            token_hash: await sha256(tok), paired_at: now(), fw: clean(body.fw, 20) || dev?.fw || "", hw: clean(body.hw, 20) || "bt-c3",
            config: dev?.config || {}, cfg_ver: dev?.cfg_ver || 1 };
    await set("dev/" + id, dev);
    await audit(email, "berry paired", id);
    return json(200, { ok: true, device: publicDev(dev) });
  }

  if (path === "/devices/pair-code" && method === "POST") {
    const code = clean(body.code, 10).replace(/\D/g, "");
    const c = code.length === 6 ? await get("claim/" + code) : null;
    if (!c || now() - c.t > 20 * 60 * 1000) return json(404, { error: "That code isn't valid (yet). Make sure the berry has connected to the hotspot — the setup page says \"Connected\" — and try again. Codes last 20 minutes." });
    const slots = await kitSlots(me);
    if (!slots) return json(403, { error: "Activate your kit first (Account → Activate kit).", needs_activation: true });
    const mine = await devicesOf(email);
    let dev = await get("dev/" + c.id);
    if (dev && dev.owner && dev.owner !== email) return json(409, { error: "This berry belongs to another account. Ask its owner to remove it first." });
    if ((!dev || !dev.owner) && mine.length >= slots) return json(403, { error: `Your kit allows ${slots} berries. Remove one first.` });
    dev = { ...(dev || {}), id: c.id, owner: email, name: clean(body.name, 40) || dev?.name || ("Berry " + c.id.slice(-4).toUpperCase()),
            token_hash: c.token_hash, paired_at: now(), fw: c.fw || dev?.fw || "", hw: c.hw || "bt-c3", config: dev?.config || {}, cfg_ver: dev?.cfg_ver || 1 };
    await set("dev/" + c.id, dev); await del("claim/" + code);
    await audit(email, "berry paired (Wi-Fi code)", c.id);
    return json(200, { ok: true, device: publicDev(dev) });
  }
  if ((m = path.match(/^\/devices\/([0-9a-f]{12})(\/.*)?$/))) {
    const id = m[1], sub = m[2] || "";
    const dev = await get("dev/" + id);
    if (!dev || dev.owner !== email) return json(404, { error: "Berry not found on your account." });
    if (!sub && method === "GET") return json(200, { ok: true, device: publicDev(dev) });
    if (!sub && method === "POST") {
      if (body.name) dev.name = clean(body.name, 40);
      if (body.channel) dev.channel = body.channel === "beta" ? "beta" : "stable";
      await set("dev/" + id, dev); return json(200, { ok: true, device: publicDev(dev) });
    }
    if (sub === "/config" && method === "POST") {
      const c = { ...DEFAULT_CONFIG, ...(dev.config || {}) };
      for (const [k, v] of Object.entries(body.config || {})) {
        if (!(k in DEFAULT_CONFIG)) continue;
        if (k === "led") c.led = !!v; else if (isFinite(+v)) c[k] = +v;
      }
      c.log_interval_s = Math.min(3600, Math.max(5, Math.round(c.log_interval_s)));
      c.upload_interval_s = Math.min(86400, Math.max(60, Math.round(c.upload_interval_s)));
      dev.config = c; dev.cfg_ver = (dev.cfg_ver || 1) + 1;
      await set("dev/" + id, dev);
      return json(200, { ok: true, device: publicDev(dev), note: "The berry picks this up the next time it reaches the hotspot, or at once over Bluetooth." });
    }
    if (sub === "/readings" && method === "GET") {
      const to = +url.searchParams.get("to") || Math.floor(now() / 1000);
      const from = +url.searchParams.get("from") || to - 86400;
      return json(200, { ok: true, rows: await readRows(id, from, Math.min(to, from + 31 * 86400)),
                         columns: ["t", "g", "temp_c", "squeeze_pct", "battery_pct", "flags"] });
    }
    if (sub === "/upload" && method === "POST") {
      // Logs pulled over Bluetooth by the phone or the Windows app.
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 20000) : [];
      const res = await storeRows(dev, rows, "bluetooth");
      dev.rows = (dev.rows || 0) + res.added; if (res.last) dev.last = res.last;
      if (body.fw) dev.fw = clean(body.fw, 20);
      if (body.bat != null) dev.battery = Math.round(+body.bat);
      dev.last_seen = now();
      const alerts = await checkAlerts(dev, rows);
      await set("dev/" + id, dev);
      return json(200, { ok: true, accepted: res.added, alerts });
    }
    if (sub === "/ota-wifi" && method === "POST") {
      if (body.cancel) { dev.fw_pending = null; await set("dev/" + id, dev); return json(200, { ok: true, device: publicDev(dev) }); }
      const fw = await latestFirmware(dev.channel || "stable", dev.hw || "bt-c3");
      if (!fw) return json(404, { error: "No firmware published yet." });
      if (dev.fw && cmpVer(dev.fw, fw.version) >= 0) return json(400, { error: `This berry already runs ${dev.fw}.` });
      dev.fw_pending = { version: fw.version, url: fw.static ? fw.file : "/api/firmware/file/" + encodeURIComponent(fw.version), sha256: fw.sha256, size: fw.size, requested: now() };
      await set("dev/" + id, dev);
      return json(200, { ok: true, device: publicDev(dev), note: `The berry installs ${fw.version} by itself at its next sync over the hotspot (within 8 minutes).` });
    }
    if (sub === "/firmware-done" && method === "POST") {
      dev.fw = clean(body.version, 20); dev.fw_pending = null; dev.fw_updated = now();
      await set("dev/" + id, dev); await audit(email, "berry firmware updated", id + " → " + dev.fw);
      return json(200, { ok: true, device: publicDev(dev) });
    }
    if (sub === "/unpair" && method === "POST") {
      dev.owner = null; dev.token_hash = null; await set("dev/" + id, dev);
      await audit(email, "berry removed", id);
      return json(200, { ok: true });
    }
  }

  if (path === "/alerts" && method === "GET") {
    const a = ((await get("alert/" + email)) || []).slice(-300).reverse();
    return json(200, { ok: true, alerts: a, unread: a.filter(x => !x.read).length });
  }
  if (path === "/alerts/read" && method === "POST") {
    const a = (await get("alert/" + email)) || [];
    for (const x of a) x.read = true; await set("alert/" + email, a);
    return json(200, { ok: true });
  }

  if (path === "/trips" && method === "GET") {
    const out = [];
    for (const k of await list("trip/")) { const t = await get(k); if (t && t.owner === email) out.push(publicTrip(t)); }
    out.sort((a, b) => b.start - a.start);
    return json(200, { ok: true, trips: out });
  }
  if (path === "/trips" && method === "POST") {
    const mine = new Set((await devicesOf(email)).map(d => d.id));
    const devices = (Array.isArray(body.devices) ? body.devices : []).map(String).filter(d => mine.has(d));
    const id = Date.now().toString(36) + rand(3);
    const t = { id, owner: email, name: clean(body.name, 80) || "Trip " + new Date().toLocaleDateString("en-IN"),
      crop: clean(body.crop, 40) || "Strawberry", from: clean(body.from, 80), to: clean(body.to, 80),
      vehicle: clean(body.vehicle, 40), driver_name: clean(body.driver, 60), notes: clean(body.notes, 500),
      labels: Object.fromEntries(Object.entries(body.labels || {}).filter(([k]) => mine.has(k)).map(([k, v]) => [k, clean(v, 30)])),
      devices, start: +body.start || now(), end: null, points: 0 };
    await set("trip/" + id, t);
    return json(200, { ok: true, trip: publicTrip(t) });
  }
  if ((m = path.match(/^\/trips\/([0-9a-z]+)(\/.*)?$/))) {
    const id = m[1], sub = m[2] || "";
    const t = await get("trip/" + id);
    if (!t || t.owner !== email) return json(404, { error: "Trip not found." });
    if (!sub && method === "GET") return json(200, { ok: true, ...(await tripReport(t)) });
    if (sub === "/gps" && method === "POST") {
      const n = await addGps(t, body.points); await set("trip/" + id, t);
      return json(200, { ok: true, points: n });
    }
    if (sub === "/driver" && method === "POST") {
      if (t.end) return json(400, { error: "This trip has ended." });
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let k = 0; k < 5; k++) {
        code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => A[b % A.length]).join("");
        if (!(await get("dcode/" + code))) break;
      }
      if (t.driver?.code) await del("dcode/" + t.driver.code);
      const prev = t.driver && typeof t.driver === "object" ? t.driver : {};
      t.driver = { ...prev, code, token_hash: null, created: now(), name: clean(body.name, 60) || prev.name || t.driver_name || "" };
      await set("dcode/" + code, { trip: id, t: now() });
      await set("trip/" + id, t);
      return json(200, { ok: true, code, link: "https://berrytwin.netlify.app/driver/?code=" + code,
        message: `BerryTwin trip "${t.name}": install the BerryTwin Driver app, open it and enter code ${code}. Keep your phone hotspot ON for the whole trip.` });
    }
    if (sub === "/messages" && method === "GET") {
      const lang = MSG_LANGS.includes(clean(url.searchParams.get("lang"), 5)) ? clean(url.searchParams.get("lang"), 5) : "en";
      if (t.owner_lang !== lang) { t.owner_lang = lang; await set("trip/" + id, t); }
      const msgs = await listFor(t, "owner", lang, +url.searchParams.get("since") || 0);
      return json(200, { ok: true, messages: msgs, lang,
        driver: t.driver ? { name: t.driver.name || t.driver_name || "", phone: t.driver.phone || "", lang: t.driver.lang || "en", active: !!t.driver.token_hash, joined: t.driver.joined || null } : null });
    }
    if (sub === "/messages" && method === "POST") {
      const text = clean(body.text, 500);
      if (!text) return json(400, { error: "Write a message first." });
      if (t.end) return json(400, { error: "This trip has ended." });
      const m = await addMessage(t, "owner", text, MSG_LANGS.includes(body.lang) ? body.lang : null, null);
      return json(200, { ok: true, message: msgOut({ ...m, shown: m.text, translated: false }), driver_lang: t.driver?.lang || "en" });
    }
    if (sub === "/live" && method === "GET") {
      const gps = (await get("gps/" + id)) || [];
      const devices = [];
      for (const did of t.devices || []) { const d = await get("dev/" + did); if (d) devices.push({ ...driverDev(d), label: (t.labels || {})[did] || "", driver_ble: d.driver_ble || null, last: d.last || null }); }
      return json(200, { ok: true, trip: publicTrip(t), position: gps.length ? gps[gps.length - 1] : null, track_tail: gps.slice(-200),
        driver: t.driver ? { name: t.driver.name || "", phone: t.driver.phone || "", lang: t.driver.lang || "en", joined: t.driver.joined || null, last_gps: t.driver.last_gps || null, active: !!t.driver.token_hash } : null,
        unread_messages: await unreadFor(t.id, "owner"),
        devices, updated: now(), next_update_s: DEFAULT_CONFIG.upload_interval_s });
    }
    if (sub === "/end" && method === "POST") {
      t.end = +body.end || now();
      if (t.driver?.code) { await del("dcode/" + t.driver.code); t.driver.token_hash = null; }
      await set("trip/" + id, t); return json(200, { ok: true, trip: publicTrip(t) });
    }
    if (sub === "/edit" && method === "POST") {
      for (const f of ["name", "crop", "from", "to", "vehicle", "notes"]) if (body[f] != null) t[f] = clean(body[f], f === "notes" ? 500 : 80);
      if (body.driver != null) t.driver_name = clean(body.driver, 60);
      if (body.labels) t.labels = Object.fromEntries(Object.entries(body.labels).map(([k, v]) => [k, clean(v, 30)]));
      await set("trip/" + id, t); return json(200, { ok: true, trip: publicTrip(t) });
    }
    if (sub === "/share" && method === "POST") {
      t.share = body.off ? null : (t.share || rand(10)); await set("trip/" + id, t);
      if (t.share) await set("share/" + t.share, { trip: id });
      return json(200, { ok: true, share: t.share });
    }
    if (sub === "/delete" && method === "POST") { await del("trip/" + id); await del("gps/" + id); return json(200, { ok: true }); }
    if (sub === "/email" && method === "POST") {
      const rep = await tripReport(t);
      const to = isEmail(clean(body.to, 254).toLowerCase()) ? clean(body.to, 254).toLowerCase() : email;
      const rowsHtml = rep.summary.map(x => `<tr><td style="padding:6px;border-bottom:1px solid #f3d3d8">${esc(x.name)}${x.label ? " (" + esc(x.label) + ")" : ""}</td>
<td style="padding:6px;border-bottom:1px solid #f3d3d8;font-weight:700">${x.grade} · ${x.score}</td><td style="padding:6px;border-bottom:1px solid #f3d3d8">${x.bad} hard / ${x.shocks} knocks, peak ${x.peak_g} g</td>
<td style="padding:6px;border-bottom:1px solid #f3d3d8">${x.temp_avg ?? "–"} °C avg, ${x.minutes_warm} min warm</td><td style="padding:6px;border-bottom:1px solid #f3d3d8">${x.squeeze_max}%</td></tr>`).join("");
      await sendMail({ to, replyTo: email, subject: `BerryTwin trip report: ${t.name}`,
        html: mailShell(`Trip report: ${t.name}`, `<p>${esc(t.from || "?")} → ${esc(t.to || "?")} · ${rep.distance_km} km${rep.link_events.filter(e => e.kind === "lost").length ? " · hotspot lost " + rep.link_events.filter(e => e.kind === "lost").length + "×" : ""} · ${new Date(t.start).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
<table cellpadding="0" cellspacing="0" style="width:100%;font-size:13px;border-collapse:collapse"><tr style="background:#fff7f8"><th align="left" style="padding:6px">Berry</th><th align="left" style="padding:6px">Grade</th><th align="left" style="padding:6px">Knocks</th><th align="left" style="padding:6px">Temperature</th><th align="left" style="padding:6px">Squeeze</th></tr>${rowsHtml}</table>
<p style="font-size:12px;color:#8a6b70">${esc(rep.method)}</p>
<p>Open the trip in the BerryTwin app to see the bruise map.${t.share ? ` Or view the <a href="https://berrytwin.netlify.app/app/#/shared/${t.share}">shared report</a>.` : ""}</p>`) });
      return json(200, { ok: true, sent_to: to });
    }
  }
  if (path === "/tickets" && method === "GET") {
    const out = [];
    for (const k of await list("ticket/")) { const x = await get(k); if (x && x.email === email) out.push(x); }
    out.sort((a, b) => b.t - a.t);
    return json(200, { ok: true, tickets: out });
  }
  return json(404, { error: "Not found", path });
}

/* ---------------- admin portal API ---------------- */

async function adminRoute(req, url, path, method, body) {
  const s = await sessionFor(req, "admin");
  if (!s) return json(401, { error: "Admin sign-in needed.", signin: true });
  const role = await isAdmin(s.email);
  if (!role) return json(403, { error: "No longer an administrator." });
  const who = s.email;
  const write = method !== "GET";
  if (write) await audit(who, method + " " + path, JSON.stringify(body).slice(0, 200));

  if (path === "/admin/whoami") return json(200, { ok: true, email: who, role });
  if (path === "/admin/status") {
    const accts = await list("acct/"), devs = await list("dev/"), trips = await list("trip/"), tickets = await list("ticket/");
    let online = 0, paired = 0;
    for (const k of devs) { const d = await get(k); if (d?.owner) paired++; if (d?.last_seen && now() - d.last_seen < 15 * 60 * 1000) online++; }
    let open = 0; for (const k of tickets) { const t = await get(k); if (t?.status === "open") open++; }
    const mails = (await list("mail/")).length;
    return json(200, { ok: true, version: VERSION, users: accts.length, berries: devs.length, paired, online,
      trips: trips.length, tickets_open: open, mails_sent: mails,
      mailer: { configured: !!(env("BREVO_API_KEY") && env("BREVO_SENDER_EMAIL")), sender_set: !!env("BREVO_SENDER_EMAIL"), support_set: !!env("BERRYTWIN_SUPPORT_EMAIL") },
      firmware: await latestFirmware("stable"), releases: await releases() });
  }
  if (path === "/admin/users" && method === "GET") {
    const out = [];
    for (const k of await list("acct/")) { const a = await get(k); if (a) out.push({ ...publicAcct(a), last_seen: a.last_seen, revoked: !!a.revoked, last_client: a.last_client }); }
    const devs = []; for (const k of await list("dev/")) { const d = await get(k); if (d) devs.push(d); }
    for (const u of out) u.berries = devs.filter(d => d.owner === u.email).length;
    out.sort((a, b) => (b.last_seen || 0) - (a.last_seen || 0));
    return json(200, { ok: true, users: out });
  }
  if (path === "/admin/users/revoke" && method === "POST") {
    const e = clean(body.email, 254).toLowerCase();
    const a = await get("acct/" + e); if (!a) return json(404, { error: "No such user." });
    a.revoked = !body.restore; a.revoked_at = body.restore ? null : now(); await set("acct/" + e, a);
    if (a.revoked) for (const k of await list("sess/")) { const x = await get(k); if (x?.email === e) await del(k); }
    return json(200, { ok: true, revoked: a.revoked });
  }
  if (path === "/admin/devices" && method === "GET") {
    const out = [];
    for (const k of await list("dev/")) { const d = await get(k); if (d) out.push({ ...publicDev(d), owner: d.owner, channel: d.channel || "stable" }); }
    out.sort((a, b) => (b.last_seen || 0) - (a.last_seen || 0));
    return json(200, { ok: true, devices: out });
  }
  if (path === "/admin/devices/release" && method === "POST") {
    const id = clean(body.id, 12); const d = await get("dev/" + id);
    if (!d) return json(404, { error: "No such berry." });
    d.owner = null; d.token_hash = null; await set("dev/" + id, d);
    return json(200, { ok: true });
  }
  if (path === "/admin/kits" && method === "GET") {
    const out = [];
    for (const k of await list("kit/")) { const x = await get(k); if (x) out.push({ hash: k.slice(4, 16), label: x.label, slots: x.slots, owner: x.owner || null, created: x.created, activated: x.activated || null, revoked: !!x.revoked }); }
    out.sort((a, b) => b.created - a.created);
    return json(200, { ok: true, kits: out });
  }
  if (path === "/admin/kits" && method === "POST") {
    const n = Math.min(200, Math.max(1, +body.count || 1));
    const slots = Math.min(20, Math.max(1, +body.slots || PAIR_SLOTS_DEFAULT));
    const label = clean(body.label, 40) || "Batch " + new Date().toISOString().slice(0, 10);
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", codes = [];
    for (let i = 0; i < n; i++) {
      const r = crypto.getRandomValues(new Uint8Array(12));
      const c = Array.from(r, b => A[b % A.length]).join("");
      const pretty = "BT-" + c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8, 12);
      const h = await sha256("btkit:" + ("BT" + c));
      await set("kit/" + h, { label: label + " #" + (i + 1), slots, created: now(), by: who });
      codes.push(pretty);
    }
    return json(200, { ok: true, codes, note: "Shown once. Only a hash is stored — save these now." });
  }
  if (path === "/admin/kits/revoke" && method === "POST") {
    const pre = clean(body.hash, 16);
    for (const k of await list("kit/" + pre)) { const x = await get(k); x.revoked = !body.restore; await set(k, x); }
    return json(200, { ok: true });
  }
  if (path === "/admin/firmware" && method === "GET") {
    const fw = [...((await get("fw/index")) || []), ...(await staticFirmware())].sort((a, b) => cmpVer(b.version, a.version));
    return json(200, { ok: true, firmware: fw });
  }
  if (path === "/admin/firmware/upload" && method === "POST") {
    // Raw body = the .bin; details in headers so the 6 MB limit is all firmware.
    const version = clean(url.searchParams.get("version"), 20);
    const channel = url.searchParams.get("channel") === "beta" ? "beta" : "stable";
    const model = clean(url.searchParams.get("model"), 20) || "bt-c3";
    const notes = clean(url.searchParams.get("notes"), 600);
    if (!/^\d+\.\d+\.\d+$/.test(version)) return json(400, { error: "Version must look like 1.2.3" });
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length < 50000 || buf[0] !== 0xE9) return json(400, { error: "This is not an ESP32 app image (.bin should start with 0xE9)." });
    const idx = (await get("fw/index")) || [];
    if (idx.find(f => f.version === version && f.model === model)) return json(409, { error: "That version already exists. Never reuse a version number." });
    const sha = await sha256(buf);
    await db().set("fwbin/" + version, buf);
    idx.push({ version, model, channel, size: buf.length, sha256: sha, notes, published: now(), by: who });
    await set("fw/index", idx);
    return json(200, { ok: true, version, sha256: sha, size: buf.length });
  }
  if (path === "/admin/firmware/edit" && method === "POST") {
    const idx = (await get("fw/index")) || [];
    const f = idx.find(x => x.version === clean(body.version, 20));
    if (!f) return json(404, { error: "No such version." });
    if (body.channel) f.channel = body.channel === "beta" ? "beta" : "stable";
    if (body.withdrawn != null) f.withdrawn = !!body.withdrawn;
    if (body.notes != null) f.notes = clean(body.notes, 600);
    await set("fw/index", idx); return json(200, { ok: true, firmware: f });
  }
  if (path === "/admin/releases" && method === "POST") {
    const cur = { ...RELEASE_DEFAULT, ...((await get("sys/releases")) || {}) };
    for (const p of ["desktop", "mac", "android", "ios", "driver_android", "driver_ios", "web"]) {
      if (!body[p]) continue;
      const x = { ...cur[p] };
      for (const f of ["version", "min", "url", "sha256", "notes"]) if (body[p][f] != null) x[f] = clean(body[p][f], f === "notes" ? 600 : 400);
      cur[p] = x;
    }
    if (body.notice !== undefined) cur.notice = body.notice && body.notice.text
      ? { text: clean(body.notice.text, 300), level: ["info", "warn", "bad"].includes(body.notice.level) ? body.notice.level : "info", t: now() } : null;
    await set("sys/releases", cur);
    return json(200, { ok: true, releases: cur });
  }
  if (path === "/admin/mailcheck" && method === "POST") {
    const out = { configured: !!(env("BREVO_API_KEY") && env("BREVO_SENDER_EMAIL")) };
    if (out.configured) {
      try {
        const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env("BREVO_API_KEY"), accept: "application/json" } });
        const a = await r.json().catch(() => ({}));
        out.account = r.ok ? { ok: true, plan: (a.plan || []).map(p => p.type + (p.credits != null ? " (" + p.credits + " credits)" : "")).join(", ") }
                           : { ok: false, error: a.message || "HTTP " + r.status };
        const r2 = await fetch("https://api.brevo.com/v3/senders", { headers: { "api-key": env("BREVO_API_KEY"), accept: "application/json" } });
        const sd = await r2.json().catch(() => ({}));
        const from = env("BREVO_SENDER_EMAIL").toLowerCase();
        const match = (sd.senders || []).find(x => (x.email || "").toLowerCase() === from);
        out.sender = r2.ok ? { found: !!match, active: match ? !!match.active : false } : { error: sd.message || "HTTP " + r2.status };
      } catch (e) { out.account = { ok: false, error: e.message }; }
      if (body.send) {
        try { await sendMail({ to: who, subject: "BerryTwin mail test", html: mailShell("Mail test", "<p>If you can read this, BerryTwin email works.</p>") }); out.test = { ok: true, to: who }; }
        catch (e) { out.test = { ok: false, error: e.message }; }
      }
    }
    return json(200, { ok: true, ...out });
  }
  if (path === "/admin/broadcast" && method === "POST") {
    const subject = clean(body.subject, 150), text = clean(body.text, 5000);
    if (!subject || text.length < 5) return json(400, { error: "Add a subject and a message." });
    const to = [];
    for (const k of await list("acct/")) { const a = await get(k); if (a && !a.revoked) to.push(a.email); }
    if (body.test) to.splice(0, to.length, who);
    let sent = 0, failed = [];
    for (const e of to) {
      try { await sendMail({ to: e, subject, replyTo: env("BERRYTWIN_SUPPORT_EMAIL") || undefined,
        html: mailShell(subject, `<div style="white-space:pre-wrap">${esc(text)}</div>`) }); sent++; }
      catch (err) { failed.push(e + ": " + err.message); if (failed.length > 3) break; }
    }
    return json(200, { ok: true, sent, failed, total: to.length });
  }
  if (path === "/admin/products" && method === "GET") return json(200, { ok: true, products: await products() });
  if (path === "/admin/products" && method === "POST") {
    const list = (Array.isArray(body.products) ? body.products : []).slice(0, 30).map((p, i) => ({
      id: clean(p.id, 24).toLowerCase().replace(/[^a-z0-9-]/g, "") || "kit" + (i + 1), name: clean(p.name, 60) || "Kit",
      berries: Math.min(100, Math.max(1, parseInt(p.berries) || 1)), price: Math.max(0, Math.round(+p.price || 0)), mrp: Math.max(0, Math.round(+p.mrp || 0)),
      active: p.active !== false, badge: clean(p.badge, 24), blurb: clean(p.blurb, 240),
      features: (Array.isArray(p.features) ? p.features : String(p.features || "").split("\n")).map(f => clean(f, 100)).filter(Boolean).slice(0, 8) }));
    if (!list.length) return json(400, { error: "Keep at least one product." });
    if (new Set(list.map(p => p.id)).size !== list.length) return json(400, { error: "Two products have the same ID." });
    await set("sys/products", list); await audit(who, "shop.products", list.map(p => `${p.id} ${inr(p.price)}`).join(", "));
    return json(200, { ok: true, products: list });
  }
  if (path === "/admin/orders" && method === "GET") {
    const out = []; for (const k of await list("order/")) { const x = await get(k); if (x) out.push(x); }
    out.sort((a, b) => b.t - a.t); return json(200, { ok: true, orders: out });
  }
  if (path === "/admin/orders/update" && method === "POST") {
    const o = await get("order/" + clean(body.id, 16)); if (!o) return json(404, { error: "No such order." });
    const status = ORDER_STATUS.includes(body.status) ? body.status : o.status;
    const note = clean(body.note, 1000), publicNote = clean(body.public_note, 600);
    o.status = status; o.history = [...(o.history || []), { t: now(), status, by: who, note, public_note: publicNote }];
    if (body.admin_note != null) o.admin_note = clean(body.admin_note, 2000);
    let kit = null;
    if ((status === "paid" || status === "shipped") && !o.kit_sent) {
      const slots = o.items.reduce((t, i) => t + i.berries * i.qty, 0);
      kit = await newKit(`Order ${o.id}: ${o.name}`, slots, who);
      o.kit_sent = now(); o.kit_hint = kit.slice(0, 7) + "-…";
    }
    await set("order/" + o.id, o); await audit(who, "shop.order." + status, o.id);
    let mailed = false;
    const steps = { confirmed: "Your order is confirmed", paid: "Payment received — here is your kit code", shipped: "Your kit is on its way", delivered: "Delivered — happy tracking!", cancelled: "Your order was cancelled" };
    if (body.notify !== false && steps[status]) {
      try { await sendMail({ to: o.email, subject: `BerryTwin order ${o.id}: ${steps[status]}`,
        html: mailShell(steps[status], `<p>Hi ${esc(o.name.split(" ")[0])},</p>${publicNote ? `<p style="white-space:pre-wrap">${esc(publicNote)}</p>` : ""}${orderTable(o)}
${kit ? `<p>Your kit code gives you <b>${o.items.reduce((t, i) => t + i.berries * i.qty, 0)} berry slots</b> and access to all the BerryTwin apps:</p><p style="font:600 20px ui-monospace,Menlo,Consolas,monospace;letter-spacing:3px;color:${MAIL_BRAND.accent}">${kit}</p><ol><li>Download the app: <a href="https://berrytwin.netlify.app/download/">berrytwin.netlify.app/download</a></li><li>Sign in with this email.</li><li>Account → Kit → enter the code → Activate.</li><li>Pair each berry and start your first trip.</li></ol>` : ""}
<p>Order status: <a href="https://berrytwin.netlify.app/pages/shop/?order=${o.id}">berrytwin.netlify.app/pages/shop</a></p>`) }); mailed = true; } catch {}
    }
    return json(200, { ok: true, order: o, kit_code: kit, mailed });
  }
  if (path === "/admin/tickets" && method === "GET") {
    const out = []; for (const k of await list("ticket/")) { const x = await get(k); if (x) out.push(x); }
    out.sort((a, b) => b.t - a.t); return json(200, { ok: true, tickets: out });
  }
  if (path === "/admin/tickets/reply" && method === "POST") {
    const t = await get("ticket/" + clean(body.id, 20)); if (!t) return json(404, { error: "No such ticket." });
    const text = clean(body.text, 5000);
    if (text) {
      await sendMail({ to: t.email, replyTo: env("BERRYTWIN_SUPPORT_EMAIL") || undefined, subject: `Re: [BerryTwin ${t.id}] ${t.topic}`,
        html: mailShell("Reply from BerryTwin support", `<div style="white-space:pre-wrap">${esc(text)}</div><hr style="border:0;border-top:1px solid #f3d3d8"><p style="color:#8a6b70;font-size:12px">Your message:</p><div style="white-space:pre-wrap;color:#8a6b70;font-size:12px">${esc(t.message)}</div>`) });
      t.replies.push({ t: now(), by: who, text });
    }
    if (body.status) t.status = body.status === "closed" ? "closed" : "open";
    await set("ticket/" + t.id, t); return json(200, { ok: true, ticket: t });
  }
  if (path === "/admin/audit" && method === "GET") {
    const keys = (await list("audit/")).sort().slice(-300).reverse();
    const out = []; for (const k of keys) { const x = await get(k); if (x) out.push(x); }
    return json(200, { ok: true, audit: out });
  }
  if (path === "/admin/admins") {
    if (method === "GET") return json(200, { ok: true, owner_is_you: role === "owner", admins: (await get("sys/admins")) || [] });
    if (role !== "owner") return json(403, { error: "Only the owner can change administrators." });
    const e = clean(body.email, 254).toLowerCase(); if (!isEmail(e)) return json(400, { error: "Invalid email." });
    let a = (await get("sys/admins")) || [];
    a = a.filter(x => x.email !== e);
    if (!body.remove) a.push({ email: e, role: "admin", added: now(), by: who });
    await set("sys/admins", a); return json(200, { ok: true, admins: a });
  }

  /* Invites: email someone to use the BerryTwin app (optionally with a fresh kit code),
     or to help run the admin portal (owner only). */
  if (path === "/admin/invites" && method === "GET") {
    const out = []; for (const k of await list("invite/")) { const x = await get(k); if (x) out.push(x); }
    out.sort((a, b) => b.t - a.t); return json(200, { ok: true, invites: out, owner: role === "owner" });
  }
  if (path === "/admin/invites" && method === "POST") {
    const email = clean(body.email, 254).toLowerCase(), name = clean(body.name, 80);
    const kind = body.kind === "admin" ? "admin" : body.kind === "both" ? "both" : "app";
    const note = clean(body.message, 1500);
    if (!isEmail(email)) return json(400, { error: "Enter a valid email address." });
    if (kind !== "app" && role !== "owner") return json(403, { error: "Only the owner can invite administrators." });
    let kitCode = null;
    if (kind !== "admin" && body.kit) {
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const c = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => A[b % A.length]).join("");
      kitCode = "BT-" + c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8, 12);
      await set("kit/" + await sha256("btkit:BT" + c), { label: "Invite: " + email, slots: Math.min(20, Math.max(1, +body.slots || PAIR_SLOTS_DEFAULT)), created: now(), by: who });
    }
    if (kind !== "app") {
      let a = (await get("sys/admins")) || [];
      if (!a.find(x => x.email === email)) a.push({ email, role: "admin", added: now(), by: who, invited: true });
      await set("sys/admins", a);
    }
    const first = name ? esc(name.split(" ")[0]) : "there";
    const appPart = kind !== "admin" ? `<p><b>Get the BerryTwin app</b> for Windows, Mac, Android or iPhone, then sign in with this email address (${esc(email)}) — we'll email you a 6-digit code each time.</p>
<p>${mailButton("https://berrytwin.netlify.app/download/", "Download BerryTwin", "primary")}</p>
${kitCode ? `<p>Your kit activation code (Account → Activate kit):</p><p style="font:600 20px ui-monospace,Menlo,Consolas,monospace;letter-spacing:3px;color:${MAIL_BRAND.accent}">${kitCode}</p>` : ""}
<p>New to BerryTwin? <a href="https://berrytwin.netlify.app/app/">Try the live simulation</a> or watch the <a href="https://berrytwin.netlify.app/media/berry-setup.mp4">setup video</a>.</p>` : "";
    const adminPart = kind !== "app" ? `<p><b>You've been made a BerryTwin administrator.</b> Open the admin portal and sign in with this email address (${esc(email)}):</p>
<p>${mailButton("https://berrytwin.netlify.app/admin/", "Open the admin portal", "secondary")}</p>` : "";
    try {
      await sendMail({ to: email, replyTo: who, subject: kind === "app" ? "You're invited to BerryTwin" : kind === "admin" ? "You're invited to the BerryTwin admin portal" : "You're invited to BerryTwin and its admin portal",
        html: mailShell("You're invited to BerryTwin", `<p>Hi ${first},</p><p>${esc(who)} invited you to BerryTwin — fruit-shaped loggers that show where produce gets knocked, squeezed or warmed on the way to market.</p>
${note ? `${mailQuote(esc(note))}` : ""}${appPart}${adminPart}`) });
    } catch (e) { return json(502, { error: "Could not send the invite: " + e.message }); }
    const id = Date.now().toString(36) + rand(3);
    const rec = { id, email, name, kind, kit: kitCode ? kitCode.slice(0, 7) + "-…" : null, t: now(), by: who, sends: 1 };
    await set("invite/" + id, rec);
    return json(200, { ok: true, invite: rec, kit_code: kitCode });
  }
  if (path === "/admin/invites/resend" && method === "POST") {
    const x = await get("invite/" + clean(body.id, 20)); if (!x) return json(404, { error: "No such invite." });
    try { await sendMail({ to: x.email, replyTo: who, subject: "Reminder: you're invited to BerryTwin",
      html: mailShell("A reminder from BerryTwin", `<p>Hi ${esc(x.name ? x.name.split(" ")[0] : "there")},</p><p>Just a reminder that ${esc(x.by)} invited you to BerryTwin.</p>
${x.kind !== "admin" ? `<p><a href="https://berrytwin.netlify.app/download/">Download the BerryTwin app</a> and sign in with ${esc(x.email)}.</p>` : ""}
${x.kind !== "app" ? `<p><a href="https://berrytwin.netlify.app/admin/">Open the admin portal</a> and sign in with ${esc(x.email)}.</p>` : ""}`) }); }
    catch (e) { return json(502, { error: "Could not send: " + e.message }); }
    x.sends = (x.sends || 1) + 1; x.last = now(); await set("invite/" + x.id, x);
    return json(200, { ok: true, invite: x });
  }
  if (path === "/admin/invites/delete" && method === "POST") { await del("invite/" + clean(body.id, 20)); return json(200, { ok: true }); }
  if (path === "/admin/signout" && method === "POST") { await del("sess/" + s.tokHash); return json(200, { ok: true }); }
  return json(404, { error: "Not found", path });
}

// The route is declared by the loader (api.mjs), which runs this file.
export const LOADER_COMPAT = 1;
