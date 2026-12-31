/* BerryTwin website simulation.
   The website only shows a simulation; real berries, trips and accounts live in the
   downloaded apps. This module stands in for /api with made-up data generated from the
   clock, so the live trip keeps moving (the truck advances, berries "sync" every
   8 minutes, the hotspot drops twice). Nothing here talks to the real server, except the
   public firmware/app-version lookups. */

const MIN = 60;
const START_LIVE = () => Math.floor(Date.now() / 1000 / 3600) * 3600 - 2 * 3600 - 17 * MIN; // ~2h17–3h17 ago, stable within the hour
const ROUTE = [ // Mahabaleshwar → Ahmedabad (rough road points)
  [17.9237, 73.6586], [18.05, 73.80], [18.35, 73.86], [18.52, 73.86], [18.75, 73.42], [19.07, 73.02],
  [19.30, 72.95], [19.60, 72.90], [20.10, 72.92], [20.60, 72.93], [21.17, 72.83], [21.70, 72.98],
  [22.30, 73.18], [22.70, 72.86], [23.02, 72.57]];
const KMH = 48;

/* deterministic pseudo-random from an integer */
function rnd(n) { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }
function hav(a, b, c, d) { const R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const legs = []; let total = 0;
for (let i = 1; i < ROUTE.length; i++) { const k = hav(...ROUTE[i - 1], ...ROUTE[i]) * 1.25; legs.push([total, k]); total += k; }
function posAt(km) {
  km = Math.max(0, Math.min(total, km));
  for (let i = 0; i < legs.length; i++) { const [s, k] = legs[i]; if (km <= s + k) { const f = (km - s) / k;
    return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * f, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * f]; } }
  return ROUTE[ROUTE.length - 1];
}

const BERRIES = [
  { id: "a1b2c3d4e5f6", name: "Top crate", label: "top crate, plain punnet", fw: "2.1.0", seed: 11, soft: 1 },
  { id: "0a0b0c0d0e0f", name: "Foam liner", label: "bottom crate, foam liner", fw: "2.1.0", seed: 23, soft: 0.45 }
];
const CONFIG = { log_interval_s: 60, upload_interval_s: 480, shock_warn_g: 3, shock_bad_g: 6, temp_lo_c: 0, temp_hi_c: 10, squeeze_warn: 40, squeeze_bad: 70, led: true };

/* A trip: start time, duration (h), hotspot outages (minutes after start, length) */
function trips() {
  const now = Math.floor(Date.now() / 1000), live = START_LIVE();
  return [
    { id: "simlive", name: "Mahabaleshwar → Ahmedabad", from: "Mahabaleshwar", to: "APMC Ahmedabad", crop: "Strawberry",
      vehicle: "MH11 AB 2231 · open pickup", driver_name: "Sunil (simulated)", start: live, end: null, hours: 14,
      outages: [[41, 23], [128, 18]], notes: "Simulated A/B trial: plain punnet on top vs foam liner at the bottom." },
    { id: "simpast1", name: "Panchgani → Pune market", from: "Panchgani", to: "Pune", crop: "Strawberry", vehicle: "Tempo",
      driver_name: "Ramesh (simulated)", start: live - 3 * 86400, end: live - 3 * 86400 + 4 * 3600, hours: 4, outages: [[95, 12]], notes: "" },
    { id: "simpast2", name: "Mahabaleshwar → Mumbai", from: "Mahabaleshwar", to: "Vashi APMC", crop: "Strawberry", vehicle: "Reefer van",
      driver_name: "Imran (simulated)", start: live - 6 * 86400, end: live - 6 * 86400 + 6 * 3600, hours: 6, outages: [], notes: "Cold van: compare temperatures." }
  ].map(t => ({ ...t, now }));
}
const tripEnd = t => t.end || Math.min(t.now, t.start + t.hours * 3600);
const lostAt = (t, sec) => t.outages.some(([m, len]) => sec >= t.start + m * MIN && sec < t.start + (m + len) * MIN);

function gpsOf(t) {
  const out = [], end = tripEnd(t), scale = total / (t.hours * KMH);
  for (let s = t.start, i = 0; s <= end; s += 60, i++) {
    const hrs = (s - t.start) / 3600;
    const stop = Math.floor(hrs * 2) % 7 === 3 && (hrs * 2) % 1 < 0.15;          // short stops
    const speed = stop ? 0 : Math.max(8, KMH + 18 * Math.sin(i / 23) + 10 * (rnd(i + 7) - .5));
    const [lat, lon] = posAt(hrs * KMH * scale * (t.id === "simlive" ? 1 : 0.35));
    out.push([s, +(lat + (rnd(i) - .5) * 0.002).toFixed(6), +(lon + (rnd(i + 99) - .5) * 0.002).toFixed(6), +speed.toFixed(0), 6]);
  }
  return out;
}
function rowsOf(t, b) {
  const out = [], end = tripEnd(t);
  let wasLost = false;
  for (let s = t.start, i = 0; s <= end; s += 60, i++) {
    const r = rnd(i * 31 + b.seed + t.start % 997);
    let g = Math.abs(rnd(i + b.seed) * 0.6);
    if (r > 0.985) g = (5.5 + rnd(i + 3) * 2.5) * b.soft; else if (r > 0.955) g = (3 + rnd(i + 5) * 1.6) * b.soft;
    const cold = t.vehicle.includes("Reefer");
    const temp = (cold ? 4.2 : 6) + (s - t.start) / 3600 * (cold ? 0.05 : 0.45) + Math.sin(i / 40) * 0.6 + (b.soft < 1 ? -0.6 : 0);
    const sq = Math.round((b.soft < 1 ? 8 : 14) + rnd(i + 17) * 8 + (r > 0.997 ? 55 : 0));
    const lost = lostAt(t, s);
    let flags = 0;
    if (lost && !wasLost) flags = 4; if (!lost && wasLost) flags = 8; wasLost = lost;
    out.push([s, +g.toFixed(2), +temp.toFixed(2), sq, null, flags]);
  }
  // The cloud only has what was synced: during a live trip, rows after the last 8-minute sync aren't up yet.
  if (!t.end) { const lastSync = lastSyncOf(t); return out.filter(r => r[0] <= lastSync); }
  return out;
}
function lastSyncOf(t) {
  let s = Math.floor((tripEnd(t) - t.start) / 480) * 480 + t.start;
  while (s > t.start && lostAt(t, s)) s -= 480;
  return s;
}

function report(t) {
  const gps = gpsOf(t);
  const near = s => { let best = null, bd = 1e9; for (const p of gps) { const d = Math.abs(p[0] - s); if (d < bd) { bd = d; best = p; } if (p[0] > s + 600) break; } return bd <= 300 ? best : null; };
  const devs = BERRIES.map(b => ({ id: b.id, name: b.name, label: b.label, rows: rowsOf(t, b) }));
  const events = [], summary = [], link = [];
  for (const d of devs) {
    let shocks = 0, bad = 0, peak = 0, tsum = 0, tn = 0, tmax = -99, tmin = 99, sqmax = 0, warm = 0, lostN = 0, off = 0, la = null;
    for (const [s, g, temp, sq, , fl] of d.rows) {
      peak = Math.max(peak, g);
      if (g >= 3) { shocks++; if (g >= 6) bad++; const p = near(s); events.push({ t: s, device: d.id, name: d.name, kind: "shock", g, level: g >= 6 ? "bad" : "warn", lat: p?.[1] ?? null, lon: p?.[2] ?? null, speed: p?.[3] ?? null }); }
      if (sq >= 40) { const p = near(s); events.push({ t: s, device: d.id, name: d.name, kind: "squeeze", sq, level: sq >= 70 ? "bad" : "warn", lat: p?.[1] ?? null, lon: p?.[2] ?? null }); }
      sqmax = Math.max(sqmax, sq); tsum += temp; tn++; tmax = Math.max(tmax, temp); tmin = Math.min(tmin, temp); if (temp > 10) warm++;
      if (fl & 4) { la = s; lostN++; const p = near(s); link.push({ t: s, device: d.id, name: d.name, kind: "lost", src: "berry", lat: p?.[1] ?? null, lon: p?.[2] ?? null }); }
      if ((fl & 8) && la) { const m = Math.round((s - la) / 60); off += m; const p = near(s); link.push({ t: s, device: d.id, name: d.name, kind: "back", src: "berry", minutes: m, lat: p?.[1] ?? null, lon: p?.[2] ?? null }); la = null; }
    }
    if (!t.end && lostAt(t, t.now)) { const o = t.outages.find(([m, len]) => t.now >= t.start + m * MIN && t.now < t.start + (m + len) * MIN);
      const s = t.start + o[0] * MIN, p = near(s); if (!link.some(e => e.device === d.id && e.t === s)) { lostN++; link.push({ t: s, device: d.id, name: d.name, kind: "lost", src: "server", lat: p?.[1] ?? null, lon: p?.[2] ?? null }); } off += Math.round((t.now - s) / 60); }
    const score = Math.max(0, Math.round(100 - bad * 12 - (shocks - bad) * 3 - warm * 0.5 - (sqmax >= 70 ? 20 : sqmax >= 40 ? 8 : 0)));
    summary.push({ id: d.id, name: d.name, label: d.label, rows: d.rows.length, shocks, bad, peak_g: +peak.toFixed(2), temp_avg: tn ? +(tsum / tn).toFixed(1) : null,
      temp_max: tn ? +tmax.toFixed(1) : null, temp_min: tn ? +tmin.toFixed(1) : null, minutes_warm: warm, squeeze_max: sqmax, score,
      grade: score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D", lost_count: lostN, offline_minutes: off });
  }
  let km = 0; for (let i = 1; i < gps.length; i++) km += hav(gps[i - 1][1], gps[i - 1][2], gps[i][1], gps[i][2]);
  events.sort((a, b) => a.t - b.t); link.sort((a, b) => a.t - b.t);
  return { ok: true, trip: pubTrip(t), gps, devices: devs, events, summary, link_events: link, distance_km: +km.toFixed(1),
    method: "Simulated data. Score = 100 − 12 per hard knock − 3 per knock − 0.5 per warm minute − squeeze penalty." };
}
function pubTrip(t) {
  return { id: t.id, name: t.name, crop: t.crop, from: t.from, to: t.to, vehicle: t.vehicle, driver_name: t.driver_name, devices: BERRIES.map(b => b.id),
    labels: Object.fromEntries(BERRIES.map(b => [b.id, b.label])), start: t.start * 1000, end: t.end ? t.end * 1000 : null,
    status: t.end ? "done" : "live", notes: t.notes, points: gpsOf(t).length, share: null,
    driver: t.end ? null : { name: "Sunil (simulated)", phone: "", joined: t.start * 1000, last_gps: Date.now() - 40000, code: "DEMO42" } };
}
function devNow(b) {
  const t = trips()[0], rows = rowsOf(t, b), last = rows[rows.length - 1], lost = lostAt(t, t.now);
  return { id: b.id, name: b.name, fw: b.fw, hw: "bt-c3", battery: null, last_seen: lastSyncOf(t) * 1000, online: !lost, rssi: -58,
    paired_at: (t.start - 7 * 86400) * 1000, config: CONFIG, cfg_ver: 3, rows: 1200 + rows.length, last, fw_pending: null,
    link: lost ? "lost" : "ok", last_upload: lastSyncOf(t) * 1000, lost_since: lost ? (t.start + t.outages.find(([m, len]) => t.now >= t.start + m * MIN && t.now < t.start + (m + len) * MIN)[0] * MIN) * 1000 : null,
    driver_ble: { connected: true, t: Date.now() - 60000 } };
}
function alerts() {
  const out = [];
  for (const t of trips()) { const r = report(t); for (const e of r.events.filter(e => e.level === "bad").slice(-6)) out.push({ t: e.t, kind: e.kind, level: e.level, value: e.g || e.sq, text: e.kind === "shock" ? `Hard knock ${e.g} g` : `Crushed: ${e.sq}% squeeze`, device: e.device, name: e.name, id: e.device + e.t, read: t.end != null }); }
  return out.sort((a, b) => b.t - a.t);
}

export const DEMO_ACCOUNT = { email: "demo@berrytwin.app", name: "Demo Farmer", org: "Simulated Farms", role: "farmer", phone: "", created: Date.now() - 30 * 86400000, kits: ["demo"], settings: { alert_email: true }, sign_ins: 1 };
const DENY = "This is the website simulation with made-up data. Download the BerryTwin app to do this with real berries.";

const DEMO_CHAT = {};
const DEMO_REPLIES = [["ठीक है, समझ गया।", "OK, understood."], ["अभी लोनावला के पास हूँ।", "I am near Lonavala right now."], ["ट्रैफिक में फँसा हूँ, 20 मिनट देर होगी।", "Stuck in traffic, I will be 20 minutes late."], ["हाँ, हॉटस्पॉट चालू है।", "Yes, the hotspot is on."]];
function demoThread() {
  const t = Date.now();
  return [{ id: "a1", t: t - 50 * 60000, from: "owner", text: "Please drive slowly through the ghat section.", lang: "en", shown: "Please drive slowly through the ghat section.", translated: false, read_driver: t - 49 * 60000 },
          { id: "a2", t: t - 48 * 60000, from: "driver", text: "ठीक है, धीरे चलाऊंगा।", lang: "hi", shown: "OK, I will drive slowly.", translated: true, quick: null, read_owner: true },
          { id: "a3", t: t - 12 * 60000, from: "driver", text: "ढाबे पर 15 मिनट रुका हूँ।", lang: "hi", shown: "Stopped at a dhaba for 15 minutes.", translated: true, quick: "stopped", read_owner: true }];
}
export async function demoApi(path, opts = {}) {
  await new Promise(r => setTimeout(r, 120));
  const method = opts.method || (opts.body ? "POST" : "GET");
  const p = path.split("?")[0];
  let m;
  if (p.startsWith("/app/latest") || p.startsWith("/firmware/latest")) {
    try { const r = await fetch("/api" + path); return await r.json(); } catch { return { ok: true }; }
  }
  if (method !== "GET" && !["/alerts/read"].includes(p) && !/^\/trips\/sim[a-z0-9]+\/messages$/.test(p)) throw new Error(DENY);
  if (p === "/me") return { ok: true, account: DEMO_ACCOUNT, slots: 2, paired: 2, notice: null, admin: false };
  if (p === "/devices") return { ok: true, devices: BERRIES.map(devNow), slots: 2 };
  if ((m = p.match(/^\/devices\/([0-9a-f]{12})$/))) return { ok: true, device: devNow(BERRIES.find(b => b.id === m[1]) || BERRIES[0]) };
  if ((m = p.match(/^\/devices\/([0-9a-f]{12})\/readings$/))) {
    const b = BERRIES.find(x => x.id === m[1]) || BERRIES[0]; const q = new URLSearchParams(path.split("?")[1] || "");
    const from = +q.get("from") || 0, to = +q.get("to") || 9e9;
    const rows = trips().flatMap(t => rowsOf(t, b)).filter(r => r[0] >= from && r[0] <= to).sort((a, c) => a[0] - c[0]);
    return { ok: true, rows };
  }
  if (p === "/trips") return { ok: true, trips: trips().map(pubTrip) };
  if ((m = p.match(/^\/trips\/(sim[a-z0-9]+)$/))) { const t = trips().find(x => x.id === m[1]); if (!t) throw new Error("Trip not found."); return report(t); }
  if ((m = p.match(/^\/trips\/(sim[a-z0-9]+)\/live$/))) {
    const t = trips().find(x => x.id === m[1]); const g = gpsOf(t);
    return { ok: true, trip: pubTrip(t), position: g[g.length - 1] || null, track_tail: g.slice(-200),
      driver: { name: "Sunil (simulated)", phone: "+91 00000 00000", lang: "hi", joined: t.start * 1000, last_gps: Date.now() - 40000, active: true },
      devices: BERRIES.map(b => ({ ...devNow(b), label: b.label })), updated: Date.now(), next_update_s: 480 };
  }
  if ((m = p.match(/^\/trips\/(sim[a-z0-9]+)\/messages$/))) {
    // a short pretend conversation; the simulated driver answers in Hindi a few seconds after you write
    const k = m[1], th = (DEMO_CHAT[k] ||= demoThread());
    if (method === "POST") {
      const text = String(opts.body?.text || "").slice(0, 500), msg = { id: "o" + Date.now(), t: Date.now(), from: "owner", text, lang: "en", shown: text, translated: false, read_driver: false };
      th.push(msg);
      setTimeout(() => { msg.read_driver = Date.now(); const r = DEMO_REPLIES[th.length % DEMO_REPLIES.length]; th.push({ id: "d" + Date.now(), t: Date.now(), from: "driver", text: r[0], lang: "hi", shown: r[1], translated: true, read_owner: true }); }, 4000);
      return { ok: true, message: msg, driver_lang: "hi" };
    }
    const since = +new URLSearchParams(path.split("?")[1] || "").get("since") || 0;
    return { ok: true, messages: th.filter(x => x.t > since), lang: "en", driver: { name: "Sunil (simulated)", phone: "+91 00000 00000", lang: "hi", active: true } };
  }
  if (p === "/alerts") { const a = alerts(); return { ok: true, alerts: a, unread: a.filter(x => !x.read).length }; }
  if (p === "/alerts/read") return { ok: true };
  if (p === "/sessions") return { ok: true, sessions: [{ id: "demo", client: "web simulation", ua: navigator.userAgent, issued: Date.now(), current: true }] };
  if (p === "/tickets") return { ok: true, tickets: [] };
  throw new Error(DENY);
}
