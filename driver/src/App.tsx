import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from "react-native";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { I18nProvider, useT } from "./i18n";
import { useC } from "./theme";
import { BASE, clearSession, getToken } from "./api";
import { clearEnded, startTracking, tripEndedInBackground, wantsTracking } from "./gps";
import Walkthrough from "./screens/Walkthrough";
import Join from "./screens/Join";
import Status from "./screens/Status";

const SEEN_KEY = "btd.walkthroughSeen";
type Phase = "loading" | "walkthrough" | "join" | "status";

/* Tells the driver when a newer Driver app is published (Admin → App releases / releases.json),
   and opens the APK download. Checked at start and every 6 hours while the app is open. */
const VERSION = Constants.expoConfig?.version || "0.0.0";
const UPD: Record<string, [string, string]> = {
  en: ["New version {v} of the app", "Tap to download and install it"],
  hi: ["ऐप का नया वर्शन {v} आया है", "डाउनलोड करके इंस्टॉल करने के लिए दबाएँ"],
  gu: ["એપનું નવું વર્ઝન {v} આવ્યું છે", "ડાઉનલોડ કરી ઇન્સ્ટોલ કરવા દબાવો"]
};
function UpdateBanner() {
  const { lang } = useT() as any;
  const C = useC();
  const ins = useSafeAreaInsets();
  const [u, setU] = useState<{ v: string; url: string; required: boolean } | null>(null);
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch(`${BASE}/api/app/latest?platform=driver_android&v=${encodeURIComponent(VERSION)}`, { headers: { "x-bt-client": "android-driver/" + VERSION } });
        const j = await r.json();
        if (j.update && j.url) setU({ v: j.latest, url: j.url, required: !!j.required });
      } catch { /* offline: try again later */ }
    };
    check(); const h = setInterval(check, 6 * 3600 * 1000); return () => clearInterval(h);
  }, []);
  if (!u) return null;
  const [a, b] = UPD[lang] || UPD.en;
  return (
    <Pressable onPress={() => Linking.openURL(u.url)} style={{ backgroundColor: C.berry, paddingTop: ins.top + 10, paddingBottom: 10, paddingHorizontal: 16 }}>
      <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>{a.replace("{v}", u.v)}</Text>
      <Text style={{ color: "#fff", fontSize: 14, opacity: .9 }}>{b}</Text>
    </Pressable>
  );
}

function Root() {
  const { t } = useT();
  const C = useC();
  const [phase, setPhase] = useState<Phase>("loading");
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    (async () => {
      const [seen, token, endedBg] = await Promise.all([AsyncStorage.getItem(SEEN_KEY), getToken(), tripEndedInBackground()]);
      if (token && endedBg) { await clearSession(); await clearEnded(); setNotice(t("ended")); }
      const has = !!token && !endedBg;
      // App was killed during a trip: start recording again straight away.
      if (has && (await wantsTracking())) startTracking().catch(() => {});
      setPhase(!seen ? "walkthrough" : has ? "status" : "join");
    })();
  }, []);

  const walkDone = async () => {
    await AsyncStorage.setItem(SEEN_KEY, "1");
    setPhase((await getToken()) ? "status" : "join");
  };
  const ended = async (why: "done" | "left") => {
    await clearSession(); await clearEnded();
    setNotice(why === "done" ? t("ended") : "");
    setPhase("join");
  };

  if (phase === "loading") return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg }}><ActivityIndicator color={C.berry} size="large" /></View>;
  if (phase === "walkthrough") return <Walkthrough onDone={walkDone} />;
  return (
    <>
      {phase === "join"
        ? <Join notice={notice} onJoined={() => { setNotice(""); setPhase("status"); }} onHelp={() => setHelp(true)} />
        : <Status onEnded={ended} onHelp={() => setHelp(true)} />}
      <Modal visible={help} animationType="slide" onRequestClose={() => setHelp(false)}>
        <SafeAreaProvider><Walkthrough onDone={() => setHelp(false)} /></SafeAreaProvider>
      </Modal>
    </>
  );
}

export default function App() {
  const C = useC();     // follows the phone's light/dark setting, live
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <StatusBar style={C.isDark ? "light" : "dark"} backgroundColor={C.bg} />
        <UpdateBanner />
        <View style={{ flex: 1 }}><Root /></View>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
