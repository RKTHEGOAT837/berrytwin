/* BerryTwin owner app (Android + iPhone): the BerryTwin web app in a WebView for viewing
   trips, berries and reports, plus the native parts a phone browser cannot do:
   Bluetooth to the berries, a first-run walkthrough, the setup video and over-the-air
   updates. Recording the route is the "BerryTwin Driver" app's job; the background GPS
   bridge below is kept only as a fallback for owners who drive themselves. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Linking, Modal, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { handle as bleHandle } from "./ble";
import { startTracking, stopTracking } from "./gps";
import Walkthrough from "./Walkthrough";
import { Palette, useC, useStyles } from "./theme";
import VideoScreen from "./VideoScreen";
import { Icon } from "./Icon";

const BASE: string = (Constants.expoConfig?.extra as any)?.base || "https://berrytwin.netlify.app";
const VERSION: string = Constants.expoConfig?.version || "2.1.1";
const PLATFORM = Platform.OS === "ios" ? "ios" : "android";
const REFRESH_MS = 8 * 60 * 1000;               // same 8-minute cadence as the berries and the web app
const SEEN_KEY = "bt.walkthrough.v1";

async function checkOta(manual = false): Promise<string> {
  if (!Updates.isEnabled || __DEV__) return "Over-the-air updates are not set up in this build.";
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return "You have the latest version.";
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return "Restarting…";
  } catch (e: any) { return (manual ? "Could not check for updates: " : "") + String(e?.message || e).slice(0, 100); }
}

/* Runs in the page before it loads. Tells the web app it is inside the owner app and, on
   Android, reports whether the page is scrolled to the top so pull-to-refresh only starts
   there (the web app scrolls inside elements as well as the window). */
const inject = (scheme: "light" | "dark") => `window.__btNativeInfo = ${JSON.stringify({ platform: PLATFORM, version: VERSION, apiBase: "", app: "owner", colorScheme: scheme })};
(function(){ var last = null;
  function report(e){ var t = e && e.target && e.target !== document ? e.target : null;
    var top = (document.scrollingElement ? document.scrollingElement.scrollTop : window.scrollY) <= 0 && (!t || !t.scrollTop || t.scrollTop <= 0);
    if (top !== last) { last = top; try { window.ReactNativeWebView.postMessage(JSON.stringify({type:"__top", top: top})); } catch (_) {} } }
  document.addEventListener("scroll", report, true); window.addEventListener("load", function(){ report(null); });
})(); true;`;

export default function App() {
  // Follows the phone's light/dark setting, live. The web app follows it too through
  // prefers-color-scheme (the WebView reports the app's theme; nothing is force-darkened).
  const C = useC();
  const s = useStyles(makeStyles);
  const scheme = C.isDark ? "dark" : "light";
  const bar = C.isDark ? "light-content" : "dark-content";
  const web = useRef<WebView>(null);
  const [failed, setFailed] = useState(false);
  const [canBack, setCanBack] = useState(false);
  const [seen, setSeen] = useState<boolean | null>(null);       // null = still reading the flag
  const [guide, setGuide] = useState(false);                     // walkthrough reopened over the web app
  const [video, setVideo] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadedAt = useRef(Date.now());

  useEffect(() => { AsyncStorage.getItem(SEEN_KEY).then(v => setSeen(v === "1")).catch(() => setSeen(false)); }, []);
  const finishGuide = useCallback(() => { AsyncStorage.setItem(SEEN_KEY, "1").catch(() => {}); setSeen(true); setGuide(false); }, []);

  const push = useCallback((msg: any) => {
    web.current?.injectJavaScript(`window.__btNative && window.__btNative(${JSON.stringify(msg)}); true;`);
  }, []);
  const reload = useCallback(() => { setRefreshing(true); loadedAt.current = Date.now(); web.current?.reload(); setTimeout(() => setRefreshing(false), 8000); }, []);

  useEffect(() => {
    checkOta();
    const sub = AppState.addEventListener("change", st => {
      if (st !== "active") return;
      checkOta();
      if (Date.now() - loadedAt.current > REFRESH_MS) { loadedAt.current = Date.now(); web.current?.reload(); }   // stale after 8 min in the background
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (video) { setVideo(false); return true; }
      if (guide) { setGuide(false); return true; }
      if (canBack) { web.current?.goBack(); return true; }
      return false;
    });
    return () => back.remove();
  }, [canBack, guide, video]);
  // Tell an already loaded page when the phone's theme changes (it also sees prefers-color-scheme change).
  useEffect(() => { push({ event: "colorScheme", scheme }); }, [scheme, push]);

  const onMessage = async (e: WebViewMessageEvent) => {
    let msg: any; try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
    switch (msg.type) {
      case "__top": setAtTop(!!msg.top); break;
      case "walkthrough": setGuide(true); break;
      case "video": setVideo(true); break;
      case "ble":
        try { push({ id: msg.id, ok: true, result: await bleHandle(msg.op, msg, push) }); }
        catch (err: any) { push({ id: msg.id, ok: false, error: String(err?.message || err) }); }
        break;
      case "track":   // secondary: the Driver app normally records GPS
        try { const how = await startTracking(msg.tripId, msg.session, msg.apiBase || BASE);
          if (how !== "background") push({ event: "toast", text: "Location is only allowed while the app is open." }); }
        catch (err: any) { web.current?.injectJavaScript(`alert(${JSON.stringify(String(err?.message || err))}); true;`); }
        break;
      case "trackStop": await stopTracking().catch(() => {}); break;
      case "session": msg.session ? await SecureStore.setItemAsync("session", msg.session) : await SecureStore.deleteItemAsync("session"); break;
      case "checkUpdates": { const m = await checkOta(true); web.current?.injectJavaScript(`console.log(${JSON.stringify(m)}); true;`); break; }
      case "update": Linking.openURL(msg.info?.url || BASE + "/download/"); break;   // store / APK update (new native code)
    }
  };

  if (seen === null) return <View style={s.center}><StatusBar barStyle={bar} backgroundColor={C.bg} /><ActivityIndicator color={C.berry} size="large" /></View>;
  const videoModal = (
    <Modal visible={video} animationType="slide" onRequestClose={() => setVideo(false)} supportedOrientations={["portrait", "landscape"]}>
      <VideoScreen base={BASE} onClose={() => setVideo(false)} />
    </Modal>
  );
  // First run: the walkthrough comes before the web app loads.
  if (!seen) return (<>
    <StatusBar barStyle={bar} backgroundColor={C.bg} />
    <Walkthrough onDone={finishGuide} onVideo={() => setVideo(true)} />
    {videoModal}
  </>);

  if (failed) return (
    <SafeAreaView style={s.center}><StatusBar barStyle={bar} backgroundColor={C.bg} /><View style={s.ring}><Icon name="wifi-off" size={36} color={C.muted} /></View><Text style={s.h}>You're offline</Text>
      <Text style={s.p}>Your berries keep logging on their own and sync later.</Text>
      <Pressable style={({ pressed }) => [s.btn, pressed && { backgroundColor: C.dark }]} onPress={() => { setFailed(false); }}><View style={s.btnRow}><Icon name="refresh" size={18} color="#fff" /><Text style={[s.btnT, { marginLeft: 8 }]}>Try again</Text></View></Pressable>
      <Pressable style={[s.btn, s.btnGhost]} onPress={() => setVideo(true)}><View style={s.btnRow}><Icon name="play" size={18} color={C.ink} /><Text style={[s.btnT, { color: C.ink, marginLeft: 8 }]}>Setup video</Text></View></Pressable>
      {videoModal}
    </SafeAreaView>
  );

  const webview = (
    <WebView ref={web} source={{ uri: BASE + "/application/" }} injectedJavaScriptBeforeContentLoaded={inject(scheme)}
      style={{ flex: 1, backgroundColor: C.bg }} containerStyle={{ backgroundColor: C.bg }}
      forceDarkOn={false} /* Android: never darken the page algorithmically; the site has its own dark theme */
      onMessage={onMessage} javaScriptEnabled domStorageEnabled geolocationEnabled nestedScrollEnabled
      pullToRefreshEnabled /* iOS; Android uses the RefreshControl below */
      startInLoadingState renderLoading={() => <View style={s.center}><ActivityIndicator color={C.berry} size="large" /></View>}
      onLoadEnd={() => { setRefreshing(false); loadedAt.current = Date.now(); }}
      onError={() => setFailed(true)} onNavigationStateChange={n => setCanBack(n.canGoBack)}
      setSupportMultipleWindows={false} allowsBackForwardNavigationGestures
      onShouldStartLoadWithRequest={r => { if (r.url.startsWith(BASE) || r.url.startsWith("about:")) return true; Linking.openURL(r.url); return false; }}
      applicationNameForUserAgent={`BerryTwin/${VERSION} (${PLATFORM}; owner)`} />
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={bar} backgroundColor={C.bg} />
      {Platform.OS === "android" ? (
        <ScrollView contentContainerStyle={{ flex: 1 }} scrollEnabled={false} nestedScrollEnabled
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} enabled={atTop} colors={[C.berry]} progressBackgroundColor={C.card} />}>
          {webview}
        </ScrollView>
      ) : webview}
      <Pressable style={s.help} onPress={() => setGuide(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="How to use BerryTwin">
        <Icon name="help" size={20} color={C.text} />
      </Pressable>
      <Modal visible={guide} animationType="slide" onRequestClose={() => setGuide(false)}>
        <Walkthrough onDone={finishGuide} onVideo={() => { setGuide(false); setVideo(true); }} />
      </Modal>
      {videoModal}
    </SafeAreaView>
  );
}
const makeStyles = (C: Palette) => StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg, padding: 24 },
  ring: { width: 76, height: 76, borderRadius: 38, backgroundColor: C.line2, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  h: { fontSize: 22, fontWeight: "600", color: C.ink, marginTop: 4, letterSpacing: -0.3 },
  p: { fontSize: 15, color: C.muted, textAlign: "center", marginTop: 8, marginBottom: 18, lineHeight: 22, maxWidth: 300 },
  btn: { backgroundColor: C.berry, minWidth: 220, minHeight: 48, paddingHorizontal: 22, borderRadius: 6, marginTop: 8, alignItems: "center", justifyContent: "center" },
  btnRow: { flexDirection: "row", alignItems: "center" },
  btnT: { color: "#fff", fontWeight: "600", fontSize: 15 },
  btnGhost: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  help: { position: "absolute", left: 14, bottom: 22, width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
    alignItems: "center", justifyContent: "center", elevation: 3, shadowColor: "#0f172a", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }
});
