# BerryTwin — the whole platform

BerryTwin is a strawberry-shaped logger that rides in a punnet and records knocks, squeeze and temperature. The driver's phone records GPS, and the app puts every event on a map. It is built the same way as Green Vision: a company website, apps for every device, an admin portal, email, and over-the-air (OTA) updates for both the apps and the berry firmware.

| Part | Folder | What it is |
|---|---|---|
| Website + web app + admin portal | `site/` | Static pages on Netlify: `/` company site, `/app/` the app, `/admin/` the admin portal, `/support/`, `/download/`, `/legal/` |
| Backend API | `netlify/functions-src/api.mjs` → bundled to `netlify/functions/api.mjs` | One Netlify Function at `/api/*`, storage in Netlify Blobs (store `berrytwin`), email through Brevo |
| Berry firmware | `firmware/BerryTwin/` | ESP32-C3 (Arduino-ESP32 3.1.3, NimBLE 2.3.4, ArduinoJson 7). Compiled build: `site/firmware/berrytwin-2.0.0.bin` |
| Windows + Mac app | `desktop/` | Electron 33: owner dashboard + full developer tools (BLE console, live sensors, config, hotspot, log dump, OTA from cloud or local .bin, USB flasher, serial monitor, trip simulator, API tester). Installer self-update. |
| Owner phone app "BerryTwin" (Android + iPhone) | `mobile/` | Expo SDK 52: native walkthrough + setup video + WebView of the owner app + native Bluetooth + EAS Update. For viewing. |
| Driver phone app "BerryTwin Driver" (Android + iPhone) | `driver/` | Expo SDK 52 native app: join with the 6-letter trip code, background GPS every 60 s, berry status, Bluetooth "send readings now". Nothing else. |
| Setup video | `site/media/berry-setup.mp4` | Shown in every app (Help / walkthrough) |
| Shared contract | `docs/CONTRACT.md` | API, Bluetooth, timings all apps follow |
| Tests | `test/` | `server.mjs` (local server, fake Blobs + fake Brevo), `e2e.mjs` (33 API checks), `ui.py` / `ui2.py` (screenshots) |

Live address: **https://berrytwin.netlify.app** (Netlify project `berrytwin`, team rishabhkkhara).

## v2.1: drivers, live tracking, hotspot loss

- **Every 8 minutes:** berries sync over the driver's hotspot (`upload_interval_s` 480), and the owner apps refresh live views.
- **Driver phone:** sends GPS every 60 s, so the live map follows the truck.
- **Trip codes:** the owner taps **Driver code** on a live trip and sends the 6-letter code on WhatsApp. The driver enters it in BerryTwin Driver. The code dies when the trip ends.
- **Hotspot loss:** when the berry can't reach the hotspot, it logs a row with flag 4, then flag 8 when it reconnects. The server also flags gaps longer than 16 minutes between syncs. The trip shows each loss in purple on the map, in a "Hotspot connection" table, and as offline minutes per berry.

## How the pieces talk

```
 berry (ESP32-C3) ──Wi-Fi via driver's hotspot──► POST /api/ingest      (readings in, settings + "new firmware?" back)
        ▲
        └──Bluetooth LE──► phone app / Windows app / Chrome
                            • pair (BOOT 2 s → device token)        • hotspot name + password (never sent to the cloud)
                            • settings, clock, log download          • firmware OTA (SHA-256 checked by app AND berry)
 phone app ──GPS (background)──► POST /api/trips/<id>/gps
 every app ◄──► /api (sessions from emailed 6-digit codes)     admin portal ◄──► /api/admin/* (separate 12 h sessions)
```

## Netlify setup (once)

1. **Visitor access:** Project configuration → Access & security → Visitor access → turn off the Netlify team login, or customers can't open the site.
2. **Environment variables** (scope: Functions), then redeploy:
   - `BREVO_API_KEY`: Brevo → SMTP & API → API keys (paste it yourself; never in code or chat)
   - `BREVO_SENDER_EMAIL`: a sender verified in Brevo → Senders
   - `BERRYTWIN_SUPPORT_EMAIL`: support inbox; **this address is the admin portal owner**
3. **Brevo:** Security → Authorised IPs → turn it **off**. Netlify has no fixed IP, and this setting is the usual reason sign-in codes never arrive. Admin → Email → "Check + send test" confirms it works.

## Deploying

Upload the contents of this folder (minus `node_modules`, `test`, `mobile`, `desktop`) to Netlify (drag and drop on the Deploys page, or `netlify deploy --prod` from a logged-in PC). After editing `netlify/functions-src/api.mjs`, run `npm i && npm run bundle` first.

## Over-the-air updates

| What | How it updates |
|---|---|
| Web app, and the screens in the Windows and phone apps | Every Netlify deploy. The apps load the live `/app/`, and a service worker keeps an offline copy. |
| Phone app JavaScript | `npx eas update --branch production --message "…"` (needs `EAS_PROJECT_ID` in `mobile/app.config.ts`) |
| Windows installer | Admin → App releases → Windows: version, https download URL and SHA-256. The app downloads it, checks the SHA-256, then installs. |
| Forcing an update | Raise **Minimum allowed** in Admin → App releases. Older apps show a blocking "Update required" screen. |
| In-app notice | Admin → App releases → In-app notice |
| **Berry firmware** | Admin → Firmware OTA → upload `BerryTwin.ino.bin` with a new version number (beta first, then stable). Every owner's app then shows "Update available". Tapping it downloads the file, checks its SHA-256 and sends it over Bluetooth; the berry checks the SHA-256 again before switching. |

## Berry firmware

Pins (ESP32-C3 SuperMini): MPU6050 SDA 6 / SCL 7 · DS18B20 4 (4.7 kΩ pull-up) · FSR-402 to GPIO3 with 10 kΩ to GND · battery via 100k/100k divider to GPIO1 · LED 8 (active low) · BOOT 9.

Build (Arduino IDE 2 or arduino-cli): board **ESP32C3 Dev Module**, USB CDC On Boot **Enabled**, Partition Scheme **Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)**. Libraries: NimBLE-Arduino 2.x, OneWire, DallasTemperature, ArduinoJson 7. Change `FW_VERSION` for every release.

First flash of a new board: the web app's **Account → USB setup tool** (Chrome/Edge or the Windows app) writes bootloader, partitions, boot_app0 and app at 0x0 / 0x8000 / 0xE000 / 0x10000, after checking each file's SHA-256. After that, updates go over Bluetooth.

**BLE service** `6e7b0001-…`: INFO (read/notify JSON), CMD (write JSON: `info time pairinfo wifi wifitest config calsq dump ack upload identify clear forget reboot`), RESP (notify), OTA_CTRL (`begin/end/abort`), OTA_DATA (write-without-response, acked every 4 KB).

**Log record** (16 bytes): time, peak g ×100, °C ×100, squeeze %, battery %, flags, boot id, sequence. Readings taken before the clock is set are stamped with time since boot and corrected once the phone or NTP sets the clock.

## Phone app builds

```bash
cd mobile && npm install
npx eas login            # your Expo account
npx eas init             # paste the printed id into EAS_PROJECT_ID in app.config.ts
npm run build:android    # APK for direct install (EAS cloud build)
npm run build:ios        # needs an Apple Developer account ($99/yr); then TestFlight
```
Or build locally on the laptop with Android Studio: `npx expo run:android --variant release`.

## Windows app build

```bash
cd desktop && npm install
npx electron-builder --win dir --x64       # makes release/win-unpacked
makensis -NOCD -DVERSION=2.0.0 build/installer.nsi   # makes release/BerryTwin-Setup-2.0.0.exe
```
Bump `version` in `desktop/package.json` and `-DVERSION`. Publish the .exe on a GitHub release, then enter its URL and SHA-256 in Admin → App releases.

## Kits

Admin → Kit codes → Generate. Each code (`BT-XXXX-XXXX-XXXX`) is shown **once**, and only its SHA-256 is stored. Print one inside each box. A code activates one kit (default 2 berry slots) on the first account that enters it.

## Honest status

- Everything above runs and passed tests locally (33 API checks, UI screenshots, firmware compiles to 1.43 MB).
- **Not yet tested on real hardware:** BLE pairing/OTA with a physical berry, the hotspot upload over TLS, and the battery estimate. Do a bench test before a field trip.
- Warning limits (3 g / 6 g, 0–10 °C, squeeze 40/70 %) are starting guesses until calibrated.
