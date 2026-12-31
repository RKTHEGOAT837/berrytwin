/* Native Bluetooth for the web app inside the WebView. Implements the small protocol in
   site/app/ble.js (NativeTransport): connect / subscribe / read / write / disconnect, with
   notifications pushed back to the page. UUIDs match firmware/BerryTwin/BerryTwin.ino. */
import { BleManager, Device, Subscription } from "react-native-ble-plx";
import { Alert, PermissionsAndroid, Platform } from "react-native";
import { Buffer } from "buffer";

export const UUID: Record<string, string> = {
  svc: "6e7b0001-b7f1-4c1e-9a8d-be221e57a1f0",
  info: "6e7b0002-b7f1-4c1e-9a8d-be221e57a1f0",
  cmd: "6e7b0003-b7f1-4c1e-9a8d-be221e57a1f0",
  resp: "6e7b0004-b7f1-4c1e-9a8d-be221e57a1f0",
  otac: "6e7b0005-b7f1-4c1e-9a8d-be221e57a1f0",
  otad: "6e7b0006-b7f1-4c1e-9a8d-be221e57a1f0"
};

let manager: BleManager | null = null;
let device: Device | null = null;
const subs: Subscription[] = [];
type Push = (msg: any) => void;

async function permissions() {
  if (Platform.OS !== "android") return;
  const need = Platform.Version >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(need as any);
  if (Object.values(r).some(v => v !== "granted")) throw new Error("Bluetooth permission is needed to talk to the berry.");
}

function pick(found: Device[]): Promise<Device | null> {
  if (found.length === 1) return Promise.resolve(found[0]);
  return new Promise(res => Alert.alert("Which berry?", "Pick the berry next to you.",
    [...found.slice(0, 6).map(d => ({ text: `${d.localName || d.name} (${d.rssi ?? "?"} dBm)`, onPress: () => res(d) })), { text: "Cancel", style: "cancel" as const, onPress: () => res(null) }]));
}

export async function handle(op: string, msg: any, push: Push): Promise<any> {
  if (!manager) manager = new BleManager();
  if (op === "connect") {
    await permissions();
    const state = await manager.state();
    if (state !== "PoweredOn") throw new Error("Turn Bluetooth on and try again.");
    if (device) { try { await device.cancelConnection(); } catch {} device = null; }
    const found: Device[] = [];
    await new Promise<void>((resolve, reject) => {
      manager!.startDeviceScan([UUID.svc], { allowDuplicates: false }, (err, d) => {
        if (err) { manager!.stopDeviceScan(); reject(err); return; }
        if (d && !found.find(x => x.id === d.id)) found.push(d);
      });
      setTimeout(() => { manager!.stopDeviceScan(); resolve(); }, 4000);
    });
    if (!found.length) throw new Error("No berry found. Switch it on and keep it close. To pair a new berry, hold BOOT for 2 seconds first.");
    found.sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999));
    const chosen = await pick(found);
    if (!chosen) throw new Error("Cancelled");
    device = await chosen.connect({ requestMTU: 517, timeout: 15000 });
    await device.discoverAllServicesAndCharacteristics();
    if (Platform.OS === "android") { try { device = await device.requestMTU(517); } catch {} }
    device.onDisconnected(() => { device = null; subs.splice(0).forEach(s => s.remove()); push({ event: "disconnected" }); });
    return device.localName || device.name || "BerryTwin";
  }
  if (!device) throw new Error("Not connected to a berry.");
  if (op === "subscribe") {
    const key = msg.key;
    subs.push(device.monitorCharacteristicForService(UUID.svc, UUID[key], (err, c) => {
      if (err || !c?.value) return;
      push({ event: "notify", key, data: Buffer.from(c.value, "base64").toString("utf8") });
    }));
    return true;
  }
  if (op === "read") {
    const c = await device.readCharacteristicForService(UUID.svc, UUID[msg.key]);
    return Buffer.from(c.value || "", "base64").toString("utf8");
  }
  if (op === "write") {
    if (msg.noResponse) await device.writeCharacteristicWithoutResponseForService(UUID.svc, UUID[msg.key], msg.data);
    else await device.writeCharacteristicWithResponseForService(UUID.svc, UUID[msg.key], msg.data);
    return true;
  }
  if (op === "disconnect") { try { await device.cancelConnection(); } catch {} device = null; return true; }
  throw new Error("Unknown Bluetooth operation " + op);
}
