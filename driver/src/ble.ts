/* Bluetooth LE to one berry (react-native-ble-plx). Protocol: docs/CONTRACT.md → "Bluetooth";
   same as site/app/ble.js (class Berry). The driver app only uses: info, time, dump, ack. */
import { BleManager, Device, Subscription } from "react-native-ble-plx";
import { PermissionsAndroid, Platform } from "react-native";
import { Buffer } from "buffer";

export const UUID = {
  svc: "6e7b0001-b7f1-4c1e-9a8d-be221e57a1f0",
  info: "6e7b0002-b7f1-4c1e-9a8d-be221e57a1f0",
  cmd: "6e7b0003-b7f1-4c1e-9a8d-be221e57a1f0",
  resp: "6e7b0004-b7f1-4c1e-9a8d-be221e57a1f0"
};

export type BerryInfo = { id: string; fw?: string; hw?: string; bat?: number | null; rows?: number; unsent?: number; seq?: number;
  time_ok?: boolean; t?: number; link?: "ok" | "lost" | "never"; last_sync?: number; [k: string]: any };
export type Found = { device: Device; name: string; rssi: number | null };

/** Advertised name is "BerryTwin-" + id.substring(8).toUpperCase() (firmware bleStart()). */
export const advName = (devId: string) => "BerryTwin-" + devId.substring(8).toUpperCase();

let manager: BleManager | null = null;
const mgr = () => (manager ??= new BleManager());

/** `code` picks the message the screen shows in the driver's language (Status → bleMsg). */
export class BleError extends Error { constructor(public code: "off" | "perm" | "none" | "fail" | "timeout" | "gone", msg?: string) { super(msg || code); } }

async function permissions() {
  if (Platform.OS !== "android") return;
  const need = (Platform.Version as number) >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(need as any);
  if (Object.values(r).some(v => v !== "granted")) throw new BleError("perm");
}

async function poweredOn() {
  let s = await mgr().state();
  if (s === "Unknown" || s === "Resetting") { await new Promise(r => setTimeout(r, 800)); s = await mgr().state(); }
  if (s !== "PoweredOn") throw new BleError(s === "Unauthorized" ? "perm" : "off");
}

/** Scan for berries (service UUID) for `ms`. Stops early when `want` (advertised name) shows up. */
export async function scan(ms = 5000, want?: string): Promise<Found[]> {
  await permissions(); await poweredOn();
  const found = new Map<string, Found>();
  await new Promise<void>((resolve, reject) => {
    let done = false;
    const finish = () => { if (done) return; done = true; mgr().stopDeviceScan(); clearTimeout(timer); resolve(); };
    const timer = setTimeout(finish, ms);
    mgr().startDeviceScan([UUID.svc], { allowDuplicates: false }, (err, d) => {
      if (err) { done = true; clearTimeout(timer); mgr().stopDeviceScan(); reject(new BleError("fail", err.message)); return; }
      if (!d) return;
      const name = d.localName || d.name || "BerryTwin";
      found.set(d.id, { device: d, name, rssi: d.rssi ?? null });
      if (want && name.toUpperCase() === want.toUpperCase()) finish();
    });
  });
  return [...found.values()].sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999));
}

type Waiter = { cmd: string | null; res: (j: any) => void; rej: (e: Error) => void };

export class Berry {
  device: Device | null = null;
  info: BerryInfo | null = null;
  name = "";
  onInfo?: (i: BerryInfo) => void;
  onDisconnect?: () => void;
  private subs: Subscription[] = [];
  private q: Waiter[] = [];
  private onRows?: (rows: any[]) => void;

  async connect(f: Found): Promise<BerryInfo> {
    let d = await f.device.connect({ requestMTU: 517, timeout: 15000 });
    await d.discoverAllServicesAndCharacteristics();
    if (Platform.OS === "android") { try { d = await d.requestMTU(517); } catch {} }
    this.device = d; this.name = f.name;
    d.onDisconnected(() => { this.cleanup(); this.onDisconnect && this.onDisconnect(); });
    this.subs.push(d.monitorCharacteristicForService(UUID.svc, UUID.resp, (err, c) => { if (!err && c?.value) this.resp(dec(c.value)); }));
    this.subs.push(d.monitorCharacteristicForService(UUID.svc, UUID.info, (err, c) => {
      if (err || !c?.value) return;
      try { this.info = { ...(this.info || {}), ...JSON.parse(dec(c.value)) }; this.onInfo && this.info && this.onInfo(this.info); } catch {}
    }));
    // Time sync first (berry may have lost its clock), then a fresh INFO.
    await this.cmd({ cmd: "time", t: Math.floor(Date.now() / 1000) }).catch(() => {});
    this.info = await this.cmd({ cmd: "info" }, null);
    return this.info!;
  }

  private resp(s: string) {
    let j: any; try { j = JSON.parse(s); } catch { return; }
    if (j.cmd === "rows") { this.onRows && this.onRows(j.rows || []); return; }
    const w = this.q.find(x => x.cmd === j.cmd || (x.cmd === null && j.id));
    if (w) { this.q.splice(this.q.indexOf(w), 1); j.ok === false ? w.rej(new BleError("fail", j.error || "Berry said no")) : w.res(j); }
  }

  cmd(obj: Record<string, any>, expect: string | null = obj.cmd, timeout = 15000): Promise<any> {
    return new Promise((res, rej) => {
      if (!this.device) { rej(new BleError("gone", "Not connected")); return; }
      const w: Waiter = { cmd: expect, res, rej };
      this.q.push(w);
      setTimeout(() => { const i = this.q.indexOf(w); if (i >= 0) { this.q.splice(i, 1); rej(new BleError("timeout", "The berry did not answer")); } }, timeout);
      this.device.writeCharacteristicWithResponseForService(UUID.svc, UUID.cmd, Buffer.from(JSON.stringify(obj), "utf8").toString("base64"))
        .catch(e => { const i = this.q.indexOf(w); if (i >= 0) this.q.splice(i, 1); rej(e); });
    });
  }

  async refreshInfo() { this.info = await this.cmd({ cmd: "info" }, null); return this.info!; }

  /** Unsent readings. Returns rows plus `upto` to acknowledge after the server accepted them. */
  async dump(onProgress?: (n: number) => void): Promise<{ rows: any[]; upto: number }> {
    const rows: any[] = [];
    this.onRows = r => { rows.push(...r); onProgress && onProgress(rows.length); };
    try {
      const done = await this.cmd({ cmd: "dump" }, "dump", 180000);
      return { rows, upto: done.upto };
    } finally { this.onRows = undefined; }
  }
  ack(upto: number) { return this.cmd({ cmd: "ack", upto }); }

  async rssi(): Promise<number | null> {
    try { const d = await this.device?.readRSSI(); return d?.rssi ?? null; } catch { return null; }
  }

  async disconnect() { const d = this.device; this.cleanup(); if (d) { try { await d.cancelConnection(); } catch {} } }

  private cleanup() {
    this.device = null;
    this.subs.splice(0).forEach(s => { try { s.remove(); } catch {} });
    this.q.splice(0).forEach(w => w.rej(new BleError("gone", "Disconnected")));
  }
}

const dec = (b64: string) => Buffer.from(b64, "base64").toString("utf8");
