/* The driver API (docs/CONTRACT.md → "Driver API"). The driver token lives in the
   secure store; it is readable after first unlock so the background GPS task can use it. */
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const BASE: string = (Constants.expoConfig?.extra as any)?.base || "https://berrytwin.netlify.app";
const TOKEN_KEY = "btd_driver_token";
const TRIP_KEY = "btd.trip";
const SS_OPTS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

export type Trip = { id: string; name: string; from?: string; to?: string; crop?: string; vehicle?: string; start?: number; end?: number | null; status: "live" | "done" | string };
export type Dev = { id: string; name: string; label?: string; online: boolean; last_seen: number | null; battery: number | null; fw?: string;
  link: "ok" | "lost" | "unknown"; last_upload?: number | null; lost_since?: number | null };
export type TripResp = { trip: Trip; devices: Dev[]; server_time: number };

export class ApiError extends Error {
  constructor(public status: number, message: string, public offline = false) { super(message); }
}
/** 401 = token no longer valid, 410 = owner ended the trip. Either way this phone is done. */
export const isTripOver = (e: unknown) => e instanceof ApiError && (e.status === 401 || e.status === 410);

export async function getToken() { try { return await SecureStore.getItemAsync(TOKEN_KEY, SS_OPTS); } catch { return null; } }
export async function setToken(t: string) { await SecureStore.setItemAsync(TOKEN_KEY, t, SS_OPTS); }
export async function clearSession() {
  try { await SecureStore.deleteItemAsync(TOKEN_KEY, SS_OPTS); } catch {}
  await AsyncStorage.removeItem(TRIP_KEY);
}
export async function cachedTrip(): Promise<TripResp | null> {
  const s = await AsyncStorage.getItem(TRIP_KEY); return s ? JSON.parse(s) : null;
}

export async function call<T = any>(method: "GET" | "POST", path: string, body?: any, token?: string | null): Promise<T> {
  const tok = token === undefined ? await getToken() : token;
  let r: Response;
  try {
    r = await fetch(BASE + "/api" + path, {
      method,
      headers: { "content-type": "application/json", "x-bt-client": "driver-app", ...(tok ? { authorization: "Bearer " + tok } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (e: any) { throw new ApiError(0, "offline", true); }
  let j: any = null; try { j = await r.json(); } catch {}
  if (!r.ok) throw new ApiError(r.status, (j && j.error) || `HTTP ${r.status}`);
  return j as T;
}

export async function join(code: string, name: string, phone: string) {
  const j = await call<{ driver_token: string; trip: Trip }>("POST", "/driver/join", { code, name: name || undefined, phone: phone || undefined }, null);
  await setToken(j.driver_token);
  await AsyncStorage.setItem(TRIP_KEY, JSON.stringify({ trip: j.trip, devices: [], server_time: Date.now() }));
  return j;
}
export async function fetchTrip(): Promise<TripResp> {
  const j = await call<TripResp>("GET", "/driver/trip");
  await AsyncStorage.setItem(TRIP_KEY, JSON.stringify(j));
  return j;
}
export const leave = () => call("POST", "/driver/leave", {});
export const bleHeartbeat = (device_id: string, connected: boolean, rssi?: number | null, bat?: number | null) =>
  call("POST", "/driver/ble", { device_id, connected, rssi: rssi ?? undefined, bat: bat ?? undefined }).catch(() => null);
export const uploadRows = (id: string, rows: any[], fw?: string, bat?: number | null) =>
  call<{ ok: boolean; accepted: number }>("POST", `/driver/upload/${id}`, { rows, fw, bat });
