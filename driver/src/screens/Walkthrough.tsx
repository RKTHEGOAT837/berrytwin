/* First-run walkthrough: 5 steps (hotspot, code, location, berries, messages), one clear picture each, very few words. Reopened from the help button. */
import React, { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Palette, useC, useStyles } from "../theme";
import { Key, useT } from "../i18n";
import { Btn, Icon, IconName, LangPicker } from "../ui";
import VideoModal from "./VideoModal";

type Tone = { fg: keyof Palette; bg: keyof Palette };
const STEPS: ({ icon: IconName; title: Key; body: Key } & Tone)[] = [
  { icon: "wifi", title: "w1t", body: "w1b", fg: "berry", bg: "soft" },
  { icon: "key", title: "w2t", body: "w2b", fg: "warn", bg: "warnBg" },
  { icon: "map-pin", title: "w3t", body: "w3b", fg: "info", bg: "infoBg" },
  { icon: "check-circle", title: "w4t", body: "w4b", fg: "ok", bg: "okBg" },
  { icon: "message", title: "w5t", body: "w5b", fg: "lost", bg: "lostBg" }
];

export default function Walkthrough({ onDone }: { onDone: () => void }) {
  const { t, dirText } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [i, setI] = useState(0);
  const [video, setVideo] = useState(false);
  const st = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <SafeAreaView style={s.wrap}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.top}>
          <Image source={require("../../assets/icon.png")} style={s.logo} />
          <Text style={[s.brand, dirText]} numberOfLines={1}>{t("appName")}</Text>
          <Pressable onPress={onDone} hitSlop={10} accessibilityRole="button"><Text style={[s.skip, dirText]}>{t("skip")}</Text></Pressable>
        </View>
        <LangPicker />
        <View style={s.pic}>
          <View style={[s.ring, { backgroundColor: C[st.bg] as string }]}>
            <Icon name={st.icon} size={64} color={C[st.fg] as string} width={1.5} />
          </View>
        </View>
        <Text style={s.step}>{i + 1} / {STEPS.length}</Text>
        <Text style={[s.title, dirText]}>{t(st.title)}</Text>
        <Text style={[s.body, dirText]}>{t(st.body)}</Text>
        <View style={s.dots}>
          {STEPS.map((_, k) => <View key={k} style={[s.d, k <= i && s.dOn]} />)}
        </View>
        <View style={s.row}>
          {i > 0 && <Btn kind="ghost" title={t("back")} onPress={() => setI(i - 1)} style={{ flex: 1, marginRight: 10 }} big />}
          <Btn title={last ? t("start") : t("next")} onPress={() => (last ? onDone() : setI(i + 1))} style={{ flex: 2 }} big />
        </View>
        <Btn kind="ghost" icon="play" title={t("watchVideo")} onPress={() => setVideo(true)} />
      </ScrollView>
      <VideoModal visible={video} onClose={() => setVideo(false)} />
    </SafeAreaView>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 20, paddingBottom: 40 },
  top: { flexDirection: "row", alignItems: "center", marginBottom: 18, minHeight: 44 },
  logo: { width: 32, height: 32, borderRadius: 7, marginRight: 10 },
  brand: { flex: 1, fontSize: 18, fontWeight: "600", color: C.ink, letterSpacing: -0.3 },
  skip: { fontSize: 17, color: C.muted, fontWeight: "600", padding: 8 },
  pic: { height: 220, alignItems: "center", justifyContent: "center", marginTop: 20, marginBottom: 10 },
  ring: { width: 156, height: 156, borderRadius: 78, alignItems: "center", justifyContent: "center" },
  step: { fontSize: 14, fontWeight: "600", color: C.muted, textAlign: "center", letterSpacing: 0.5, marginBottom: 6 },
  title: { fontSize: 26, fontWeight: "700", color: C.ink, textAlign: "center", marginBottom: 10, letterSpacing: -0.4 },
  body: { fontSize: 18, lineHeight: 27, color: C.text, textAlign: "center", minHeight: 108 },
  dots: { flexDirection: "row", justifyContent: "center", marginVertical: 18 },
  d: { width: 28, height: 4, borderRadius: 2, backgroundColor: C.line, marginHorizontal: 3 },
  dOn: { backgroundColor: C.berry },
  row: { flexDirection: "row", marginTop: 4 }
});
