/* BerryTwin Bluetooth link — one API over two transports:
     * Web Bluetooth (Chrome/Edge on Windows, Android, macOS, and the Windows app);
     * the phone app's native bridge (window.ReactNativeWebView), because iPhone
       browsers have no Web Bluetooth. The bridge speaks the small protocol below.
   UUIDs must match firmware/BerryTwin/BerryTwin.ino. */

export const UUID = {
  svc:  "6e7b0001-b7f1-4c1e-9a8d-be221e57a1f0",
  info: "6e7b0002-b7f1-4c1e-9a8d-be221e57a1f0",
  cmd:  "6e7b0003-b7f1-4c1e-9a8d-be221e57a1f0",
  resp: "6e7b0004-b7f1-4c1e-9a8d-be221e57a1f0",
  otac: "6e7b0005-b7f1-4c1e-9a8d-be221e57a1f0",
  otad: "6e7b0006-b7f1-4c1e-9a8d-be221e57a1f0"
};
const enc = new TextEncoder(), dec = new TextDecoder();
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function nativeBridge() { return !!(window.ReactNativeWebView && window.__btNativeInfo); }
export function bleSupported() {
  if (nativeBridge()) return { ok: true, via: "app" };
  if (navigator.bluetooth) return { ok: true, via: "web" };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return { ok: false, why: ios ? "On iPhone, pair berries with a Wi-Fi code (Pair a berry → Wi-Fi code) and update firmware over Wi-Fi. Bluetooth-only tools (log download, live readings) need the Android, Windows or Mac app." :
                                 "This browser can't use Bluetooth. Use Chrome or Edge, the Windows app, or the phone app." };
}

/* ---------- transport: Web Bluetooth ---------- */
class WebTransport {
  async connect() {
    this.dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [UUID.svc] }, { namePrefix: "BerryTwin" }], optionalServices: [UUID.svc] });
    this.dev.addEventListener("gattserverdisconnected", () => this.onDisconnect && this.onDisconnect());
    const gatt = await this.dev.gatt.connect();
    const svc = await gatt.getPrimaryService(UUID.svc);
    this.ch = {};
    for (const k of ["info", "cmd", "resp", "otac", "otad"]) this.ch[k] = await svc.getCharacteristic(UUID[k]);
    return this.dev.name;
  }
  async subscribe(k, cb) {
    const c = this.ch[k];
    c.addEventListener("characteristicvaluechanged", e => cb(dec.decode(e.target.value)));
    await c.startNotifications();
  }
  async read(k) { return dec.decode(await this.ch[k].readValue()); }
  async write(k, data, noResponse = false) {
    const c = this.ch[k], buf = typeof data === "string" ? enc.encode(data) : data;
    if (noResponse && c.writeValueWithoutResponse) return c.writeValueWithoutResponse(buf);
    return c.writeValueWithResponse ? c.writeValueWithResponse(buf) : c.writeValue(buf);
  }
  disconnect() { try { this.dev?.gatt?.disconnect(); } catch {} }
}

/* ---------- transport: phone app bridge ----------
   page → app: {id, op:"connect"|"subscribe"|"read"|"write"|"disconnect", key, data(base64), noResponse}
   app → page: window.__btNative({id, ok, result|error}) and window.__btNative({event:"notify", key, data(utf8)}) */
let seq = 0; const waiting = new Map(); const listeners = {};
window.__btNative = msg => {
  if (msg.event === "notify") { (listeners[msg.key] || []).forEach(f => f(msg.data)); return; }
  if (msg.event === "disconnected") { (listeners.__disc || []).forEach(f => f()); return; }
  const w = waiting.get(msg.id); if (!w) return; waiting.delete(msg.id);
  msg.ok ? w.res(msg.result) : w.rej(new Error(msg.error || "Bluetooth error"));
};
function callNative(op, extra = {}, timeout = 30000) {
  return new Promise((res, rej) => {
    const id = ++seq; waiting.set(id, { res, rej });
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: "ble", id, op, ...extra }));
    setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); rej(new Error("Bluetooth timed out")); } }, timeout);
  });
}
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
class NativeTransport {
  async connect() { (listeners.__disc ||= []).push(() => this.onDisconnect && this.onDisconnect()); return callNative("connect", {}, 40000); }
  async subscribe(k, cb) { (listeners[k] ||= []).push(cb); return callNative("subscribe", { key: k }); }
  async read(k) { return callNative("read", { key: k }); }
  async write(k, data, noResponse = false) {
    const u8 = typeof data === "string" ? enc.encode(data) : new Uint8Array(data);
    return callNative("write", { key: k, data: b64(u8), noResponse });
  }
  disconnect() { callNative("disconnect").catch(() => {}); }
}

/* ---------- the berry ---------- */
export class Berry {
  constructor() { this.t = nativeBridge() ? new NativeTransport() : new WebTransport(); this.respQ = []; this.otaQ = []; this.info = null; }
  async connect() {
    this.name = await this.t.connect();
    this.t.onDisconnect = () => { this.connected = false; this.onDisconnect && this.onDisconnect(); };
    await this.t.subscribe("resp", s => this._resp(s));
    await this.t.subscribe("otac", s => this._ota(s));
    await this.t.subscribe("info", s => { try { this.info = { ...(this.info || {}), ...JSON.parse(s) }; this.onInfo && this.onInfo(this.info); } catch {} });
    this.connected = true;
    await this.cmd({ cmd: "time", t: Math.floor(Date.now() / 1000) }).catch(() => {});
    this.info = await this.refreshInfo();
    return this.info;
  }
  /* The "info" reply is a short status that fits one packet; the full status (with
     settings) is read from the INFO characteristic, which supports long reads. */
  async refreshInfo() {
    const short = await this.cmd({ cmd: "info" }, "info");
    let full = {};
    try { full = JSON.parse(await this.t.read("info")); } catch {}
    this.info = { ...full, ...short };
    return this.info;
  }
  _resp(s) { let j; try { j = JSON.parse(s); } catch { return; }
    if (j.cmd === "rows") { this.onRows && this.onRows(j.rows); return; }
    const w = this.respQ.find(x => !x.cmd || x.cmd === j.cmd || (x.cmd === null && j.id));
    if (w) { this.respQ.splice(this.respQ.indexOf(w), 1); w.res(j); }
  }
  _ota(s) { let j; try { j = JSON.parse(s); } catch { return; }
    this.lastOta = j;
    if (j.got != null) { this.otaGot = Math.max(this.otaGot || 0, j.got); return; }   // progress acks are counted, not queued
    if (j.ok === false) this.otaErr = j.error || "Update failed";
    const w = this.otaQ.shift(); if (w) w(j); }
  cmd(obj, expect = obj.cmd, timeout = 15000) {
    return new Promise(async (res, rej) => {
      const w = { cmd: expect, res: j => (j.ok === false ? rej(new Error(j.error || "Berry said no")) : res(j)) };
      this.respQ.push(w);
      setTimeout(() => { const i = this.respQ.indexOf(w); if (i >= 0) { this.respQ.splice(i, 1); rej(new Error("The berry did not answer")); } }, timeout);
      try { await this.t.write("cmd", JSON.stringify(obj)); } catch (e) { rej(e); }
    });
  }
  async pairInfo() { return this.cmd({ cmd: "pairinfo" }); }
  async setWifi(ssid, pass, slot = 0) { return this.cmd({ cmd: "wifi", ssid, pass, slot }); }
  async testWifi() { return this.cmd({ cmd: "wifitest" }, "wifitest", 40000); }
  async setConfig(config, cfg_ver) { return this.cmd({ cmd: "config", config, cfg_ver }); }
  async identify() { return this.cmd({ cmd: "identify" }); }
  async calSqueeze(what) { return this.cmd({ cmd: "calsq", what }); }
  async dump(all = false, onProgress) {
    const rows = [];
    this.onRows = r => { rows.push(...r); onProgress && onProgress(rows.length); };
    const done = await this.cmd(all ? { cmd: "dump", from: 0 } : { cmd: "dump" }, "dump", 180000);
    this.onRows = null;
    return { rows, upto: done.upto };
  }
  async ack(upto) { return this.cmd({ cmd: "ack", upto }); }

  /* Firmware over Bluetooth. The berry checks size and SHA-256 itself and only switches
     to the new firmware when both match, so a broken transfer leaves the old one running. */
  async ota(bin, sha256, onProgress) {
    const u8 = new Uint8Array(bin);
    const waitOta = (ms = 20000) => new Promise((res, rej) => { this.otaQ.push(res); setTimeout(() => rej(new Error("The berry stopped answering during the update")), ms); });
    let p = waitOta();
    await this.t.write("otac", JSON.stringify({ cmd: "begin", size: u8.length, sha256 }));
    const ready = await p;
    if (!ready.ok) throw new Error(ready.error || "The berry refused the update");
    const chunk = Math.max(20, Math.min((ready.mtu || 185) - 5, nativeBridge() ? 500 : 244));
    let sent = 0; this.otaGot = 0; this.otaErr = null;
    const t0 = Date.now();
    const waitAck = async need => {
      const t = Date.now();
      while ((this.otaGot || 0) < need) {
        if (this.otaErr) throw new Error(this.otaErr);
        if (Date.now() - t > 15000) throw new Error("The berry stopped answering during the update");
        await sleep(4);
      }
    };
    while (sent < u8.length) {
      const end = Math.min(sent + chunk, u8.length);
      await this.t.write("otad", u8.subarray(sent, end), true);
      sent = end;
      // Flow control: the berry acks every 4 KB; never run more than 8 KB ahead.
      if (sent === u8.length) await waitAck(sent);
      else if (sent - (this.otaGot || 0) >= 8192) await waitAck(sent - 4096);
      onProgress && onProgress(sent / u8.length, Math.round(sent / ((Date.now() - t0) / 1000 + 0.01)));
    }
    p = waitOta(30000);
    await this.t.write("otac", JSON.stringify({ cmd: "end" }));
    const done = await p;
    if (!done.ok) throw new Error(done.error || "The berry rejected the new firmware");
    return done;
  }
  disconnect() { this.t.disconnect(); this.connected = false; }
}
export { sleep };
