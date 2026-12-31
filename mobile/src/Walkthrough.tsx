/* First-run walkthrough for the BerryTwin owner app: 5 swipeable slides, drawn with line
   icons (react-native-svg) so it needs no image assets and works offline. Skippable; reopened
   from the help button or by the web page posting {type:"walkthrough"}. */
import React, { useRef, useState } from "react";
import { FlatList, Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, SafeAreaView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Icon, IconName } from "./Icon";

/* Design tokens — same as the website and desktop app. */
export const C = {
  ink: "#0f172a", text: "#334155", muted: "#64748b", faint: "#94a3b8", line: "#e2e8f0", line2: "#f1f5f9",
  bg: "#f8fafc", card: "#ffffff", berry: "#be123c", dark: "#9f1239", soft: "#fff1f2",
  ok: "#15803d", okBg: "#f0fdf4", warn: "#b45309", warnBg: "#fffbeb", bad: "#b91c1c", badBg: "#fef2f2",
  info: "#1d4ed8", infoBg: "#eff6ff", lost: "#6d28d9", lostBg: "#f5f3ff",
  leaf: "#15803d"   // legacy name for "ok"
};

type Slide = { key: string; title: string; body: string; art: () => React.ReactElement };

/* ---------- illustrations: an icon in a soft tinted circle, plus a small detail ---------- */
const Ring = ({ children, bg }: { children: React.ReactNode; bg: string }) => (
  <View style={[a.ring, { backgroundColor: bg }]}>{children}</View>
);
const Chip = ({ icon, label, color = C.text }: { icon: IconName; label: string; color?: string }) => (
  <View style={a.chip}><Icon name={icon} size={15} color={color} /><Text style={[a.chipT, { color }]}>{label}</Text></View>
);
const Chips = ({ children }: { children: React.ReactNode }) => <View style={a.chips}>{children}</View>;

function ArtIntro() {
  return (<View style={a.col}>
    <Ring bg={C.soft}><Image source={require("../assets/icon.png")} style={{ width: 72, height: 72, borderRadius: 16 }} /></Ring>
    <Chips><Chip icon="activity" label="Knocks" /><Chip icon="thermometer" label="Temperature" /><Chip icon="package" label="Squeeze" /></Chips>
  </View>);
}
function ArtPair() {
  return (<View style={a.col}>
    <Ring bg={C.infoBg}><Icon name="bluetooth" size={56} color={C.info} width={1.5} /></Ring>
    <Chips><Chip icon="key" label="Kit code" /><Chip icon="clock" label="Hold BOOT 2 s" /><Chip icon="check" label="Pair" color={C.ok} /></Chips>
  </View>);
}
function ArtTrip() {
  return (<View style={a.col}>
    <Ring bg={C.warnBg}><Icon name="truck" size={56} color={C.warn} width={1.5} /></Ring>
    <View style={a.code}><Text style={a.codeK}>Driver code</Text><Text style={a.codeT}>K7P2QX</Text></View>
  </View>);
}
function ArtLive() {
  return (<View style={a.col}>
    <Ring bg={C.okBg}><Icon name="map-pin" size={56} color={C.ok} width={1.5} /></Ring>
    <Chips><Chip icon="refresh" label="Every 8 min" /><Chip icon="smartphone" label="Driver GPS" /><Chip icon="wifi-off" label="Hotspot lost" color={C.lost} /></Chips>
  </View>);
}
function ArtReports() {
  return (<View style={a.col}>
    <Ring bg={C.soft}><Icon name="bar-chart" size={56} color={C.berry} width={1.5} /></Ring>
    <Chips><Chip icon="map-pin" label="Knock map" /><Chip icon="thermometer" label="Graphs" /><Chip icon="bell" label="Alerts" /></Chips>
  </View>);
}

export const SLIDES: Slide[] = [
  { key: "intro", title: "Welcome to BerryTwin", art: ArtIntro,
    body: "Small loggers ride inside your crates and record knocks, temperature and squeeze for the whole journey." },
  { key: "pair", title: "Activate your kit and pair berries", art: ArtPair,
    body: "Sign in with your email and enter your kit code. Then hold a berry's BOOT button for 2 s and tap “Pair berry”." },
  { key: "trip", title: "Create a trip, share the driver code", art: ArtTrip,
    body: "Send the 6-letter code by WhatsApp or SMS. The driver enters it in the BerryTwin Driver app and keeps the hotspot on." },
  { key: "live", title: "Watch it live", art: ArtLive,
    body: "Berries sync over the driver's hotspot every 8 minutes; the truck's position comes from the driver's phone." },
  { key: "reports", title: "Reports and alerts", art: ArtReports,
    body: "Every knock on the map, temperature graphs and offline time per berry — with alerts as soon as a limit is crossed." }
];

export default function Walkthrough({ onDone, onVideo }: { onDone: () => void; onVideo: () => void }) {
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<Slide>>(null);
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  const go = (n: number) => { list.current?.scrollToIndex({ index: n, animated: true }); setI(n); };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const n = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (n !== i && n >= 0 && n < SLIDES.length) setI(n);
  };
  return (
    <SafeAreaView style={s.wrap}>
      <View style={s.top}>
        <View style={s.brandRow}><Image source={require("../assets/icon.png")} style={s.logo} /><Text style={s.brand}>BerryTwin</Text></View>
        {!last && <Pressable onPress={onDone} hitSlop={12} accessibilityRole="button"><Text style={s.skip}>Skip</Text></Pressable>}</View>
      <FlatList ref={list} data={SLIDES} keyExtractor={x => x.key} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll} getItemLayout={(_, n) => ({ length: width, offset: width * n, index: n })}
        renderItem={({ item, index }) => (
          <View style={[s.slide, { width }]}>
            <View style={s.art}>{item.art()}</View>
            <Text style={s.step}>Step {index + 1} of {SLIDES.length}</Text>
            <Text style={s.h}>{item.title}</Text>
            <Text style={s.p}>{item.body}</Text>
          </View>)} />
      <View style={s.dots}>{SLIDES.map((x, n) => <View key={x.key} style={[s.dot, n <= i && s.dotOn]} />)}</View>
      <View style={s.foot}>
        {last ? (<>
          <Pressable style={({ pressed }) => [s.btn, pressed && s.btnPressed]} onPress={onDone} accessibilityRole="button"><Text style={s.btnT}>Get started</Text></Pressable>
          <Pressable style={({ pressed }) => [s.btn, s.btnGhost, pressed && { backgroundColor: C.line2 }]} onPress={onVideo} accessibilityRole="button">
            <View style={s.btnRow}><Icon name="play" size={18} color={C.ink} /><Text style={[s.btnT, { color: C.ink, marginLeft: 8 }]}>Watch the setup video</Text></View>
          </Pressable>
        </>) : (<View style={{ flexDirection: "row" }}>
          {i > 0 && <Pressable style={({ pressed }) => [s.btn, s.btnGhost, { flex: 1, marginRight: 10 }, pressed && { backgroundColor: C.line2 }]} onPress={() => go(i - 1)}><Text style={[s.btnT, { color: C.ink }]}>Back</Text></Pressable>}
          <Pressable style={({ pressed }) => [s.btn, { flex: 2 }, pressed && s.btnPressed]} onPress={() => go(i + 1)} accessibilityRole="button"><Text style={s.btnT}>Next</Text></Pressable>
        </View>)}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingTop: 14, height: 58 },
  brandRow: { flexDirection: "row", alignItems: "center" },
  logo: { width: 28, height: 28, borderRadius: 6, marginRight: 9 },
  brand: { fontSize: 17, fontWeight: "600", color: C.ink, letterSpacing: -0.3 }, skip: { fontSize: 15, color: C.muted, fontWeight: "500" },
  slide: { paddingHorizontal: 28, justifyContent: "center", flex: 1 },
  art: { height: 260, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  step: { color: C.muted, fontWeight: "600", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" },
  h: { fontSize: 24, fontWeight: "600", color: C.ink, marginTop: 8, letterSpacing: -0.4, lineHeight: 30 },
  p: { fontSize: 16, lineHeight: 24, color: C.muted, marginTop: 10 },
  dots: { flexDirection: "row", justifyContent: "center", marginVertical: 16 },
  dot: { width: 24, height: 3, borderRadius: 2, backgroundColor: C.line, marginHorizontal: 3 }, dotOn: { backgroundColor: C.berry },
  foot: { paddingHorizontal: 20, paddingBottom: 20 },
  btn: { backgroundColor: C.berry, minHeight: 50, borderRadius: 6, alignItems: "center", justifyContent: "center", marginTop: 8 },
  btnPressed: { backgroundColor: C.dark },
  btnRow: { flexDirection: "row", alignItems: "center" },
  btnGhost: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line }, btnT: { color: "#fff", fontWeight: "600", fontSize: 16 }
});
const a = StyleSheet.create({
  col: { alignItems: "center" },
  ring: { width: 136, height: 136, borderRadius: 68, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", marginTop: 22, gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 6 },
  chipT: { fontSize: 13, fontWeight: "500", marginLeft: 6 },
  code: { marginTop: 22, alignItems: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 22, paddingVertical: 10 },
  codeK: { fontSize: 11, fontWeight: "600", color: C.muted, letterSpacing: 0.6, textTransform: "uppercase" },
  codeT: { fontSize: 24, fontWeight: "600", color: C.ink, letterSpacing: 5, marginTop: 2, fontVariant: ["tabular-nums"] }
});
