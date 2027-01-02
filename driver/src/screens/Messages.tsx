/* Owner ↔ driver messages. Owner on the left, the driver on the right. Owner messages arrive
   already translated into the driver's language (`shown`) and are read aloud; big quick
   replies send canned answers in the driver's language. Polls every 8 s while open. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Palette, R, RB, hhmm, useC, useStyles } from "../theme";
import { QUICK_KEY, langLabel, textDir, useT } from "../i18n";
import { Icon } from "../ui";
import { ApiError, Msg, QUICK_IDS, QuickId, getMessages, isTripOver, sendMessage } from "../api";
import { announce, asLang, msgText, speak, stopSpeaking, useReadAloud, useVoiceHint } from "../speech";

const POLL_MS = 8_000;
const FULL_EVERY = 4;     // every 4th poll reload the whole thread, to update the "Seen" ticks

export default function Messages({ visible, onClose, ownerName, onTripOver }: {
  visible: boolean; onClose: () => void; ownerName: string; onTripOver: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>{visible ? <Thread onClose={onClose} ownerName={ownerName} onTripOver={onTripOver} /> : null}</SafeAreaProvider>
    </Modal>
  );
}

function Thread({ onClose, ownerName, onTripOver }: { onClose: () => void; ownerName: string; onTripOver: () => void }) {
  const { t, lang, dirStyle, rtl } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);     // "text" or a quick id being sent
  const [err, setErr] = useState("");
  const [offline, setOffline] = useState(false);
  const [orig, setOrig] = useState<Record<string, boolean>>({});
  const [aloud, setAloud] = useReadAloud();
  const [hint, dismissHint] = useVoiceHint();
  const scroll = useRef<ScrollView>(null);
  const msgsRef = useRef<Msg[]>([]);
  const ticks = useRef(0);
  const over = useRef(false);
  const prefix = ownerName ? t("msgFrom", { name: ownerName }) : t("msgFromOwner");

  const merge = (list: Msg[], full: boolean) => {
    const byId = new Map((full ? [] : msgsRef.current).map(m => [m.id, m]));
    for (const m of list) byId.set(m.id, m);
    const out = [...byId.values()].sort((a, b) => a.t - b.t);
    msgsRef.current = out; setMsgs(out);
  };

  const fail = (e: unknown) => {
    if (isTripOver(e)) { if (!over.current) { over.current = true; onTripOver(); } }
    else if (e instanceof ApiError && e.offline) setOffline(true);
  };

  const poll = useCallback(async (full: boolean) => {
    try {
      const last = msgsRef.current.length ? msgsRef.current[msgsRef.current.length - 1].t : 0;
      const j = await getMessages(lang, full || !last ? undefined : last);
      setOffline(false);
      merge(j.messages, full || !last);
      if (j.ended) { if (!over.current) { over.current = true; onTripOver(); } return; }
      announce(j.messages, lang, prefix).catch(() => {});
    } catch (e) { fail(e); }
  }, [lang, prefix]);

  // full load on open and whenever the language changes (shown text changes), then poll
  useEffect(() => {
    poll(true);
    const h = setInterval(() => {
      ticks.current++;
      const waitingSeen = msgsRef.current.some(m => m.from === "driver" && !m.read_owner);
      poll(waitingSeen && ticks.current % FULL_EVERY === 0);
    }, POLL_MS);
    return () => clearInterval(h);
  }, [poll]);
  useEffect(() => () => { stopSpeaking(); }, []);

  const send = async (body: string, quick?: QuickId) => {
    body = body.trim(); if (!body || busy) return;
    setErr(""); setBusy(quick || "text");
    try {
      const j = await sendMessage(body, lang, quick);
      if (!quick) setText("");
      merge([j.message], false);
    } catch (e) {
      fail(e);
      if (!isTripOver(e)) setErr(e instanceof ApiError && e.status === 429 ? t("tooMany") : t("sendFail"));
    } finally { setBusy(null); }
  };

  const replay = (m: Msg) => {
    const o = !!orig[m.id];
    // the original is in the sender's language; the translation is in ours
    speak(msgText(m, o), o || m.from === "driver" ? asLang(m.lang, lang) : lang, { interrupt: true });
  };

  return (
    <SafeAreaView style={s.wrap}>
      <View style={s.head}>
        <Pressable onPress={onClose} style={s.round} accessibilityRole="button" accessibilityLabel={t("back")}><Icon name="arrow-left" size={22} color={C.text} /></Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[s.title, dirStyle]}>{t("messages")}</Text>
          <Text style={[s.sub, dirStyle]} numberOfLines={1}>{ownerName ? `${t("owner")} · ${ownerName}` : t("owner")}</Text>
        </View>
        <Icon name="volume" size={20} color={aloud ? C.ok : C.faint} />
        <Switch value={aloud} onValueChange={setAloud} accessibilityLabel={t("readAloud")} style={{ marginLeft: 6 }}
          trackColor={{ true: C.berry, false: C.isDark ? "#334155" : C.line }} thumbColor="#fff" />
      </View>
      <Text style={[s.aloudT, rtl && { writingDirection: "rtl" as const }]}>{t("readAloud")}</Text>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scroll} contentContainerStyle={s.list} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
          {hint ? (
            <View style={s.hint}>
              <Icon name="info" size={20} color={C.info} />
              <Text style={[s.hintT, dirStyle]}>{t("noVoice", { lang: langLabel(hint) })}</Text>
              <Pressable onPress={dismissHint} style={s.hintX} accessibilityRole="button" accessibilityLabel={t("close")}><Icon name="x" size={18} color={C.info} /></Pressable>
            </View>) : null}
          {offline ? <View style={s.off}><Icon name="wifi-off" size={18} color={C.warn} /><Text style={[s.offT, dirStyle]}>{t("noNet")}</Text></View> : null}
          {msgs && !msgs.length ? <Text style={[s.empty, rtl && { writingDirection: "rtl" as const }]}>{t("noMessages")}</Text> : null}
          {(msgs || []).map(m => {
            const mine = m.from === "driver";
            const o = !!orig[m.id];
            return (
              <View key={m.id} style={[s.bubbleRow, mine ? { justifyContent: "flex-end" } : null]}>
                <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                  <Text style={[s.msgT, mine && { color: "#fff" }, textDir(msgText(m, o))]}>{msgText(m, o)}</Text>
                  {!mine && m.translated ? (
                    <Pressable onPress={() => setOrig(x => ({ ...x, [m.id]: !o }))} hitSlop={8}>
                      <Text style={[s.tr, dirStyle]}>{t("translatedTag")} · <Text style={s.trLink}>{o ? t("showTranslated") : t("showOriginal")}</Text></Text>
                    </Pressable>) : null}
                  <View style={s.meta}>
                    <Pressable onPress={() => replay(m)} style={s.speak} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("listen")}>
                      <Icon name="volume" size={20} color={mine ? "#fff" : C.berry} />
                    </Pressable>
                    <View style={{ flex: 1 }} />
                    <Text style={[s.time, mine && { color: "#fecdd3" }]}>{hhmm(m.t)}</Text>
                    {mine ? (
                      <View style={{ marginLeft: 6 }} accessibilityLabel={m.read_owner ? t("seenTick") : t("sentTick")}>
                        <Icon name={m.read_owner ? "check-double" : "check"} size={18} color={m.read_owner ? "#bbf7d0" : "#fecdd3"} width={2.2} />
                      </View>) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>

        <View style={s.bottom}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quick} keyboardShouldPersistTaps="handled">
            {QUICK_IDS.map(q => (
              <Pressable key={q} onPress={() => send(t(QUICK_KEY[q]), q)} disabled={!!busy} accessibilityRole="button"
                style={({ pressed }) => [s.q, pressed && { backgroundColor: C.soft }, busy === q && { opacity: 0.5 }]}>
                <Text style={s.qT}>{t(QUICK_KEY[q])}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {err ? <Text style={[s.err, dirStyle]}>{err}</Text> : null}
          <View style={s.inputRow}>
            <TextInput value={text} onChangeText={setText} placeholder={t("typeMsg")} placeholderTextColor={C.faint} style={[s.input, rtl || textDir(text).writingDirection ? { textAlign: "right" as const, writingDirection: "rtl" as const } : null]}
              multiline maxLength={500} />
            <Pressable onPress={() => send(text)} disabled={!text.trim() || !!busy} accessibilityRole="button" accessibilityLabel={t("send")}
              style={({ pressed }) => [s.sendB, { backgroundColor: pressed ? C.dark : C.berry, opacity: !text.trim() || busy ? 0.45 : 1 }]}>
              <Icon name="send" size={22} color="#fff" width={2} />
            </Pressable>
          </View>
          <View style={s.micRow}><Icon name="mic" size={14} color={C.faint} /><Text style={[s.micT, dirStyle]}>{t("micHint")}</Text></View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 2, backgroundColor: C.card },
  round: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  title: { fontSize: 20, fontWeight: "700", color: C.ink, letterSpacing: -0.3 },
  sub: { fontSize: 15, color: C.muted, marginTop: 1 },
  aloudT: { fontSize: 13, color: C.muted, textAlign: "right", paddingHorizontal: 16, paddingBottom: 8, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line },
  list: { padding: 14, paddingBottom: 10, flexGrow: 1 },
  empty: { fontSize: 17, color: C.muted, textAlign: "center", marginTop: 40, lineHeight: 25, paddingHorizontal: 20 },
  hint: { flexDirection: "row", alignItems: "flex-start", backgroundColor: C.infoBg, borderWidth: 1, borderColor: C.infoLine, borderRadius: R, padding: 12, marginBottom: 12 },
  hintT: { flex: 1, color: C.info, fontSize: 15, marginLeft: 10, lineHeight: 21 },
  hintX: { padding: 2, marginLeft: 8 },
  off: { flexDirection: "row", alignItems: "center", backgroundColor: C.warnBg, borderWidth: 1, borderColor: C.warnLine, borderRadius: R, padding: 10, marginBottom: 12 },
  offT: { flex: 1, color: C.warn, fontSize: 15, fontWeight: "600", marginLeft: 8 },
  bubbleRow: { flexDirection: "row", marginBottom: 10 },
  bubble: { maxWidth: "84%", borderRadius: 14, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
  theirs: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderTopLeftRadius: 4 },
  mine: { backgroundColor: C.berry, borderTopRightRadius: 4 },
  msgT: { fontSize: 19, lineHeight: 27, color: C.ink },
  tr: { fontSize: 13, color: C.muted, marginTop: 4 },
  trLink: { color: C.info, fontWeight: "600", textDecorationLine: "underline" },
  meta: { flexDirection: "row", alignItems: "center", marginTop: 4, minWidth: 120 },
  speak: { paddingVertical: 4, paddingRight: 8 },
  time: { fontSize: 13, color: C.muted },
  bottom: { borderTopWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingBottom: 6 },
  quick: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  q: { minHeight: 52, justifyContent: "center", paddingHorizontal: 18, borderRadius: 26, borderWidth: 1.5, borderColor: C.berry, marginRight: 8, backgroundColor: C.card },
  qT: { fontSize: 17, fontWeight: "600", color: C.berry },
  err: { color: C.bad, fontSize: 15, fontWeight: "600", paddingHorizontal: 16, paddingTop: 6 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 12, paddingTop: 8 },
  input: { flex: 1, fontSize: 18, color: C.ink, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, borderRadius: RB + 6,
    paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, minHeight: 52, maxHeight: 130 },
  sendB: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", marginLeft: 8 },
  micRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 6 },
  micT: { fontSize: 13, color: C.faint, marginLeft: 6, flexShrink: 1 }
});
