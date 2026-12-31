/* Background trip recording. Runs even with the screen off (Android foreground service,
   iOS background location). Points are kept on the phone and sent in batches, so a
   trip through areas with no signal still ends up complete. */
import * as TaskManager from "expo-task-manager";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const GPS_TASK = "berrytwin-gps";
const K = { trip: "bt.track.trip", session: "bt.track.session", base: "bt.track.base", buf: "bt.track.buf" };

async function flush() {
  const [trip, session, base, raw] = await Promise.all([K.trip, K.session, K.base, K.buf].map(k => AsyncStorage.getItem(k)));
  if (!trip || !session || !base || !raw) return;
  const buf: number[][] = JSON.parse(raw);
  if (!buf.length) return;
  const send = buf.slice(0, 2000);
  try {
    const r = await fetch(`${base}/api/trips/${trip}/gps`, {
      method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + session, "x-bt-client": "phone-gps" },
      body: JSON.stringify({ points: send })
    });
    if (r.ok) await AsyncStorage.setItem(K.buf, JSON.stringify(buf.slice(send.length)));
  } catch { /* offline: try again with the next fix */ }
}

TaskManager.defineTask(GPS_TASK, async ({ data, error }: any) => {
  if (error || !data) return;
  const raw = (await AsyncStorage.getItem(K.buf)) || "[]";
  const buf: number[][] = JSON.parse(raw);
  for (const l of data.locations as Location.LocationObject[]) {
    buf.push([Math.floor(l.timestamp / 1000), l.coords.latitude, l.coords.longitude,
              l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed * 3.6 : null as any, Math.round(l.coords.accuracy || 0)]);
  }
  await AsyncStorage.setItem(K.buf, JSON.stringify(buf.slice(-20000)));
  const last = Number((await AsyncStorage.getItem("bt.track.lastFlush")) || 0);
  if (Date.now() - last > 30000) { await AsyncStorage.setItem("bt.track.lastFlush", String(Date.now())); await flush(); }
});

export async function startTracking(tripId: string, session: string, base: string): Promise<string> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") throw new Error("Location permission is needed to record the route.");
  const bg = await Location.requestBackgroundPermissionsAsync();
  await AsyncStorage.multiSet([[K.trip, tripId], [K.session, session], [K.base, base]]);
  if (await Location.hasStartedLocationUpdatesAsync(GPS_TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(GPS_TASK);
  await Location.startLocationUpdatesAsync(GPS_TASK, {
    accuracy: Location.Accuracy.BestForNavigation, timeInterval: 5000, distanceInterval: 10,
    pausesUpdatesAutomatically: false, activityType: Location.ActivityType.AutomotiveNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: "BerryTwin is recording your trip", notificationBody: "The route is saved so knocks can be shown on the map.", notificationColor: "#c8102e" }
  });
  return bg.status === "granted" ? "background" : "foreground-only";
}

export async function stopTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(GPS_TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(GPS_TASK);
  await flush();
  await AsyncStorage.multiRemove([K.trip]);
}
