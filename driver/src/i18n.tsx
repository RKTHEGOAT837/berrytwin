/* 13 languages (docs/CONTRACT.md → "Languages (v2.3) — every app"), very simple words.
   The tables live in src/locales/<code>.ts. en.ts is the master: every other table is typed
   `Dict` = Record<keyof en, string>, so a missing or extra key fails `tsc`.
   Urdu is right-to-left: use `dirStyle` (or `dirText` for centred text) from useT() on text;
   the layout itself stays left-to-right. */
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { I18nManager, NativeModules, Platform, TextStyle } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import en, { Dict, Key } from "./locales/en";
import hi from "./locales/hi";
import bn from "./locales/bn";
import mr from "./locales/mr";
import te from "./locales/te";
import ta from "./locales/ta";
import gu from "./locales/gu";
import ur from "./locales/ur";
import kn from "./locales/kn";
import or from "./locales/or";
import ml from "./locales/ml";
import pa from "./locales/pa";
import asm from "./locales/as";

export type { Key };
export type Lang = "en" | "hi" | "bn" | "mr" | "te" | "ta" | "gu" | "ur" | "kn" | "or" | "ml" | "pa" | "as";

/** Picker order, native name, speech (TTS) locale — as in CONTRACT.md. */
export const LANGS: { id: Lang; label: string; tts: string; rtl?: boolean }[] = [
  { id: "en", label: "English", tts: "en-IN" },
  { id: "hi", label: "हिन्दी", tts: "hi-IN" },
  { id: "bn", label: "বাংলা", tts: "bn-IN" },
  { id: "mr", label: "मराठी", tts: "mr-IN" },
  { id: "te", label: "తెలుగు", tts: "te-IN" },
  { id: "ta", label: "தமிழ்", tts: "ta-IN" },
  { id: "gu", label: "ગુજરાતી", tts: "gu-IN" },
  { id: "ur", label: "اردو", tts: "ur-IN", rtl: true },
  { id: "kn", label: "ಕನ್ನಡ", tts: "kn-IN" },
  { id: "or", label: "ଓଡ଼ିଆ", tts: "or-IN" },
  { id: "ml", label: "മലയാളം", tts: "ml-IN" },
  { id: "pa", label: "ਪੰਜਾਬੀ", tts: "pa-IN" },
  { id: "as", label: "অসমীয়া", tts: "as-IN" }
];
const CODES = LANGS.map(l => l.id);
export const isLang = (v: unknown): v is Lang => typeof v === "string" && (CODES as string[]).includes(v);
export const langLabel = (l: string) => LANGS.find(x => x.id === l)?.label || l;
export const isRtl = (l: string) => !!LANGS.find(x => x.id === l)?.rtl;

const TABLES: Record<Lang, Dict> = { en, hi, bn, mr, te, ta, gu, ur, kn, or, ml, pa, as: asm };

/** Translate outside React (background task, notifications). */
export function tr(lang: string, k: Key, v?: Record<string, string | number>) {
  let s = (isLang(lang) && TABLES[lang][k]) || en[k];
  if (v) for (const [a, b] of Object.entries(v)) s = s.split(`{${a}}`).join(String(b));
  return s;
}

// Dev check: every translation keeps the same {placeholders} as English.
if (__DEV__) {
  const ph = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join(",");
  for (const [code, table] of Object.entries(TABLES))
    for (const k of Object.keys(en) as Key[])
      if (ph(table[k]) !== ph(en[k])) console.warn(`i18n: ${code}.${k} placeholders differ from en`);
}

/** The phone's language if we support it, else English. No native module needed. */
function deviceLang(): Lang {
  const tags: string[] = [];
  try {
    if (Platform.OS === "android") {
      const c: any = (I18nManager as any).getConstants?.() || NativeModules.I18nManager || {};
      if (c.localeIdentifier) tags.push(c.localeIdentifier);
    } else {
      const s: any = NativeModules.SettingsManager?.settings || {};
      if (Array.isArray(s.AppleLanguages)) tags.push(...s.AppleLanguages);
      if (s.AppleLocale) tags.push(s.AppleLocale);
    }
  } catch {}
  try { tags.push(Intl.DateTimeFormat().resolvedOptions().locale); } catch {}
  for (const tag of tags) {
    const code = String(tag || "").toLowerCase().split(/[-_]/)[0];
    if (code === "ory") return "or";                     // some phones report Odia as "ory"
    if (code === "pan") return "pa";
    if (isLang(code)) return code;
  }
  return "en";
}

/** Right-to-left text style for Urdu. letterSpacing 0 keeps the Arabic letters joined. */
const RTL_TEXT: TextStyle = { writingDirection: "rtl", textAlign: "right", letterSpacing: 0 };
const RTL_TEXT_CENTER: TextStyle = { writingDirection: "rtl", letterSpacing: 0 };
const NONE: TextStyle = {};

type Ctx = {
  lang: Lang; setLang: (l: Lang) => void; t: (k: Key, v?: Record<string, string | number>) => string;
  rtl: boolean;
  /** text style for the current language: right-aligned RTL for Urdu, nothing otherwise */
  dirStyle: TextStyle;
  /** like dirStyle but keeps the text's own alignment (for centred text) */
  dirText: TextStyle;
};
const I18n = createContext<Ctx>({ lang: "en", setLang: () => {}, t: k => en[k], rtl: false, dirStyle: NONE, dirText: NONE });
export const QUICK_KEY = { ok: "q_ok", reached: "q_reached", traffic: "q_traffic", delay: "q_delay", stopped: "q_stopped", problem: "q_problem", call_me: "q_call_me" } as const;
export const LANG_KEY = "btd.lang";

/** The saved language (for code outside React, e.g. the GPS notification). */
export async function savedLang(): Promise<Lang> {
  const v = await AsyncStorage.getItem(LANG_KEY).catch(() => null);
  return isLang(v) ? v : deviceLang();
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setL] = useState<Lang>(deviceLang);
  useEffect(() => { AsyncStorage.getItem(LANG_KEY).then(v => { if (isLang(v)) setL(v); }).catch(() => {}); }, []);
  const value = useMemo<Ctx>(() => {
    const rtl = isRtl(lang);
    return {
      lang, rtl,
      setLang: (l: Lang) => { setL(l); AsyncStorage.setItem(LANG_KEY, l).catch(() => {}); },
      t: (k, v) => tr(lang, k, v),
      dirStyle: rtl ? RTL_TEXT : NONE,
      dirText: rtl ? RTL_TEXT_CENTER : NONE
    };
  }, [lang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}
export const useT = () => useContext(I18n);

/** Direction for text whose language we don't know (e.g. a message): RTL if it has Arabic script. */
export const textDir = (s: string): TextStyle => (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s) ? RTL_TEXT : NONE);
