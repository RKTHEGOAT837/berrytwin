# BerryTwin design

BerryTwin has one consistent **red and white** look on every screen: the website, the web apps, the admin portal, the Android and iPhone apps, the Windows and Mac apps, the emails and the documents.

| Part | File |
|---|---|
| Website, web apps, admin portal, desktop app screens | `site/assets/bt-theme.css` (copy in `desktop/ui/bt-theme.css`), loaded last on every page |
| Phone apps | `mobile/src/brand.ts` and `driver/src/brand.ts` (identical copies), read by each app's `theme.ts` |
| Emails | `mailShell()`, `mailButton()`, `mailQuote()` in `netlify/functions-src/core.mjs` |
| Documents (PDF) | `docs/template/brand-doc.css` and `tools/make-doc.mjs --brand berrytwin` |

## The look

- White screens. BerryTwin red `#be123c` is the only brand colour: primary buttons, links, the open page in the menu, the selected tab, focus rings, charts, badges and document headings.
- Text and lines are rose-tinted greys (`#1c1416` text, `#f3e3e6` lines). No navy, black or other coloured panels.
- Status colours (green fine, amber use first or warning, red problem, blue learning) appear only as a small marker with an icon and a word.
- Inter, 15 px text, headings weight 600 to 650; 8 px corners on buttons and fields, 12 px on cards; no decorative motion.
- Light is the default everywhere. The web pages keep a dark option in the theme button; the phone apps always use the light look.

Change the colours in `bt-theme.css` and `brand.ts` together, and keep the two `brand.ts` copies identical.
