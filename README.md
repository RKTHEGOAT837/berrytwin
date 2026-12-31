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

## Berry hardware (final colour print design)

The print files and the assembly guide are in `hardware/print-files/` (from `BerryTwin_Color_Print_Files.zip`): read `Print and Assembly Notes.md` and `Final Assembly Guide.md`.

| Part | Material | Size (mm) |
|---|---|---|
| Body (outer strawberry) | Red PETG | 64.9 × 64.9 × 59.0 |
| Calyx lid | Green PETG | 60.7 × 61.5 × 4.5 |
| Lid locating ring | Green PETG | 50.4 × 50.4 × 3.5 |
| Electronics tray | Green PETG | 42.0 × 33.5 × 23.8 |
| Lid sensor backing plate | Green PETG | 37.3 × 37.3 × 1.8 |
| Pressure button | Green TPU | 13.3 × 13.3 × 3.3 |

Print at 0.16 mm layers with five walls (PETG), and use the 0.20 mm flexible profile for the TPU button. All six STLs are watertight.

**Wiring:**

| Signal | Connection |
|---|---|
| Power | LiPo → charger → switch → 3.3 V regulator; everything on 3.3 V |
| Motion sensor | SDA GPIO6, SCL GPIO7 |
| Temperature | DQ GPIO4, 4.7 kΩ pull-up |
| Pressure | GPIO3: 10 kΩ to 3.3 V, 10 kΩ to GND, with the force sensor and 100 nF from GPIO3 to GND. **A press lowers the voltage.** |
| LED / BOOT | GPIO8 (active low) / GPIO9 |

There is **no battery measurement** in this design (`BAT_SENSE 0`), so the apps show battery as "Not measured". To add it, put a 100k/100k divider from the cell to GPIO1 and set `BAT_SENSE 1`. **Switch the berry off before charging.**

**Squeeze calibration:** defaults are 2150 raw unloaded and 400 at a firm press. Calibrate each berry with the lid closed: "empty" (unloaded), then "full" (your reference press), in the app's Bluetooth tools or the desktop Config editor. Firmware 2.2 converts old 2.1 defaults automatically.

## Berry firmware

Current version: **2.2.0** (`site/firmware/berrytwin-2.2.0.bin`).

Build with Arduino IDE 2 or arduino-cli:
- Board ESP32C3 Dev Module, USB CDC On Boot **Enabled**.
- Partition scheme **Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)**.
- Libraries: NimBLE-Arduino 2.x, OneWire, DallasTemperature, ArduinoJson 7.
- Change `FW_VERSION` for every release.

**Pairing without Bluetooth (iPhone):**
1. Hold BOOT for 2 s. That opens Bluetooth pairing for 2 minutes, plus a Wi-Fi setup network for 10 minutes.
2. Join **BerryTwin-XXXX** (password `berrytwin`). A setup page opens at 192.168.4.1. It shows a 6-digit code and asks for the hotspot details.
3. Once the berry reaches the internet, it registers the code (`POST /api/devices/claim`). The owner types the code in the app (`POST /api/devices/pair-code`).

**Firmware updates:**
- **Over Wi-Fi (every phone):** "Update over Wi-Fi" sets `fw_pending` (`POST /api/devices/<id>/ota-wifi`). At its next sync the berry downloads the file over HTTPS, checks size and SHA-256, installs it and restarts.
- **Over Bluetooth:** Android, Windows and Mac.

**First flash:** use the USB setup tool in the Windows/Mac app.

**BLE:** see `docs/CONTRACT.md`. Notifications are at most 244 bytes; read INFO for the full status.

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

## Trip simulator (test tool)
`https://berrytwin.netlify.app/driver/sim/` plays a whole delivery on the live servers: it acts as the driver's phone (GPS)
and as 1–4 virtual berries (knocks, squeeze, temperature, hotspot syncs and a hotspot drop-out). Pair the virtual berries in
the owner app with their Wi-Fi codes, start a trip with them, enter the driver code on the page and press Play.
`test/sim.mjs` checks the page end to end against the local test server.
