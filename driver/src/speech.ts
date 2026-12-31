/* Owner messages read aloud (expo-speech) + a short vibration.
   - announce(): speaks owner messages that were not spoken before. The last spoken message
     ({t, id}) is kept in AsyncStorage, so a message is never spoken twice — not by the
     Status poll and the Messages poll together, not after the app restarts.
   - If the phone has no voice for the language, it speaks with the phone's default voice and
     raises a one-time hint (useVoiceHint) so the driver knows how to add the voice. */
import { useEffect, useState } from "react";
import { Vibration } from "react-native";
import * as Speech from "expo-speech";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Msg } from "./api";
import { LANGS, isLang } from "./i18n";
import type { Lang } from "./i18n";

const READ_KEY = "btd.readAloud";
const LAST_KEY = "btd.lastSpoken";
const HINT_KEY = "btd.ttsHint.";
/** xx-IN speech locale for each of the 13 languages (CONTRACT.md → Languages). */
export const TTS_TAG = Object.fromEntries(LANGS.map(l => [l.id, l.tts])) as Record<Lang, string>;
const asLang = (l: string | undefined, dflt: Lang): Lang => (isLang(l) ? l : dflt);

/* ---- "Read messages aloud" switch (default on), shared by every screen ---- */
let readAloud = true;
const readSubs = new Set<(v: boolean) => void>();
const readLoaded = AsyncStorage.getItem(READ_KEY).then(v => { readAloud = v !== "0"; readSubs.forEach(f => f(readAloud)); }).catch(() => {});
export function setReadAloud(v: boolean) {
  readAloud = v; readSubs.forEach(f => f(v));
  AsyncStorage.setItem(READ_KEY, v ? "1" : "0").catch(() => {});
  if (!v) Speech.stop().catch(() => {});
}
export function useReadAloud(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(readAloud);
  useEffect(() => { readSubs.add(setV); setV(readAloud); return () => { readSubs.delete(setV); }; }, []);
  return [v, setReadAloud];
}

/* ---- voice check + one-time hint ---- */
const voiceCache: Partial<Record<Lang, boolean | null>> = {};
/** true / false, or null when the phone does not list its voices (then we just try the language). */
async function hasVoice(lang: Lang): Promise<boolean | null> {
  if (lang in voiceCache) return voiceCache[lang]!;
  let r: boolean | null = null;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    if (voices.length) {
      const alt = lang === "or" ? "ory" : lang === "pa" ? "pan" : lang;
      r = voices.some(v => { const c = (v.language || "").toLowerCase().replace("_", "-").split("-")[0]; return c === lang || c === alt; });
    }
  } catch {}
  // "unknown" is not cached: some Android phones list voices only after the engine is up.
  if (r !== null) voiceCache[lang] = r;
  return r;
}
let hintLang: Lang | null = null;
const hintSubs = new Set<(l: Lang | null) => void>();
async function raiseHint(lang: Lang) {
  if (hintLang === lang || (await AsyncStorage.getItem(HINT_KEY + lang))) return;
  hintLang = lang; hintSubs.forEach(f => f(lang));
}
/** The language whose voice is missing (show the hint once), and a function to dismiss it for good. */
export function useVoiceHint(): [Lang | null, () => void] {
  const [l, setL] = useState<Lang | null>(hintLang);
  useEffect(() => { hintSubs.add(setL); setL(hintLang); return () => { hintSubs.delete(setL); }; }, []);
  const dismiss = () => {
    if (hintLang) AsyncStorage.setItem(HINT_KEY + hintLang, "1").catch(() => {});
    hintLang = null; hintSubs.forEach(f => f(null));
  };
  return [l, dismiss];
}

/** Speak one text in a language (queued after anything already speaking). */
export async function speak(text: string, lang: Lang, opts?: { interrupt?: boolean }) {
  if (!text) return;
  const v = await hasVoice(lang);
  const o: Speech.SpeechOptions = { rate: 0.95 };
  if (v === false) raiseHint(lang); else o.language = TTS_TAG[lang];
  if (opts?.interrupt) await Speech.stop().catch(() => {});
  Speech.speak(text, o);
}
export const stopSpeaking = () => Speech.stop().catch(() => {});

/** The text a bubble shows / replays: translated `shown`, or the original. */
export const msgText = (m: Msg, original = false) => (original ? m.text : m.shown || m.text);

/* ---- announcing new owner messages ---- */
type Last = { t: number; id: string };
let chain: Promise<unknown> = Promise.resolve();
const spokenIds = new Set<string>();

/** Vibrate + (if switched on) speak owner messages not announced before. Returns the new ones.
    `prefix` is the localised "Message from <name>" said before each message. */
export function announce(msgs: Msg[], lang: Lang, prefix: string): Promise<Msg[]> {
  const run = chain.then(() => doAnnounce(msgs, lang, prefix));
  chain = run.catch(() => null);
  return run;
}
async function doAnnounce(msgs: Msg[], lang: Lang, prefix: string): Promise<Msg[]> {
  await readLoaded;
  const owner = msgs.filter(m => m.from === "owner").sort((a, b) => a.t - b.t);
  if (!owner.length) return [];
  let last: Last | null = null;
  try { const raw = await AsyncStorage.getItem(LAST_KEY); last = raw ? JSON.parse(raw) : null; } catch {}
  // First run on this phone: only what the driver has not read yet. After that: anything newer.
  const fresh = owner.filter(m => !spokenIds.has(m.id) && (last ? m.t > last.t && m.id !== last.id : !m.read_driver));
  const newest = owner[owner.length - 1];
  if (!last || newest.t > last.t) await AsyncStorage.setItem(LAST_KEY, JSON.stringify({ t: newest.t, id: newest.id })).catch(() => {});
  fresh.forEach(m => spokenIds.add(m.id));
  if (!fresh.length) return [];
  Vibration.vibrate(400);
  if (readAloud) for (const m of fresh) await speak(`${prefix}: ${msgText(m)}`, lang);
  return fresh;
}
export { asLang };
