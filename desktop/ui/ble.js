/* BerryTwin Bluetooth link for the desktop developer tools (classic script → window.BerryBLE).
   Same protocol as site/app/ble.js (UUIDs must match firmware/BerryTwin/BerryTwin.ino), plus:
     * a tap on every notification and write, for the BLE console;
     * strict reply matching, so polling INFO while dumping the log can't mix answers. */
(function () {
  const UUID = {
    svc:  "6e7b0001-b7f1-4c1e-9a8d-be221e57a1f0",
    info: "6e7b0002-b7f1-4c1e-9a8d-be221e57a1f0",
    cmd:  "6e7b0003-b7f1-4c1e-9a8d-be221e57a1f0",
    resp: "6e7b0004-b7f1-4c1e-9a8d-be221e57a1f0",
    otac: "6e7b0005-b7f1-4c1e-9a8d-be221e57a1f0",
    otad: "6e7b0006-b7f1-4c1e-9a8d-be221e57a1f0"
  };
  const enc = new TextEncoder(), dec = new TextDecoder();
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  class Berry {
    constructor() { this.respQ = []; this.otaQ = []; this.info = null; this.taps = new Set(); this.connected = false; }
    tap(f) { this.taps.add(f); return () => this.taps.delete(f); }
    _emit(dir, ch, text) { for (const f of this.taps) { try { f({ t: Date.now(), dir, ch, text }); } catch {} } }

    async connect() {
      if (!navigator.bluetooth) throw new Error("Bluetooth is not available here. Use the BerryTwin desktop app (or Chrome/Edge).");
      this.dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [UUID.svc] }, { namePrefix: "BerryTwin" }], optionalServices: [UUID.svc] });
      this.dev.addEventListener("gattserverdisconnected", () => { this.connected = false; this._emit("sys", "-", "disconnected"); this.onDisconnect && this.onDisconnect(); });
      this._emit("sys", "-", "connecting to " + (this.dev.name || this.dev.id));
      const gatt = await this.dev.gatt.connect();
      const svc = await gatt.getPrimaryService(UUID.svc);
      this.ch = {};
      for (const k of ["info", "cmd", "resp", "otac", "otad"]) this.ch[k] = await svc.getCharacteristic(UUID[k]);
      this.name = this.dev.name;
      await this._sub("resp", s => this._resp(s));
      await this._sub("otac", s => this._ota(s));
      // INFO notifications carry the short status (firmware 2.1+): merge, don't replace.
      await this._sub("info", s => { try { this._merge(JSON.parse(s)); } catch {} });
      this.connected = true;
      this._emit("sys", "-", "connected: " + this.name);
      await this.cmd({ cmd: "time", t: Math.floor(Date.now() / 1000) }).catch(() => {});
      this.info = await this.getFullInfo();
      return this.info;
    }
    async _sub(k, cb) {
      const c = this.ch[k];
      c.addEventListener("characteristicvaluechanged", e => { const s = dec.decode(e.target.value); this._emit("in", k, s); cb(s); });
      await c.startNotifications();
    }
    async read(k) { const s = dec.decode(await this.ch[k].readValue()); this._emit("in", k + " (read)", s); return s; }
    async write(k, data, noResponse = false) {
      if (!this.connected && k !== "cmd") throw new Error("Not connected");
      const c = this.ch?.[k]; if (!c) throw new Error("Not connected");
      const buf = typeof data === "string" ? enc.encode(data) : data;
      if (typeof data === "string") this._emit("out", k, data);
      if (noResponse && c.writeValueWithoutResponse) return c.writeValueWithoutResponse(buf);
      return c.writeValueWithResponse ? c.writeValueWithResponse(buf) : c.writeValue(buf);
    }
    _resp(s) {
      let j; try { j = JSON.parse(s); } catch { return; }
      if (j.cmd === "rows") { this.onRows && this.onRows(j.rows); return; }
      // Firmware 2.1+ answers info with {cmd:"info", …short status}; older firmware sent the
      // full JSON with no "cmd" — accept both for the info waiter.
      let w = this.respQ.find(x => x.cmd && x.cmd === j.cmd);
      if (!w && j.cmd == null && j.id) w = this.respQ.find(x => x.cmd === "info" || x.cmd === null);
      if (!w && j.cmd === "?") w = this.respQ[0];
      if (w) { this.respQ.splice(this.respQ.indexOf(w), 1); clearTimeout(w.timer); w.res(j); }
    }
    _ota(s) {
      let j; try { j = JSON.parse(s); } catch { return; }
      this.lastOta = j;
      if (j.got != null) { this.otaGot = Math.max(this.otaGot || 0, j.got); return; }
      if (j.ok === false) this.otaErr = j.error || "Update failed";
      const w = this.otaQ.shift(); if (w) w(j);
    }
    /* Send a command and wait for the reply with the same "cmd" (null = INFO). */
    cmd(obj, expect = obj.cmd, timeout = 15000, raw = false) {
      return new Promise(async (res, rej) => {
        if (!this.connected) return rej(new Error("Connect a berry first"));
        const w = { cmd: expect, res: j => (j.ok === false && !raw ? rej(new Error(j.error || "Berry said no")) : res(j)) };
        w.timer = setTimeout(() => { const i = this.respQ.indexOf(w); if (i >= 0) { this.respQ.splice(i, 1); rej(new Error("The berry did not answer (" + (expect || "info") + ")")); } }, timeout);
        this.respQ.push(w);
        try { await this.write("cmd", JSON.stringify(obj)); } catch (e) { clearTimeout(w.timer); this.respQ.splice(this.respQ.indexOf(w), 1); rej(e); }
      });
    }
    _merge(j) { const { cmd, ok, ...rest } = j || {}; this.info = { ...(this.info || {}), ...rest }; this.onInfo && this.onInfo(this.info); return this.info; }
    /* Short status (fits one ≤244-byte packet): id, fw, bat, rows, unsent, time_ok, t, wifi,
       paired, pair_mode, link, last_sync, temp, sq, mpu. Merged into this.info. */
    async getInfo() { const j = await this.cmd({ cmd: "info" }, "info"); return this._merge(j); }
    /* Full status incl. config, hw, seq, cfg_ver: ask for a fresh short status, then do a
       (long) read of the INFO characteristic, which the berry refreshes on the info command. */
    async getFullInfo() {
      const short = await this.cmd({ cmd: "info" }, "info");
      let full = {}; try { full = JSON.parse(await this.read("info")); } catch {}
      const { cmd, ok, ...s2 } = short;
      this.info = { ...(this.info || {}), ...full, ...s2 }; this.onInfo && this.onInfo(this.info); return this.info;
    }
    pairInfo(fresh) { return this.cmd(fresh ? { cmd: "pairinfo", new: true } : { cmd: "pairinfo" }); }
    setWifi(ssid, pass, slot = 0) { return this.cmd({ cmd: "wifi", ssid, pass, slot }); }
    testWifi() { return this.cmd({ cmd: "wifitest" }, "wifitest", 40000, true); }
    setConfig(config, cfg_ver) { return this.cmd(cfg_ver != null ? { cmd: "config", config, cfg_ver } : { cmd: "config", config }); }
    identify() { return this.cmd({ cmd: "identify" }); }
    calSqueeze(what) { return this.cmd({ cmd: "calsq", what }); }
    async dump(from, onProgress) {
      const rows = [];
      this.onRows = r => { rows.push(...r); onProgress && onProgress(rows.length); };
      try {
        const done = await this.cmd(from == null ? { cmd: "dump" } : { cmd: "dump", from }, "dump", 180000);
        return { rows, upto: done.upto, count: done.count };
      } finally { this.onRows = null; }
    }
    ack(upto) { return this.cmd({ cmd: "ack", upto }); }

    /* Firmware over Bluetooth. The berry checks size and SHA-256 itself and only switches
       to the new firmware when both match, so a broken transfer leaves the old one running. */
    async ota(bin, sha256, onProgress, signal) {
      const u8 = new Uint8Array(bin);
      const waitOta = (ms = 20000) => new Promise((res, rej) => { this.otaQ.push(res); setTimeout(() => rej(new Error("The berry stopped answering during the update")), ms); });
      this.otaQ = [];
      let p = waitOta();
      await this.write("otac", JSON.stringify({ cmd: "begin", size: u8.length, sha256 }));
      const ready = await p;
      if (!ready.ok) throw new Error(ready.error || "The berry refused the update");
      const chunk = Math.max(20, Math.min((ready.mtu || 185) - 5, 244));
      let sent = 0; this.otaGot = 0; this.otaErr = null;
      const t0 = Date.now();
      const waitAck = async need => {
        const t = Date.now();
        while ((this.otaGot || 0) < need) {
          if (this.otaErr) throw new Error(this.otaErr);
          if (!this.connected) throw new Error("Bluetooth disconnected during the update");
          if (Date.now() - t > 15000) throw new Error("The berry stopped answering during the update");
          await sleep(4);
        }
      };
      while (sent < u8.length) {
        if (signal && signal.aborted) { try { await this.write("otac", JSON.stringify({ cmd: "abort" })); } catch {} throw new Error("Cancelled — the berry keeps its old firmware"); }
        const end = Math.min(sent + chunk, u8.length);
        await this.write("otad", u8.subarray(sent, end), true);
        sent = end;
        if (sent === u8.length) await waitAck(sent);
        else if (sent - (this.otaGot || 0) >= 8192) await waitAck(sent - 4096);
        onProgress && onProgress(sent / u8.length, Math.round(sent / ((Date.now() - t0) / 1000 + 0.01)), sent, chunk);
      }
      p = waitOta(30000);
      await this.write("otac", JSON.stringify({ cmd: "end" }));
      const done = await p;
      if (!done.ok) throw new Error(done.error || "The berry rejected the new firmware");
      return done;
    }
    disconnect() { try { this.dev?.gatt?.disconnect(); } catch {} this.connected = false; }
  }
  window.BerryBLE = { UUID, Berry, sleep };
})();
