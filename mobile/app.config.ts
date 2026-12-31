import type { ExpoConfig } from "expo/config";

/* BerryTwin OWNER app for Android and iPhone (display name "BerryTwin").

   Owners use it to VIEW trips, berries, the live map and reports. Drivers use the separate
   "BerryTwin Driver" app, which records GPS and keeps the berries' hotspot company.
   The app is a native shell around the BerryTwin web app (berrytwin.netlify.app/app/)
   plus the native parts a browser cannot do on a phone:
   - Bluetooth LE to the berries (iPhone browsers have no Web Bluetooth),
   - a native first-run walkthrough and the berry setup video (expo-video),
   - background GPS (secondary now; kept for owners who drive a trip themselves),
   - over-the-air updates: screens update with every website deploy, JavaScript with
     EAS Update (expo-updates), and a store/APK update is required only when the admin
     portal raises the minimum version.

   VERSIONS: `version` is what users see; runtimeVersion follows it, so an EAS Update only
   reaches builds of the same version. Native changes need a new version and build.
   EAS_PROJECT_ID: run `npx eas init` once on the owner's Expo account and paste the id. */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || "";
const BASE = process.env.BERRYTWIN_URL || "https://berrytwin.netlify.app";

const config: ExpoConfig = {
  name: "BerryTwin",
  slug: "berrytwin",
  owner: process.env.EXPO_OWNER || undefined,
  version: "2.3.0",
  scheme: "berrytwin",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: "#fffafa",
  splash: { image: "./assets/splash.png", resizeMode: "contain", backgroundColor: "#fffafa" },
  runtimeVersion: { policy: "appVersion" },
  updates: EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}`, checkAutomatically: "ON_LOAD", fallbackToCacheTimeout: 0 } : { enabled: false },
  extra: { base: BASE, eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined },
  ios: {
    bundleIdentifier: "in.khetlabs.berrytwin",
    supportsTablet: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSBluetoothAlwaysUsageDescription: "BerryTwin uses Bluetooth to pair your berry loggers, change their settings, download their readings and install firmware updates.",
      NSLocationWhenInUseUsageDescription: "BerryTwin records the trip route so every knock can be shown where it happened.",
      NSLocationAlwaysAndWhenInUseUsageDescription: "BerryTwin keeps recording the trip route while the phone is locked during a trip you started.",
      UIBackgroundModes: ["location", "bluetooth-central"]
    }
  },
  android: {
    package: "in.khetlabs.berrytwin",
    versionCode: 4,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundImage: "./assets/adaptive-icon-bg.png" },
    permissions: [
      "android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT",
      "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_LOCATION", "android.permission.POST_NOTIFICATIONS"
    ],
    // Expo adds these by default; the owner app never needs them.
    blockedPermissions: ["android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.SYSTEM_ALERT_WINDOW"]
  },
  plugins: [
    ["react-native-ble-plx", { isBackgroundEnabled: true, modes: ["central"],
      bluetoothAlwaysPermission: "BerryTwin uses Bluetooth to pair berries and install firmware updates." }],
    ["expo-location", { isAndroidBackgroundLocationEnabled: true, isAndroidForegroundServiceEnabled: true,
      locationAlwaysAndWhenInUsePermission: "BerryTwin keeps recording the trip route while the phone is locked during a trip you started." }],
    "expo-secure-store",
    "expo-video"
  ]
};
export default config;
