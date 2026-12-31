/* Language button + list (native names, order of docs/CONTRACT.md). Used on the first
   walkthrough slide and on the offline screen. */
import React, { useState } from "react";
import { FlatList, Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { LANGS, langName, useT } from "./i18n";
import { Palette, useC, useStyles } from "./theme";

export default function LangPicker() {
  const { lang, setLang, t, rtl } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  return (<>
    <Pressable style={({ pressed }) => [s.btn, pressed && { backgroundColor: C.line2 }]} onPress={() => setOpen(true)}
      accessibilityRole="button" accessibilityLabel={t("chooseLang")} hitSlop={6}>
      <Icon name="globe" size={16} color={C.text} /><Text style={s.btnT}>{langName(lang)}</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
        <SafeAreaView style={s.sheet}>
          <Text style={[s.h, rtl]}>{t("chooseLang")}</Text>
          <FlatList data={LANGS as unknown as { code: typeof lang; name: string }[]} keyExtractor={x => x.code}
            renderItem={({ item }) => (
              <Pressable style={({ pressed }) => [s.row, pressed && { backgroundColor: C.line2 }]} onPress={() => { setLang(item.code); setOpen(false); }}
                accessibilityRole="button" accessibilityState={{ selected: item.code === lang }}>
                <Text style={[s.rowT, item.code === "ur" && { writingDirection: "rtl" }]}>{item.name}</Text>
                {item.code === lang && <Icon name="check" size={18} color={C.berry} />}
              </Pressable>)} />
        </SafeAreaView>
      </Pressable>
    </Modal>
  </>);
}
const makeStyles = (C: Palette) => StyleSheet.create({
  btn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  btnT: { color: C.ink, fontSize: 14, fontWeight: "500" },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: 24 },
  sheet: { backgroundColor: C.card, borderRadius: 10, maxHeight: "80%", paddingVertical: 8, overflow: "hidden" },
  h: { fontSize: 16, fontWeight: "600", color: C.ink, paddingHorizontal: 18, paddingVertical: 10 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, minHeight: 48, borderTopWidth: 1, borderTopColor: C.line2 },
  rowT: { fontSize: 17, color: C.ink }
});
