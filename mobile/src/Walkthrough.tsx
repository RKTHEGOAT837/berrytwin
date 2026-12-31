/* First-run walkthrough for the BerryTwin owner app: 6 swipeable slides, drawn with line
   icons (react-native-svg) so it needs no image assets and works offline. Skippable; reopened
   from the help button or by the web page posting {type:"walkthrough"}. All text comes from
   i18n.ts (13 languages); the language picker sits on the first slide. */
import React, { useRef, useState } from "react";
import { FlatList, Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, SafeAreaView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Icon, IconName } from "./Icon";
import { Palette, useC, useStyles } from "./theme";
import { Key, useT } from "./i18n";
import LangPicker from "./LangPicker";

type Slide = { key: string; title: Key; body: Key; art: React.ComponentType };

/* ---------- illustrations: an icon in a soft tinted circle, plus a small detail ---------- */
function Ring({ children, bg }: { children: React.ReactNode; bg: string }) {
  const a = useStyles(makeArt);
  return <View style={[a.ring, { backgroundColor: bg }]}>{children}</View>;
}
function Chip({ icon, label, color }: { icon: IconName; label: string; color?: string }) {
  const C = useC();
  const a = useStyles(makeArt);
  const fg = color ?? C.text;
  return <View style={a.chip}><Icon name={icon} size={15} color={fg} /><Text style={[a.chipT, { color: fg }]}>{label}</Text></View>;
}
function Chips({ children }: { children: React.ReactNode }) {
  const a = useStyles(makeArt);
  return <View style={a.chips}>{children}</View>;
}

function ArtIntro() {
  const C = useC();
  const { t } = useT();
  const a = useStyles(makeArt);
  return (<View style={a.col}>
    <Ring bg={C.soft}><Image source={require("../assets/icon.png")} style={{ width: 72, height: 72, borderRadius: 16 }} /></Ring>
    <Chips><Chip icon="activity" label={t("knocks")} /><Chip icon="thermometer" label={t("temp")} /><Chip icon="package" label={t("squeeze")} /></Chips>
  </View>);
}
function ArtPair() {
  const C = useC();
  const { t } = useT();
  const a = useStyles(makeArt);
  return (<View style={a.col}>
    <Ring bg={C.infoBg}><Icon name="bluetooth" size={56} color={C.info} width={1.5} /></Ring>
    <Chips><Chip icon="key" label={t("kitCode")} /><Chip icon="clock" label={t("holdBoot")} /><Chip icon="check" label={t("pair")} color={C.ok} /></Chips>
  </View>);
}
function ArtTrip() {
  const C = useC();
  const { t } = useT();
  const a = useStyles(makeArt);
  return (<View style={a.col}>
    <Ring bg={C.warnBg}><Icon name="truck" size={56} color={C.warn} width={1.5} /></Ring>
    <View style={a.code}><Text style={a.codeK}>{t("driverCode")}</Text><Text style={a.codeT}>K7P2QX</Text></View>
  </View>);
}
function ArtLive() {
  const C = useC();
  const { t } = useT();
  const a = useStyles(makeArt);
  return (<View style={a.col}>
    <Ring bg={C.okBg}><Icon name="map-pin" size={56} color={C.ok} width={1.5} /></Ring>
    <Chips><Chip icon="refresh" label={t("every8")} /><Chip icon="smartphone" label={t("driverGps")} /><Chip icon="wifi-off" label={t("hotspotLost")} color={C.lost} /></Chips>
  </View>);
}
function ArtReports() {
  const C = useC();
  const { t } = useT();
  const a = useStyles(makeArt);
  return (<View style={a.col}>
    <Ring bg={C.soft}><Icon name="bar-chart" size={56} color={C.berry} width={1.5} /></Ring>
    <Chips><Chip icon="map-pin" label={t("knockMap")} /><Chip icon="thermometer" label={t("graphs")} /><Chip icon="bell" label={t("alerts")} /></Chips>
  </View>);
}

function ArtMessages() {
  const C = useC();
  const { t } = useT();
  const a = useStyles(makeArt);
  return (<View style={a.col}>
    <Ring bg={C.lostBg}><Icon name="message" size={56} color={C.lost} width={1.5} /></Ring>
    <Chips><Chip icon="volume" label={t("heard")} /><Chip icon="message" label={t("reply")} /><Chip icon="phone" label={t("call")} color={C.ok} /><Chip icon="smartphone" label="WhatsApp" /></Chips>
  </View>);
}

export const SLIDES: Slide[] = [
  { key: "intro", title: "introT", body: "introB", art: ArtIntro },
  { key: "pair", title: "pairT", body: "pairB", art: ArtPair },
  { key: "trip", title: "tripT", body: "tripB", art: ArtTrip },
  { key: "live", title: "liveT", body: "liveB", art: ArtLive },
  { key: "messages", title: "msgT", body: "msgB", art: ArtMessages },
  { key: "reports", title: "repT", body: "repB", art: ArtReports }
];

export default function Walkthrough({ onDone, onVideo }: { onDone: () => void; onVideo: () => void }) {
  const { width } = useWindowDimensions();
  const C = useC();
  const { t, lang, rtl } = useT();
  const s = useStyles(makeStyles);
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
        {!last && <Pressable onPress={onDone} hitSlop={12} accessibilityRole="button"><Text style={s.skip}>{t("skip")}</Text></Pressable>}</View>
      <FlatList ref={list} data={SLIDES} keyExtractor={x => x.key} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll} extraData={[C, lang]} getItemLayout={(_, n) => ({ length: width, offset: width * n, index: n })}
        renderItem={({ item, index }) => (
          <View style={[s.slide, { width }]}>
            <View style={s.art}><item.art /></View>
            <Text style={[s.step, rtl]}>{t("stepOf", { n: index + 1, m: SLIDES.length })}</Text>
            <Text style={[s.h, rtl]}>{t(item.title)}</Text>
            <Text style={[s.p, rtl]}>{t(item.body)}</Text>
            {index === 0 && <View style={s.lang}><Text style={[s.langK, rtl]}>{t("language")}</Text><LangPicker /></View>}
          </View>)} />
      <View style={s.dots}>{SLIDES.map((x, n) => <View key={x.key} style={[s.dot, n <= i && s.dotOn]} />)}</View>
      <View style={s.foot}>
        {last ? (<>
          <Pressable style={({ pressed }) => [s.btn, pressed && s.btnPressed]} onPress={onDone} accessibilityRole="button"><Text style={s.btnT}>{t("getStarted")}</Text></Pressable>
          <Pressable style={({ pressed }) => [s.btn, s.btnGhost, pressed && { backgroundColor: C.line2 }]} onPress={onVideo} accessibilityRole="button">
            <View style={s.btnRow}><Icon name="play" size={18} color={C.ink} /><Text style={[s.btnT, { color: C.ink, marginLeft: 8 }]}>{t("watchVideo")}</Text></View>
          </Pressable>
        </>) : (<View style={{ flexDirection: "row" }}>
          {i > 0 && <Pressable style={({ pressed }) => [s.btn, s.btnGhost, { flex: 1, marginRight: 10 }, pressed && { backgroundColor: C.line2 }]} onPress={() => go(i - 1)}><Text style={[s.btnT, { color: C.ink }]}>{t("back")}</Text></Pressable>}
          <Pressable style={({ pressed }) => [s.btn, { flex: 2 }, pressed && s.btnPressed]} onPress={() => go(i + 1)} accessibilityRole="button"><Text style={s.btnT}>{t("next")}</Text></Pressable>
        </View>)}
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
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
  lang: { flexDirection: "row", alignItems: "center", marginTop: 18, gap: 10 }, langK: { fontSize: 14, color: C.muted, fontWeight: "500" },
  dots: { flexDirection: "row", justifyContent: "center", marginVertical: 16 },
  dot: { width: 24, height: 3, borderRadius: 2, backgroundColor: C.line, marginHorizontal: 3 }, dotOn: { backgroundColor: C.berry },
  foot: { paddingHorizontal: 20, paddingBottom: 20 },
  btn: { backgroundColor: C.berry, minHeight: 50, borderRadius: 6, alignItems: "center", justifyContent: "center", marginTop: 8 },
  btnPressed: { backgroundColor: C.dark },
  btnRow: { flexDirection: "row", alignItems: "center" },
  btnGhost: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line }, btnT: { color: "#fff", fontWeight: "600", fontSize: 16 }
});
const makeArt = (C: Palette) => StyleSheet.create({
  col: { alignItems: "center" },
  ring: { width: 136, height: 136, borderRadius: 68, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", marginTop: 22, gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 6 },
  chipT: { fontSize: 13, fontWeight: "500", marginLeft: 6 },
  code: { marginTop: 22, alignItems: "center", backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 22, paddingVertical: 10 },
  codeK: { fontSize: 11, fontWeight: "600", color: C.muted, letterSpacing: 0.6, textTransform: "uppercase" },
  codeT: { fontSize: 24, fontWeight: "600", color: C.ink, letterSpacing: 5, marginTop: 2, fontVariant: ["tabular-nums"] }
});
