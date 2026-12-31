import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { I18nProvider, useT } from "./i18n";
import { useC } from "./theme";
import { clearSession, getToken } from "./api";
import { clearEnded, startTracking, tripEndedInBackground, wantsTracking } from "./gps";
import Walkthrough from "./screens/Walkthrough";
import Join from "./screens/Join";
import Status from "./screens/Status";

const SEEN_KEY = "btd.walkthroughSeen";
type Phase = "loading" | "walkthrough" | "join" | "status";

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
        <Root />
      </I18nProvider>
    </SafeAreaProvider>
  );
}
