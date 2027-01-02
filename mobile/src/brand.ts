/* BerryTwin theme v1.0 for the phone apps — the same colours as site/assets/bt-theme.css.
   One red and white look: white screens, BerryTwin red (#be123c) for buttons, links and the selected tab,
   rose-tinted greys for text and lines. The apps always use the light look, whatever the phone's setting.
   mobile/src and driver/src keep identical copies of this file; change both together. */

export const NEUTRAL = {
  light: { ink: "#1c1416", text: "#453b3d", muted: "#6b5a5e", faint: "#a1898e", line: "#f3e3e6", line2: "#fff5f6", line3: "#e9ccd2", bg: "#ffffff", card: "#ffffff" },
  dark: { ink: "#1c1416", text: "#453b3d", muted: "#6b5a5e", faint: "#a1898e", line: "#f3e3e6", line2: "#fff5f6", line3: "#e9ccd2", bg: "#ffffff", card: "#ffffff" }
};

export const STATUS = {
  light: {
    ok: "#15803d", okBg: "#f0fdf4", okLine: "#bbf7d0",
    warn: "#b45309", warnBg: "#fffbeb", warnLine: "#fde68a",
    bad: "#b91c1c", badBg: "#fef2f2", badLine: "#fecaca",
    info: "#1d4ed8", infoBg: "#eff6ff", infoLine: "#bfdbfe",
    lost: "#6d28d9", lostBg: "#f5f3ff", lostLine: "#ddd6fe"
  }
};

/** The brand colour: `acc` for primary buttons and links, `accDown` when pressed, `accSoft` for the selected row. */
export const BRAND = { acc: "#be123c", accDown: "#9f1239", accSoft: "#fff1f2", accLine: "#fecdd3", onAcc: "#ffffff" };

/** Type scale (px). Body text is 15, headings 600-650 weight. */
export const TYPE = { xs: 12, sm: 13, body: 15, lg: 17, title: 20, h1: 24 };
/** Corners: cards 12, buttons and fields 8. */
export const RADIUS = { card: 12, control: 8, chip: 999 };
/** Smallest comfortable touch target. */
export const TOUCH = 44;
