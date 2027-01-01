import type { ExpoConfig } from "expo/config";

/* BerryTwin Driver — the truck driver's app (Android + iPhone).

   It does ONE thing: join the trip with the 6-character code the owner sent, record the
   route with the phone's GPS (also with the screen off), and show whether the berries in
   the truck are reaching the internet over the phone's hotspot. If a berry lost the hotspot
   the driver can pull its readings over Bluetooth and send them.

   VERSIONS: `version` is what users see; runtimeVersion follows it, so an EAS Update only
   reaches builds of the same version. Native changes need a new version and build.
   EAS_PROJECT_ID: run `npx eas init` once on the owner's Expo account and set the id. */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || "";
const BASE = process.env.BERRYTWIN_URL || "https://berrytwin.netlify.app";

const config: ExpoConfig = {
  name: "BerryTwin Driver",
  slug: "berrytwin-driver",
  owner: process.env.EXPO_OWNER || undefined,
  version: "2.3.2",
  scheme: "berrytwindriver",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: "#fffafa",
  splash: { image: "./assets/splash.png", resizeMode: "contain", backgroundColor: "#fffafa" },
  runtimeVersion: { policy: "appVersion" },
  updates: EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}`, checkAutomatically: "ON_LOAD", fallbackToCacheTimeout: 0 } : { enabled: false },
  extra: { base: BASE, eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined },
  ios: {
    bundleIdentifier: "in.khetlabs.berrytwin.driver",
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSBluetoothAlwaysUsageDescription: "BerryTwin Driver uses Bluetooth to check the berry loggers in your truck and send their readings when the hotspot was lost.",
      NSLocationWhenInUseUsageDescription: "BerryTwin Driver records the trip route so the owner can see where the load is.",
      NSLocationAlwaysAndWhenInUseUsageDescription: "BerryTwin Driver keeps recording the trip route while the phone is locked, until the trip ends.",
      UIBackgroundModes: ["location", "bluetooth-central"]
    }
  },
  android: {
    package: "in.khetlabs.berrytwin.driver",
    versionCode: 7,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundImage: "./assets/adaptive-icon-bg.png" },
    permissions: [
      "android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT",
      "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_LOCATION", "android.permission.POST_NOTIFICATIONS",
      "android.permission.WAKE_LOCK", "android.permission.VIBRATE"
    ],
    // expo-av / template defaults the driver app does not need
    blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"]
  },
  plugins: [
    ["react-native-ble-plx", { isBackgroundEnabled: true, modes: ["central"],
      bluetoothAlwaysPermission: "BerryTwin Driver uses Bluetooth to check the berries in your truck." }],
    ["expo-location", { isAndroidBackgroundLocationEnabled: true, isAndroidForegroundServiceEnabled: true,
      locationAlwaysAndWhenInUsePermission: "BerryTwin Driver keeps recording the trip route while the phone is locked, until the trip ends." }],
    "expo-secure-store",
    ["expo-av", { microphonePermission: false }]
  ]
};
export default config;
