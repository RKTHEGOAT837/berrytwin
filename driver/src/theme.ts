/* BerryTwin design tokens — the shared KhetLabs theme (khetlabs.ts), same as the website and desktop app.
   LIGHT and DARK match the website's light and dark (prefers-color-scheme) tokens.
   The app follows the phone's theme: read the active palette with useC(). */
import { useMemo } from "react";
import { useColorScheme } from "react-native";

import { NEUTRAL, STATUS, BRAND, RADIUS } from "./khetlabs";

const palette = (m: "light" | "dark") => {
  const b = BRAND.berrytwin[m];
  return {
    ...NEUTRAL[m], ...STATUS[m],
    berry: b.acc, dark: b.accDown, soft: b.accSoft, onAcc: b.onAcc,
    leaf: STATUS[m].ok,   // legacy name for "ok"
    isDark: m === "dark"
  };
};
export const LIGHT = palette("light");
export type Palette = typeof LIGHT;
export const DARK: Palette = palette("dark");

/** Light palette, for code outside React components. Components use useC(). */
export const C: Palette = LIGHT;

/** The active palette; re-renders when the phone switches between light and dark. */
export function useC(): Palette {
  return useColorScheme() === "dark" ? DARK : LIGHT;
}

/** Styles built from the active palette, rebuilt only when the theme changes:
    `const s = useStyles(makeStyles)` with `const makeStyles = (C: Palette) => StyleSheet.create({...})`. */
export function useStyles<T>(make: (c: Palette) => T): T {
  const c = useC();
  return useMemo(() => make(c), [c, make]);
}

export const R = RADIUS.card;          // cards
export const RB = RADIUS.control;         // buttons, inputs
export const shadow = { shadowColor: "#0f172a", shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 };
export const VIDEO_URL = "https://berrytwin.netlify.app/media/berry-setup.mp4";
export const POSTER_URL = "https://berrytwin.netlify.app/media/berry-setup.jpg";

/** Server times are ms (Date.now()); berry times are unix seconds. Accept both. */
export const toMs = (t: number | null | undefined) => (t == null ? null : t < 1e12 ? t * 1000 : t);
export const hhmm = (ms: number | null | undefined) => {
  if (!ms) return "—";
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
