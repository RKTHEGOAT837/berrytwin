# BerryTwin — owner app (Android + iPhone)

Expo SDK 52 / React Native 0.76. Display name **BerryTwin**, bundle id / package `in.khetlabs.berrytwin`, version **2.1.0**.

Owners use this app to **view** trips, berries, the live map and reports. Drivers use the separate
**BerryTwin Driver** app (joins a trip with the 6-letter driver code and sends GPS).

## What is native vs. web
| Part | Where |
|---|---|
| Screens (dashboard, trips, live map, reports, accounts) | Web app `https://berrytwin.netlify.app/app/` in a WebView — updates with every site deploy |
| First-run walkthrough (5 slides, skippable) | `src/Walkthrough.tsx` — shown before the WebView loads; reopen with the red **?** button or by the page posting `{type:"walkthrough"}` |
| Setup video | `src/VideoScreen.tsx` (expo-video) streaming `/media/berry-setup.mp4`; opened from the walkthrough or `{type:"video"}` |
| Bluetooth to berries | `src/ble.ts` — `window.__btNative` bridge used by `site/app/ble.js` (NativeTransport) |
| Background GPS | `src/gps.ts` — secondary now (the Driver app records GPS); still answers `{type:"track"}` / `{type:"trackStop"}` |
| Refresh | Pull-to-refresh (iOS: WebView `pullToRefreshEnabled`; Android: `RefreshControl`, only when the page is scrolled to the top). Reloads on resume if the page is older than 8 minutes |

The page gets `window.__btNativeInfo = {platform:"android"|"ios", version:"2.1.0", apiBase:"", app:"owner"}` before it loads.

### Bridge messages (page → app, via `ReactNativeWebView.postMessage(JSON.stringify(msg))`)
`ble`, `track`, `trackStop`, `session`, `checkUpdates`, `update`, **`walkthrough`**, **`video`**.

## Develop
```bash
npm install
npx tsc --noEmit                 # typecheck
npx expo start                   # needs a dev build (BLE + expo-video are native), not Expo Go:
npx expo run:android             # or: npx expo run:ios (macOS + Xcode)
```

## Build with EAS (recommended, no Android Studio / Xcode needed)
```bash
npm i -g eas-cli
eas login                        # owner's Expo account
eas init                         # once; then set EAS_PROJECT_ID=<id> (enables OTA updates)
eas build -p android --profile preview      # installable APK (share the link / put it on /download/)
eas build -p android --profile production   # Play Store .aab
eas build -p ios --profile production       # App Store / TestFlight (needs an Apple Developer account)
eas submit -p ios                            # / -p android
eas update --branch production --message "…"  # JS-only fixes to builds of the same version
```

## Build locally
**Android Studio:** `npx expo prebuild --platform android --clean`, open `android/` in Android Studio
(JDK 17, Android SDK 34/35), then *Build → Generate Signed Bundle / APK*. Or from a terminal:
`cd android && ./gradlew assembleRelease` (APK in `android/app/build/outputs/apk/release/`).

**Xcode (macOS):** `npx expo prebuild --platform ios --clean && cd ios && pod install`, open
`ios/BerryTwin.xcworkspace`, set your signing team, *Product → Archive*.

`android/` and `ios/` are generated — don't commit them; change `app.config.ts` instead.

## Versions
`version` in `app.config.ts` is what users see; `runtimeVersion` follows it, so EAS Updates only reach builds
of the same version. Any native change (new plugin, permission) needs a new version and a new store/APK build.
Android `versionCode` is 2 (EAS `appVersionSource: remote` auto-increments it for production builds).
