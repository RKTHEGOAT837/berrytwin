/* Background route recording for the driver's trip.
   - Android: foreground service with the notification "BerryTwin is recording the trip".
   - iOS: background location (UIBackgroundModes location).
   Fixes are buffered on the phone (AsyncStorage) and POSTed to /api/driver/gps every 60 s,
   so a trip through places without signal still ends up complete. The task keeps running
   across app restarts as long as the OS keeps it; App.tsx restarts it on launch if needed. */
import * as TaskManager from "expo-task-manager";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { call, getToken, isTripOver } from "./api";
import { savedLang, tr } from "./i18n";

export const GPS_TASK = "berrytwin-driver-gps";
export const SEND_EVERY_MS = 60_000;
const K = { buf: "btd.gps.buf", lastSend: "btd.gps.lastSend", lastFix: "btd.gps.lastFix", ended: "btd.ended", active: "btd.gps.active" };
const MAX_BUF = 30_000;          // ~40 h at one fix every 5 s; oldest dropped beyond that
const BATCH = 2000;

type Pt = [number, number, number, number | null, number];
let sending = false;

async function readBuf(): Promise<Pt[]> {
  try { return JSON.parse((await AsyncStorage.getItem(K.buf)) || "[]"); } catch { return []; }
}

/** Send buffered points. Returns the number still waiting. Marks the trip ended on 401/410. */
export async function flush(): Promise<number> {
  if (sending) return (await readBuf()).length;
  sending = true;
  try {
    const token = await getToken();
    let buf = await readBuf();
    if (!token || !buf.length) return buf.length;
    while (buf.length) {
      const send = buf.slice(0, BATCH);
      try { await call("POST", "/driver/gps", { points: send }, token); }
      catch (e) {
        if (isTripOver(e)) { await AsyncStorage.setItem(K.ended, "1"); await stopTracking(false); return 0; }
        break;   // offline or server error: keep the points, try again next minute
      }
      // re-read: new fixes may have been appended while we were sending
      const now = await readBuf();
      buf = now.slice(send.length);
      await AsyncStorage.setItem(K.buf, JSON.stringify(buf));
    }
    await AsyncStorage.setItem(K.lastSend, String(Date.now()));
    return buf.length;
  } finally { sending = false; }
}

TaskManager.defineTask(GPS_TASK, async ({ data, error }: any) => {
  if (error || !data) return;
  const buf = await readBuf();
  let last = 0;
  for (const l of (data.locations || []) as Location.LocationObject[]) {
    const sp = l.coords.speed != null && l.coords.speed >= 0 ? +(l.coords.speed * 3.6).toFixed(1) : null;
    buf.push([Math.floor(l.timestamp / 1000), l.coords.latitude, l.coords.longitude, sp, Math.round(l.coords.accuracy || 0)]);
    last = Math.max(last, l.timestamp);
  }
  await AsyncStorage.setItem(K.buf, JSON.stringify(buf.slice(-MAX_BUF)));
  if (last) await AsyncStorage.setItem(K.lastFix, String(last));
  const lastSend = Number((await AsyncStorage.getItem(K.lastSend)) || 0);
  if (Date.now() - lastSend >= SEND_EVERY_MS) await flush();
});

export type GpsPerm = "background" | "foreground-only" | "denied";

export async function startTracking(): Promise<GpsPerm> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") return "denied";
  let bg = await Location.getBackgroundPermissionsAsync();
  if (bg.status !== "granted") bg = await Location.requestBackgroundPermissionsAsync().catch(() => bg);
  await AsyncStorage.multiSet([[K.active, "1"]]);
  await AsyncStorage.removeItem(K.ended);
  if (!(await Location.hasStartedLocationUpdatesAsync(GPS_TASK).catch(() => false))) {
    const lang = await savedLang();
    await Location.startLocationUpdatesAsync(GPS_TASK, {
      accuracy: Location.Accuracy.High, timeInterval: 10_000, distanceInterval: 20,
      deferredUpdatesInterval: 30_000,
      pausesUpdatesAutomatically: false, activityType: Location.ActivityType.AutomotiveNavigation,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: tr(lang, "notifTitle"),
        notificationBody: tr(lang, "notifBody"),
        notificationColor: "#c8102e", killServiceOnDestroy: false
      }
    });
  }
  return bg.status === "granted" ? "background" : "foreground-only";
}

/** Stop recording. With sendFirst, push what is left before stopping. */
export async function stopTracking(sendFirst = true) {
  if (await Location.hasStartedLocationUpdatesAsync(GPS_TASK).catch(() => false)) {
    try { await Location.stopLocationUpdatesAsync(GPS_TASK); } catch {}
  }
  if (sendFirst) await flush().catch(() => 0);
  await AsyncStorage.multiRemove([K.active, K.buf, K.lastSend, K.lastFix]);
}

export async function wantsTracking() { return (await AsyncStorage.getItem(K.active)) === "1"; }
export async function tripEndedInBackground() { return (await AsyncStorage.getItem(K.ended)) === "1"; }
export async function clearEnded() { await AsyncStorage.removeItem(K.ended); }

export async function gpsStatus() {
  const [on, lastFix, buf, lastSend, perm] = await Promise.all([
    Location.hasStartedLocationUpdatesAsync(GPS_TASK).catch(() => false),
    AsyncStorage.getItem(K.lastFix), readBuf(), AsyncStorage.getItem(K.lastSend),
    Location.getBackgroundPermissionsAsync().then(p => p.status).catch(() => "undetermined")
  ]);
  return { on, lastFix: lastFix ? Number(lastFix) : null, waiting: buf.length, lastSend: lastSend ? Number(lastSend) : null, background: perm === "granted" };
}
