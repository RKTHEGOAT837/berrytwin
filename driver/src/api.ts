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
export type TripResp = { trip: Trip; devices: Dev[]; server_time: number;
  unread?: number; owner?: { name: string; org: string }; phone?: string };
/** One owner ↔ driver message (docs/CONTRACT.md → "Owner ↔ driver messages (v2.2)").
    `shown` is already in the reader's language; `text` is the original. */
export type Msg = { id: string; t: number; from: "owner" | "driver"; text: string; lang: string; shown?: string; translated?: boolean;
  quick?: string | null; read_owner?: number | boolean; read_driver?: number | boolean };
export const QUICK_IDS = ["ok", "reached", "traffic", "delay", "stopped", "problem", "call_me"] as const;
export type QuickId = typeof QUICK_IDS[number];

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

export async function join(code: string, name: string, phone: string, lang?: string) {
  const j = await call<{ driver_token: string; trip: Trip }>("POST", "/driver/join", { code, name: name || undefined, phone: phone || undefined, lang }, null);
  await setToken(j.driver_token);
  await AsyncStorage.setItem(TRIP_KEY, JSON.stringify({ trip: j.trip, devices: [], server_time: Date.now() }));
  return j;
}
export async function fetchTrip(lang?: string): Promise<TripResp> {
  const j = await call<TripResp>("GET", "/driver/trip" + (lang ? `?lang=${lang}` : ""));
  await AsyncStorage.setItem(TRIP_KEY, JSON.stringify(j));
  return j;
}
export const leave = () => call("POST", "/driver/leave", {});
export const bleHeartbeat = (device_id: string, connected: boolean, rssi?: number | null, bat?: number | null) =>
  call("POST", "/driver/ble", { device_id, connected, rssi: rssi ?? undefined, bat: bat ?? undefined }).catch(() => null);
export const uploadRows = (id: string, rows: any[], fw?: string, bat?: number | null) =>
  call<{ ok: boolean; accepted: number }>("POST", `/driver/upload/${id}`, { rows, fw, bat });

/* ---- messages (v2.2) ---- */
/** New messages after `since` (ms), or the last 100 without it. Marks the owner's messages read. */
export const getMessages = (lang: string, since?: number) =>
  call<{ messages: Msg[]; lang: string; ended: boolean }>("GET", `/driver/messages?lang=${lang}${since ? `&since=${since}` : ""}`);
export const sendMessage = (text: string, lang: string, quick?: QuickId) =>
  call<{ message: Msg }>("POST", "/driver/messages", { text, lang, quick });
export const updateProfile = (p: { name?: string; phone?: string; lang?: string }) =>
  call<{ name: string; phone: string; lang: string }>("POST", "/driver/profile", p);
/** At least 10 digits (spaces and + allowed). */
export const phoneOk = (p: string) => p.replace(/[^0-9]/g, "").length >= 10;
