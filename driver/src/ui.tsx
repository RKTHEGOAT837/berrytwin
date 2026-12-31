import React, { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from "react-native";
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

/** Language picker: a button with the current language's native name; tap → a list of all
    13 languages in their own script, the current one ticked. `compact` = header-sized. */
export function LangPicker({ compact, style }: { compact?: boolean; style?: ViewStyle }) {
  const { lang, setLang, t } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const cur = LANGS.find(l => l.id === lang) || LANGS[0];
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${t("language")}: ${cur.label}`}
        style={({ pressed }) => [compact ? s.lpCompact : s.lpBtn, pressed && { backgroundColor: C.line2 }, style]}>
        <Icon name="globe" size={20} color={C.muted} />
        <Text style={[s.lpT, compact && { fontSize: 16 }]} numberOfLines={1}>{cur.label}</Text>
        <Icon name="chevron-down" size={18} color={C.faint} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.lpShade} onPress={() => setOpen(false)} accessibilityLabel={t("close")}>
          <Pressable style={s.lpSheet} onPress={() => {}}>
            <View style={s.lpHead}>
              <Icon name="globe" size={20} color={C.text} />
              <Text style={s.lpH}>{t("chooseLang")}</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("close")}><Icon name="x" size={20} color={C.text} /></Pressable>
            </View>
            <ScrollView>
              {LANGS.map(l => {
                const on = l.id === lang;
                return (
                  <Pressable key={l.id} onPress={() => { setLang(l.id); setOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={({ pressed }) => [s.lpRow, on && { backgroundColor: C.soft }, pressed && { backgroundColor: C.line2 }]}>
                    <Text style={[s.lpName, on && { color: C.berry }, l.rtl && { writingDirection: "rtl" }]}>{l.label}</Text>
                    {on ? <Icon name="check" size={22} color={C.berry} width={2.2} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
/** Kept for old call sites: now the picker. */
export const LangChips = () => <View style={{ alignItems: "center" }}><LangPicker /></View>;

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
  lpBtn: { flexDirection: "row", alignItems: "center", alignSelf: "center", minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, gap: 8 },
  lpCompact: { flexDirection: "row", alignItems: "center", height: 48, maxWidth: 150, paddingHorizontal: 12, borderRadius: 24, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, gap: 6 },
  lpT: { fontSize: 17, fontWeight: "600", color: C.ink, flexShrink: 1 },
  lpShade: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "center", padding: 24 },
  lpSheet: { backgroundColor: C.card, borderRadius: R, maxHeight: "85%", overflow: "hidden", borderWidth: 1, borderColor: C.line },
  lpHead: { flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: 1, borderColor: C.line, gap: 10 },
  lpH: { flex: 1, fontSize: 18, fontWeight: "700", color: C.ink },
  lpRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 54, paddingHorizontal: 20, borderBottomWidth: 1, borderColor: C.line2 },
  lpName: { fontSize: 20, color: C.ink }
});
