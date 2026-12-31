/* Join the trip with the 6-character code the owner sent. */
import React, { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Palette, R, RB, useC, useStyles } from "../theme";
import { useT } from "../i18n";
import { Btn, Icon, LangPicker } from "../ui";
import { ApiError, join, phoneOk } from "../api";

export default function Join({ onJoined, onHelp, notice }: { onJoined: () => void; onHelp: () => void; notice?: string }) {
  const { t, lang, dirStyle } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { AsyncStorage.multiGet(["btd.name", "btd.phone"]).then(([[, n], [, p]]) => { if (n) setName(n); if (p) setPhone(p); }); }, []);

  const go = async () => {
    setErr("");
    if (code.length !== 6) { setErr(t("badCode")); return; }
    if (!phoneOk(phone)) { setErr(t("badPhone")); return; }
    setBusy(true);
    try {
      await AsyncStorage.multiSet([["btd.name", name.trim()], ["btd.phone", phone.trim()]]);
      await join(code, name.trim(), phone.trim(), lang);
      onJoined();
    } catch (e: any) {
      setErr(e instanceof ApiError ? (e.offline ? t("noNet") : e.status === 404 ? t("codeNotFound") : e.status === 429 ? t("tooMany") : t("err")) : t("err"));
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={s.wrap}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.top}>
            <Image source={require("../../assets/icon.png")} style={s.logo} />
            <Text style={[s.brand, dirStyle]} numberOfLines={1}>{t("appName")}</Text>
            <Pressable onPress={onHelp} style={s.help} accessibilityRole="button" accessibilityLabel={t("help")}><Icon name="help" size={24} color={C.text} /></Pressable>
          </View>
          {notice ? <View style={s.notice}><Icon name="check-circle" size={22} color={C.ok} /><Text style={[s.noticeT, dirStyle]}>{notice}</Text></View> : null}
          <LangPicker style={{ alignSelf: "flex-start", marginBottom: 20 }} />
          <Text style={[s.h, dirStyle]}>{t("joinTitle")}</Text>
          <Text style={[s.p, dirStyle]}>{t("joinHelp")}</Text>
          <Text style={[s.label, dirStyle]}>{t("code")}</Text>
          <TextInput value={code} onChangeText={v => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            autoCapitalize="characters" autoCorrect={false} autoComplete="off" maxLength={6} placeholder="K7P2QX" placeholderTextColor={C.isDark ? C.faint : "#cbd5e1"}
            style={s.code} returnKeyType="next" textContentType="oneTimeCode" />
          <Text style={[s.label, dirStyle]}>{t("yourName")}</Text>
          <TextInput value={name} onChangeText={setName} style={[s.input, dirStyle]} maxLength={60} autoComplete="name" />
          <Text style={[s.label, dirStyle]}>{t("yourPhone")}</Text>
          <TextInput value={phone} onChangeText={v => setPhone(v.replace(/[^0-9+ ]/g, ""))} style={s.input} keyboardType="phone-pad" maxLength={20} autoComplete="tel" />
          {err ? <View style={s.err}><Icon name="alert-triangle" size={20} color={C.bad} /><Text style={[s.errT, dirStyle]}>{err}</Text></View> : null}
          <Btn big title={busy ? t("joining") : t("join")} busy={busy} disabled={code.length !== 6} onPress={go} style={{ marginTop: 18 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 20, paddingBottom: 60 },
  top: { flexDirection: "row", alignItems: "center", marginBottom: 28 },
  logo: { width: 36, height: 36, borderRadius: 8, marginRight: 10 },
  brand: { flex: 1, fontSize: 18, fontWeight: "600", color: C.ink, letterSpacing: -0.3 },
  help: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  notice: { flexDirection: "row", alignItems: "center", backgroundColor: C.okBg, borderWidth: 1, borderColor: C.okLine, padding: 14, borderRadius: R, marginBottom: 18 },
  noticeT: { flex: 1, color: C.ok, fontSize: 17, fontWeight: "600", marginLeft: 10 },
  h: { fontSize: 28, fontWeight: "700", color: C.ink, letterSpacing: -0.5 },
  p: { fontSize: 17, color: C.muted, marginTop: 6, marginBottom: 20, lineHeight: 25 },
  label: { fontSize: 16, fontWeight: "600", color: C.text, marginTop: 14, marginBottom: 8 },
  code: { fontSize: 36, fontWeight: "600", letterSpacing: 10, textAlign: "center", color: C.ink, backgroundColor: C.card,
    borderWidth: 1.5, borderColor: C.isDark ? "#334155" : "#cbd5e1", borderRadius: R, paddingVertical: 16, fontVariant: ["tabular-nums"] },
  input: { fontSize: 19, color: C.ink, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: RB, paddingHorizontal: 16, paddingVertical: 14, minHeight: 54 },
  err: { flexDirection: "row", alignItems: "center", backgroundColor: C.badBg, borderWidth: 1, borderColor: C.badLine, borderRadius: R, padding: 12, marginTop: 16 },
  errT: { flex: 1, color: C.bad, fontSize: 16, fontWeight: "600", marginLeft: 10 }
});
