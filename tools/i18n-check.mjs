// Checks the dictionaries in site/assets/i18n/ against en.json: missing and extra keys,
// placeholder ({n0}, {x0}) and markup (<1>…</1>, <2/>) mismatches, untranslated values,
// and that the desktop app's bundled copies (desktop/ui/i18n/*.js) match.
// node tools/i18n-check.mjs        exit code 1 when something is wrong
import fs from "node:fs";
import path from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const DIR = path.join(ROOT, "site/assets/i18n");
const LANGS = ["hi", "bn", "mr", "te", "ta", "gu", "ur", "kn", "or", "ml", "pa", "as"];
// words that stay in Latin letters in every language
const KEEP = /^(?:[\s\p{P}\p{S}\d]|\{[nx]\d*\}|<\/?\d+\/?>|BerryTwin|Wi-Fi|Bluetooth|GPS|OTA|CSV|APK|USB|USB-C|BLE|API|JSON|SHA-256|ESP32|BOOT|RESET|ERASE|Electron|Windows|macOS|Mac|Android|iPhone|WhatsApp|Brevo|Netlify|Expo|EAS|Safari|Chrome|Edge|Play|Store|ID|KB|MB|GHz|dBm|g|°C|km|km\/h|min|ms|s|h|d|m|LED|INFO|RESP|JSON|BT-XXXX-XXXX-XXXX|BerryTwin-XXXX|XXXX|xxxx|Electron|HTTP|URL|UTC|IST|OK|A–D|Ctrl|Cmd|F5|PNG|MP4|bin|\.bin|exe|dmg|SIM|Hz|MyMemory|Leaflet|OpenStreetMap|GitHub|Pages|Netlify|BREVO_API_KEY|BREVO_SENDER_EMAIL|BERRYTWIN_SUPPORT_EMAIL|BerryTwin\.ino\.bin|BerryTwin Driver|Driver|Owner|Setup|Esc|Enter|Tab|v\d.*|0x\w+|esptool|esptool-js|Web Serial|Web Bluetooth|MPU|C3|PSRAM|RSSI|NVS|SPIFFS|LittleFS|MAC|IP|UUID|CRC|FW|HW|Beta|Stable)+$/u;
const en = JSON.parse(fs.readFileSync(path.join(DIR, "en.json"), "utf8"));
const keys = Object.keys(en);
const ph = s => (s.match(/\{[nx]\d*\}/g) || []).sort().join(",");
const tags = s => (s.match(/<\/?\d+\/?>/g) || []).map(t => t.replace(/\//g, "") + (t.endsWith("/>") ? "/" : t.startsWith("</") ? "c" : "o")).sort().join(",");
let bad = 0;
const report = [];
for (const l of LANGS) {
  const f = path.join(DIR, l + ".json");
  if (!fs.existsSync(f)) { report.push(`${l}: MISSING FILE`); bad++; continue; }
  let d; try { d = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { report.push(`${l}: bad JSON ${e.message}`); bad++; continue; }
  const missing = keys.filter(k => !(k in d) || typeof d[k] !== "string" || !d[k].trim());
  const extra = Object.keys(d).filter(k => !(k in en));
  const phx = keys.filter(k => k in d && ph(k) !== ph(d[k]));
  const tgx = keys.filter(k => k in d && tags(k) !== tags(d[k]));
  const same = keys.filter(k => d[k] === k && !KEEP.test(k));
  const p = [];
  if (missing.length) p.push(`${missing.length} missing (e.g. ${JSON.stringify(missing.slice(0, 3))})`);
  if (extra.length) p.push(`${extra.length} extra (e.g. ${JSON.stringify(extra.slice(0, 3))})`);
  if (phx.length) p.push(`${phx.length} placeholder mismatches (e.g. ${phx.slice(0, 3).map(k => JSON.stringify(k) + " → " + JSON.stringify(d[k])).join("; ")})`);
  if (tgx.length) p.push(`${tgx.length} markup mismatches (e.g. ${tgx.slice(0, 3).map(k => JSON.stringify(k) + " → " + JSON.stringify(d[k])).join("; ")})`);
  if (same.length) p.push(`${same.length} left in English (e.g. ${JSON.stringify(same.slice(0, 5))})`);
  // desktop bundled copy
  const bf = path.join(ROOT, "desktop/ui/i18n", l + ".js");
  if (!fs.existsSync(bf)) p.push("desktop copy missing");
  else { const txt = fs.readFileSync(bf, "utf8"); const j = txt.slice(txt.indexOf("=", txt.indexOf("[")) + 1).replace(/;\s*$/, ""); try { if (JSON.stringify(JSON.parse(j)) !== JSON.stringify(d)) p.push("desktop copy out of date"); } catch { p.push("desktop copy unreadable"); } }
  if (p.length) { bad++; report.push(`${l}: ` + p.join(" · ")); } else report.push(`${l}: ok (${keys.length} strings)`);
}
console.log(`en.json: ${keys.length} strings (${keys.filter(k => /\{[nx]\d*\}/.test(k)).length} with placeholders, ${keys.filter(k => /<\d/.test(k)).length} with markup)`);
console.log(report.join("\n"));
process.exit(bad ? 1 : 0);
