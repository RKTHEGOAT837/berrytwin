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

/** Styles built from the active palette, rebuilt only when the theme changes. */
export function useStyles<T>(make: (c: Palette) => T): T {
  const c = useC();
  return useMemo(() => make(c), [c, make]);
}
