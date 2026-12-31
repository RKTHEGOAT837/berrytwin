/* BerryTwin design tokens — same as the website and desktop app. */
export const C = {
  ink: "#0f172a", text: "#334155", muted: "#64748b", faint: "#94a3b8",
  line: "#e2e8f0", line2: "#f1f5f9", bg: "#f8fafc", card: "#ffffff",
  berry: "#be123c", dark: "#9f1239", soft: "#fff1f2",
  ok: "#15803d", okBg: "#f0fdf4", okLine: "#bbf7d0",
  warn: "#b45309", warnBg: "#fffbeb", warnLine: "#fde68a",
  bad: "#b91c1c", badBg: "#fef2f2", badLine: "#fecaca",
  info: "#1d4ed8", infoBg: "#eff6ff", infoLine: "#bfdbfe",
  lost: "#6d28d9", lostBg: "#f5f3ff", lostLine: "#ddd6fe",
  leaf: "#15803d"      // legacy name for "ok"
};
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
