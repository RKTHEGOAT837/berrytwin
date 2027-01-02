/* KhetLabs design system v1.0 for the phone apps — the same values as site/assets/khetlabs.css.
   ONE FILE, FOUR APPS: BerryTwin (mobile/, driver/) and FeedGuard (mobile/, dairy/) keep identical copies.
   The master copy is RKTHEGOAT837/berrytwin mobile/src/khetlabs.ts; change it there and copy it unchanged.
   Each app's theme.ts builds its palette from these values and its brand accent. */

export const NEUTRAL = {
  light: { ink: "#0f172a", text: "#334155", muted: "#56657a", faint: "#94a3b8", line: "#e2e8f0", line2: "#f1f5f9", line3: "#cbd5e1", bg: "#f8fafc", card: "#ffffff" },
  dark: { ink: "#f1f5f9", text: "#cbd5e1", muted: "#94a3b8", faint: "#64748b", line: "#1e293b", line2: "#172033", line3: "#334155", bg: "#0b1220", card: "#111827" }
};

export const STATUS = {
  light: {
    ok: "#15803d", okBg: "#f0fdf4", okLine: "#bbf7d0",
    warn: "#b45309", warnBg: "#fffbeb", warnLine: "#fde68a",
    bad: "#b91c1c", badBg: "#fef2f2", badLine: "#fecaca",
    info: "#1d4ed8", infoBg: "#eff6ff", infoLine: "#bfdbfe",
    lost: "#6d28d9", lostBg: "#f5f3ff", lostLine: "#ddd6fe"
  },
  dark: {
    ok: "#4ade80", okBg: "#0f2a1a", okLine: "#14532d",
    warn: "#fbbf24", warnBg: "#2a1f0b", warnLine: "#78350f",
    bad: "#f87171", badBg: "#2a1214", badLine: "#7f1d1d",
    info: "#60a5fa", infoBg: "#0f1d33", infoLine: "#1e3a8a",
    lost: "#a78bfa", lostBg: "#1d1533", lostLine: "#4c1d95"
  }
};

/** Brand accents: `acc` for primary buttons and links, `accDown` when pressed, `onAcc` for text on it. */
export const BRAND = {
  berrytwin: { light: { acc: "#be123c", accDown: "#9f1239", accSoft: "#fff1f2", onAcc: "#ffffff" }, dark: { acc: "#f43f5e", accDown: "#e11d48", accSoft: "#2a1219", onAcc: "#ffffff" } },
  feedguard: { light: { acc: "#166534", accDown: "#14532d", accSoft: "#f0fdf4", onAcc: "#ffffff" }, dark: { acc: "#4ade80", accDown: "#86efac", accSoft: "#0f2a1a", onAcc: "#052e16" } }
};

/** Type scale (px). Body text is 15, headings 600-650 weight. */
export const TYPE = { xs: 12, sm: 13, body: 15, lg: 17, title: 20, h1: 24 };
/** Corners: cards 12, buttons and fields 8, chips are fully round. */
export const RADIUS = { card: 12, control: 8, chip: 999 };
/** Smallest comfortable touch target. */
export const TOUCH = 44;
