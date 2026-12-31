import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Palette, R, RB, shadow, useC, useStyles } from "./theme";
import { LANGS, useT } from "./i18n";
import { Icon, IconName } from "./Icon";

export { Icon };
export type { IconName };

export function Btn({ title, onPress, kind = "primary", disabled, busy, style, big, icon }: {
  title: string; onPress: () => void; kind?: "primary" | "leaf" | "ghost" | "danger"; disabled?: boolean; busy?: boolean; style?: ViewStyle; big?: boolean; icon?: IconName;
}) {
  const C = useC();
  const s = useStyles(makeStyles);
  // "leaf" is the dark slate button: slate on light, a raised slate card on dark. Text on it stays white.
  const bg = kind === "primary" ? C.berry : kind === "leaf" ? (C.isDark ? "#1e293b" : C.ink) : C.card;
  const fg = kind === "ghost" ? C.ink : kind === "danger" ? C.bad : "#fff";
  const pressedBg = kind === "primary" ? C.dark : kind === "leaf" ? (C.isDark ? "#334155" : "#1e293b") : C.line2;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [s.btn, big && s.big, { backgroundColor: pressed ? pressedBg : bg, opacity: disabled ? 0.45 : 1 },
        kind === "ghost" && s.ghost, kind === "danger" && s.danger, style]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <View style={s.inner}>
          {icon ? <View style={{ marginRight: 10 }}><Icon name={icon} size={big ? 22 : 20} color={fg} width={2} /></View> : null}
          <Text style={[s.btnT, big && s.bigT, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const s = useStyles(makeStyles);
  return <View style={[s.card, style]}>{children}</View>;
}

export function Dot({ color }: { color: string }) {
  const s = useStyles(makeStyles);
  return <View style={[s.dot, { backgroundColor: color }]} />;
}

/** Status pill with a 6 px dot: tone decides the colours. */
export function Pill({ label, tone = "neutral", style }: { label: string; tone?: "ok" | "bad" | "warn" | "lost" | "info" | "neutral"; style?: ViewStyle }) {
  const C = useC();
  const s = useStyles(makeStyles);
  const t = {
    ok: [C.okBg, C.ok, C.okLine], bad: [C.badBg, C.bad, C.badLine], warn: [C.warnBg, C.warn, C.warnLine],
    lost: [C.lostBg, C.lost, C.lostLine], info: [C.infoBg, C.info, C.infoLine], neutral: [C.line2, C.muted, C.line]
  }[tone];
  return (
    <View style={[s.pill, { backgroundColor: t[0], borderColor: t[2] }, style]}>
      <View style={[s.pillDot, { backgroundColor: t[1] }]} />
      <Text style={[s.pillT, { color: t[1] }]}>{label}</Text>
    </View>
  );
}

/** Language switch as a segmented control with a globe icon. */
export function LangChips() {
  const { lang, setLang } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  return (
    <View style={s.langRow}>
      <Icon name="globe" size={20} color={C.muted} />
      <View style={s.seg}>
        {LANGS.map(l => (
          <Pressable key={l.id} onPress={() => setLang(l.id)} style={[s.segB, lang === l.id && s.segOn]} accessibilityRole="button" accessibilityState={{ selected: lang === l.id }}>
            <Text style={[s.segT, lang === l.id && { color: C.ink }]}>{l.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  btn: { minHeight: 52, borderRadius: RB, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", marginVertical: 6 },
  big: { minHeight: 56 },
  inner: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  btnT: { fontSize: 17, fontWeight: "600", letterSpacing: -0.1 },
  bigT: { fontSize: 18 },
  ghost: { borderWidth: 1, borderColor: C.line },
  danger: { borderWidth: 1, borderColor: C.badLine },
  card: { backgroundColor: C.card, borderRadius: R, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: C.line, ...shadow },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderRadius: 99, borderWidth: 1, paddingVertical: 5, paddingHorizontal: 11 },
  pillDot: { width: 6, height: 6, borderRadius: 3, marginRight: 7 },
  pillT: { fontSize: 15, fontWeight: "600" },
  langRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  seg: { flexDirection: "row", backgroundColor: C.line2, borderRadius: RB + 2, padding: 3, marginLeft: 10, borderWidth: 1, borderColor: C.line },
  segB: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: RB, minHeight: 40, justifyContent: "center" },
  segOn: { backgroundColor: C.isDark ? C.line : C.card, ...shadow },
  segT: { fontSize: 15, fontWeight: "600", color: C.muted }
});
