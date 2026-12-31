/* BerryTwin design tokens — same as the website and desktop app.
   LIGHT and DARK match the website's light and dark (prefers-color-scheme) tokens.
   The app follows the phone's theme: read the active palette with useC(). */
import { useMemo } from "react";
import { useColorScheme } from "react-native";

export const LIGHT = {
  ink: "#0f172a", text: "#334155", muted: "#64748b", faint: "#94a3b8",
  line: "#e2e8f0", line2: "#f1f5f9", bg: "#f8fafc", card: "#ffffff",
  berry: "#be123c", dark: "#9f1239", soft: "#fff1f2",
  ok: "#15803d", okBg: "#f0fdf4", okLine: "#bbf7d0",
  warn: "#b45309", warnBg: "#fffbeb", warnLine: "#fde68a",
  bad: "#b91c1c", badBg: "#fef2f2", badLine: "#fecaca",
  info: "#1d4ed8", infoBg: "#eff6ff", infoLine: "#bfdbfe",
  lost: "#6d28d9", lostBg: "#f5f3ff", lostLine: "#ddd6fe",
  leaf: "#15803d",     // legacy name for "ok"
  isDark: false
};
export type Palette = typeof LIGHT;

export const DARK: Palette = {
  ink: "#f1f5f9", text: "#cbd5e1", muted: "#94a3b8", faint: "#64748b",
  line: "#1e293b", line2: "#172033", bg: "#0b1220", card: "#111827",
  berry: "#f43f5e", dark: "#e11d48", soft: "#2a1219",
  ok: "#4ade80", okBg: "#0f2a1a", okLine: "#14532d",
  warn: "#fbbf24", warnBg: "#2a1f0b", warnLine: "#78350f",
  bad: "#f87171", badBg: "#2a1214", badLine: "#7f1d1d",
  info: "#60a5fa", infoBg: "#0f1d33", infoLine: "#1e3a8a",
  lost: "#a78bfa", lostBg: "#1d1533", lostLine: "#4c1d95",
  leaf: "#4ade80",
  isDark: true
};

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

export const R = 8;          // cards
export const RB = 6;         // buttons, inputs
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
