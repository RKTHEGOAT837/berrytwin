# BerryTwin Driver (Android + iPhone)

The truck driver's app. It does **one thing**: join the trip and show its status.

- **Walkthrough** (first run, re-open with **?**): 5 big steps — hotspot ON (2.4 GHz /
  "Maximise Compatibility"), type the trip code, allow location "all the time", watch the berries,
  owner's messages (read aloud; reply with a quick reply, typing or the keyboard mic). Skip on every step.
- **Languages (v2.3)**: all 13 from docs/CONTRACT.md (en hi bn mr te ta gu ur kn or ml pa as), picked from a
  globe button (native names, current one ticked) on the walkthrough, Join and the Status header. Default =
  the phone's language if supported, else English. Tables in `src/locales/*.ts` (`en.ts` is the master;
  `tsc` fails if a key is missing). Urdu text is right-to-left (`dirStyle` from `useT()`), layout stays LTR. **Watch setup video**
  plays `https://berrytwin.netlify.app/media/berry-setup.mp4` in-app (expo-av) and falls back to the browser.
- **Join**: 6-character code from the owner (auto uppercase) + name + phone (required, ≥ 10 digits) + UI language →
  `POST /api/driver/join`. The `driver_token` is kept in the secure store.
- **Status** (the only main screen): trip name, from → to, vehicle; **Recording route** (GPS on/off,
  last fix, points waiting to send); **Hotspot** reminder; every berry on the trip (label, online / last seen,
  battery, hotspot OK / LOST since hh:mm) from `GET /api/driver/trip` every 60 s and on pull-down;
  **Connect by Bluetooth** per berry (scans for the BerryTwin service, picks the berry by its advertised
  name `BerryTwin-XXXXXXXX`, otherwise asks, strongest signal first) → time sync, live INFO (battery,
  readings not sent, hotspot link) and, if the berry has unsent readings and lost the hotspot,
  **Send readings now** (BLE `dump` → `POST /api/driver/upload/<id>` in chunks of 2000 → BLE `ack` only after
  the server accepted them). `POST /api/driver/ble` heartbeats every 60 s while connected (and `connected:false`
  on disconnect). **Keep screen on** switch. **End my trip** (confirmation → `POST /api/driver/leave`).
- **Messages** (v2.2, `src/screens/Messages.tsx`, `src/speech.ts`): chat with the owner. Owner messages arrive
  already translated into the driver's language (`shown`, "Translated · show original"), are **read aloud**
  (expo-speech, hi-IN / gu-IN / en-IN, "Message from <owner>: …"; falls back to the phone's default voice with a
  one-time hint) and vibrate. Speaker button on every bubble; "Read messages aloud" switch (default on).
  Big one-tap quick replies (`quick` ids ok, reached, traffic, delay, stopped, problem, call_me) + text box
  (keyboard mic for speaking). Polls `GET /api/driver/messages?since=` every 8 s while open; the Status screen's
  60 s `/driver/trip?lang=` poll fetches and speaks new ones when `unread` > 0 and shows a banner + badge.
  The last spoken message is kept in AsyncStorage, so nothing is spoken twice. **My details** sheet edits
  name/phone (`POST /api/driver/profile`); changing the language posts `{lang}` too.
- **GPS**: starts right after joining (Android foreground-service notification
  "BerryTwin is recording the trip"; iOS background location). Fixes every ~10 s / 20 m are buffered in
  AsyncStorage and sent to `POST /api/driver/gps` every 60 s (from the background task and from a
  foreground timer), so dead zones are filled in later. If the app is killed, recording restarts at the
  next launch. Recording stops when the trip is over (`/driver/trip` says `status:"done"`, or any driver call
  answers 401/410) or the driver ends it.

Code: `src/App.tsx` (flow), `src/screens/{Walkthrough,Join,Status,Messages,VideoModal}.tsx`, `src/api.ts`, `src/speech.ts`,
`src/gps.ts` (background task), `src/ble.ts` (Berry over react-native-ble-plx), `src/i18n.tsx` + `src/locales/`, `src/theme.ts`.
Protocol and endpoints: `../docs/CONTRACT.md`.

| | |
|---|---|
| App name | BerryTwin Driver, version 2.2.0 (Android versionCode 3) |
| Bundle id / package | `in.khetlabs.berrytwin.driver` (iOS + Android) |
| Scheme | `berrytwindriver://` |
| Expo | SDK 52, React Native 0.76.9, TypeScript |
| Server | `BERRYTWIN_URL` env (default https://berrytwin.netlify.app) |

## Build in the cloud (no Android Studio / Xcode needed)

```bash
cd driver
npm install
npx eas login                       # the owner's Expo account
npx eas init                        # once; prints the project id
export EAS_PROJECT_ID=<that id>     # also add it under the project's EAS environment variables

npx eas build -p android --profile preview      # installable .apk (share the link / QR)
npx eas build -p android --profile production   # .aab for Google Play
npx eas build -p ios --profile production       # needs an Apple Developer account; EAS handles certificates
npx eas submit -p ios                           # → TestFlight / App Store
```

Over-the-air JavaScript updates (same version only): `npm run update -- "fix text"`.
Change `version` in `app.config.ts` (and build again) for any native change.

## Build locally (alternative)

Android (Android Studio + JDK 17 installed):

```bash
npx expo prebuild --platform android --clean
npx expo run:android --variant release        # or open ./android in Android Studio → Build → APK
```

iPhone (a Mac with Xcode): `npx expo prebuild --platform ios --clean && npx expo run:ios --configuration Release`
(or open `ios/BerryTwinDriver.xcworkspace` in Xcode, pick your team, Archive).

Development on a phone: this app uses native Bluetooth and background location, so **Expo Go is not enough** —
use a development build (`npx eas build -p android --profile preview` then `npx expo start`), or `npx expo run:android`.

## Testing checklist on real phones

1. First run: walkthrough shows, the language picker switches text (try ur for right-to-left), video plays (and "Open in browser" works).
2. Join with a code made by the owner (`Trips → Driver code`). Wrong code shows the server message.
3. Allow location "all the time" → the notification appears (Android) / blue pill (iOS); lock the phone for 10 min,
   check the owner's live map moves every minute. Airplane mode for 5 min → "Waiting to send" grows, then drains.
4. Turn the hotspot off → after ~16 min the berry shows **Hotspot LOST**; Connect by Bluetooth → Send readings now →
   "readings not sent" goes to 0 and the owner sees the readings.
5. Owner ends the trip → the app returns to the Join screen with "This trip has ended".
