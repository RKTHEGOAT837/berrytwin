# KhetLabs design system

BerryTwin and FeedGuard share one maintained theme, so the websites, web apps, phone apps, desktop apps, emails and documents look like one company.

| Part | File | Master copy |
|---|---|---|
| Websites, web apps, admin portals, desktop app screens | `site/assets/khetlabs.css` (and `desktop/ui/khetlabs.css`) | RKTHEGOAT837/berrytwin `site/assets/khetlabs.css` |
| Phone apps (Android and iPhone) | `mobile/src/khetlabs.ts` (and `driver/` or `dairy/`) | RKTHEGOAT837/berrytwin `mobile/src/khetlabs.ts` |
| Emails | `mailShell()` in `netlify/functions-src/core.mjs` | same layout in both repos; only `MAIL_BRAND` differs |
| Documents (PDF) | `docs/template/khetlabs-doc.css`, `tools/make-doc.mjs` | RKTHEGOAT837/berrytwin |

**Rule:** change the master copy, then copy the file unchanged into the other places. Never edit a copy on its own.

## The look

- Inter, 15 px body text, headings weight 600 to 650.
- Slate neutrals (`#0f172a` ink, `#334155` text, `#56657a` muted, `#e2e8f0` lines, `#f8fafc` page).
- One accent per product: BerryTwin `#be123c`, FeedGuard `#166534`. `theme.js` sets `<html data-brand>`, which picks it.
- 8 px corners on buttons and fields, 12 px on cards, 1 px hairlines, a light shadow.
- Status is a small coloured marker (a 3 px edge or a dot) with an icon and a word. Cards are never filled with colour.
- No decorative motion: nothing floats, glows, pulses or scrolls by itself.
- Light and dark follow the device; both pass WCAG AA contrast (checked by `test/ui-site.py` in FeedGuard).

## Documents

```
node tools/make-doc.mjs report.md --brand berrytwin|feedguard|khetlabs --kicker "Report"
```

The first `# Heading` becomes the title; every page gets the company footer and page numbers.
