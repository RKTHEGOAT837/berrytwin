/* The main screen: trip, messages, route recording, hotspot reminder, berries, Bluetooth. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Palette, R, RB, hhmm, toMs, useC, useStyles } from "../theme";
import { langLabel, useT } from "../i18n";
import { Btn, Card, Dot, Icon, IconName, LangPicker, Pill } from "../ui";
import { ApiError, Dev, Msg, TripResp, bleHeartbeat, cachedTrip, fetchTrip, getMessages, isTripOver, leave, phoneOk, updateProfile, uploadRows } from "../api";
import { announce, msgText, useReadAloud, useVoiceHint } from "../speech";
import Messages from "./Messages";
import { SEND_EVERY_MS, flush, gpsStatus, startTracking, stopTracking, tripEndedInBackground } from "../gps";
import { Berry, BerryInfo, BleError, Found, advName, scan } from "../ble";

const TRIP_REFRESH_MS = 60_000;
const HEARTBEAT_MS = 60_000;
const UPLOAD_CHUNK = 2000;
const KEEP_AWAKE_KEY = "btd.keepAwake";

type Gps = Awaited<ReturnType<typeof gpsStatus>>;

export default function Status({ onEnded, onHelp }: { onEnded: (why: "done" | "left") => void; onHelp: () => void }) {
  const { t, lang, dirStyle, dirText } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [data, setData] = useState<TripResp | null>(null);
  const [skew, setSkew] = useState(0);              // phone clock minus server clock
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [gps, setGps] = useState<Gps | null>(null);
  const [awake, setAwake] = useState(false);
  const [, tick] = useState(0);

  // messages
  const [msgOpen, setMsgOpen] = useState(false);
  const [unseen, setUnseen] = useState(0);              // owner messages fetched here but not opened yet
  const [banner, setBanner] = useState<Msg | null>(null);
  const [details, setDetails] = useState(false);
  const [aloud, setAloud] = useReadAloud();
  const [hint, dismissHint] = useVoiceHint();
  const langRef = useRef(lang); langRef.current = lang;
  const tRef = useRef(t); tRef.current = t;
  const msgOpenRef = useRef(false); msgOpenRef.current = msgOpen;
  const checking = useRef(false);

  // Bluetooth
  const berry = useRef<Berry | null>(null);
  const [bInfo, setBInfo] = useState<BerryInfo | null>(null);
  const [bName, setBName] = useState("");
  const [bBusy, setBBusy] = useState<string | null>(null);     // device id (or "*") being connected
  const [bMsg, setBMsg] = useState("");
  const [sending, setSending] = useState<number | null>(null); // rows pulled so far, null = idle
  const ended = useRef(false);

  const finish = useCallback(async (why: "done" | "left") => {
    if (ended.current) return; ended.current = true;
    await berry.current?.disconnect().catch(() => {});
    await stopTracking(why === "left").catch(() => {});
    onEnded(why);
  }, [onEnded]);

  /** The owner wrote while the Messages screen is closed: fetch, vibrate, read aloud, show a banner.
      (Fetching marks them read for the owner — they have been read aloud to the driver.) */
  const checkNew = useCallback(async (ownerName: string) => {
    if (checking.current || msgOpenRef.current) return;
    checking.current = true;
    try {
      const l = langRef.current;
      const j = await getMessages(l);
      const fresh = await announce(j.messages, l, ownerName ? tRef.current("msgFrom", { name: ownerName }) : tRef.current("msgFromOwner"));
      if (fresh.length && !msgOpenRef.current) { setUnseen(n => n + fresh.length); setBanner(fresh[fresh.length - 1]); }
    } catch (e) { if (isTripOver(e)) finish("done"); }
    finally { checking.current = false; }
  }, [finish]);

  const load = useCallback(async () => {
    try {
      const j = await fetchTrip(langRef.current);
      setData(j); setOffline(false); setFetchedAt(Date.now());
      if (j.server_time) setSkew(Date.now() - toMs(j.server_time)!);
      if (j.trip.status === "done" || j.trip.end) { finish("done"); return; }
      if (j.unread && !msgOpenRef.current) checkNew(j.owner?.name || "");
    } catch (e) {
      if (isTripOver(e)) finish("done");
      else if (e instanceof ApiError && e.offline) setOffline(true);
    }
  }, [finish, checkNew]);

  // tell the owner's side which language to translate into
  const firstLang = useRef(true);
  useEffect(() => {
    if (firstLang.current) { firstLang.current = false; return; }
    updateProfile({ lang }).catch(e => { if (isTripOver(e)) finish("done"); });
  }, [lang]);

  const openMessages = () => { setUnseen(0); setBanner(null); setMsgOpen(true); };
  const closeMessages = () => { setMsgOpen(false); setUnseen(0); load(); };

  const loadGps = useCallback(async () => {
    setGps(await gpsStatus());
    if (await tripEndedInBackground()) finish("done");
  }, [finish]);

  // first load + timers
  useEffect(() => {
    cachedTrip().then(c => c && setData(d => d || c));
    load(); loadGps();
    startTracking().then(loadGps).catch(() => {});
    const a = setInterval(load, TRIP_REFRESH_MS);
    const b = setInterval(() => { flush().then(loadGps).catch(() => {}); }, SEND_EVERY_MS);
    const c = setInterval(() => { loadGps(); tick(x => x + 1); }, 5000);
    const sub = AppState.addEventListener("change", s => { if (s === "active") { load(); flush().then(loadGps).catch(() => {}); } });
    AsyncStorage.getItem(KEEP_AWAKE_KEY).then(v => setAwake(v === "1"));
    return () => { clearInterval(a); clearInterval(b); clearInterval(c); sub.remove(); };
  }, [load, loadGps]);

  useEffect(() => {
    if (awake) activateKeepAwakeAsync("btd").catch(() => {}); else deactivateKeepAwake("btd").catch(() => {});
    AsyncStorage.setItem(KEEP_AWAKE_KEY, awake ? "1" : "0");
    return () => { deactivateKeepAwake("btd").catch(() => {}); };
  }, [awake]);

  // Bluetooth heartbeat while connected
  useEffect(() => {
    if (!bInfo?.id) return;
    const beat = async () => { const b = berry.current; if (!b?.device) return; bleHeartbeat(bInfo.id, true, await b.rssi(), b.info?.bat ?? null); };
    beat();
    const h = setInterval(beat, HEARTBEAT_MS);
    return () => clearInterval(h);
  }, [bInfo?.id]);
  useEffect(() => () => { berry.current?.disconnect(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), flush().catch(() => 0).then(loadGps), berry.current?.device ? berry.current.refreshInfo().then(setBInfo).catch(() => {}) : null]);
    setRefreshing(false);
  };

  const pick = (found: Found[]) => new Promise<Found | null>(res => {
    if (found.length === 1) return res(found[0]);
    const label = (f: Found) => {
      const d = data?.devices.find(x => advName(x.id).toUpperCase() === f.name.toUpperCase());
      return `${d ? d.label || d.name : f.name} (${f.rssi ?? "?"} dBm)`;
    };
    Alert.alert(t("pickBerry"), t("pickHelp"),
      [...found.slice(0, 6).map(f => ({ text: label(f), onPress: () => res(f) })), { text: t("cancel"), style: "cancel" as const, onPress: () => res(null) }],
      { cancelable: true, onDismiss: () => res(null) });
  });

  /** Bluetooth errors in the driver's language. */
  const bleMsg = (e: unknown) => {
    if (!(e instanceof BleError)) return t("err");
    return e.code === "off" ? t("btOff") : e.code === "perm" ? t("btPerm") : e.code === "none" ? t("noBerryFound")
      : e.code === "timeout" ? t("bleNoAnswer") : e.code === "gone" ? t("bleLost") : t("bleFail");
  };

  const connect = async (dev?: Dev) => {
    setBMsg(""); setBBusy(dev?.id || "*");
    try {
      const old = berry.current;
      if (old?.device) { if (old.info?.id) bleHeartbeat(old.info.id, false); await old.disconnect(); }
      setBInfo(null);
      setBMsg(t("searching"));
      const want = dev ? advName(dev.id) : undefined;
      const found = await scan(5000, want);
      if (!found.length) throw new BleError("none");
      const exact = want ? found.find(f => f.name.toUpperCase() === want.toUpperCase()) : undefined;
      const chosen = exact || (await pick(found));
      if (!chosen) { setBMsg(""); return; }
      setBMsg(t("connecting"));
      const b = new Berry();
      b.onInfo = i => setBInfo({ ...i });
      b.onDisconnect = () => {
        if (berry.current === b) { if (b.info?.id) bleHeartbeat(b.info.id, false); berry.current = null; setBInfo(null); setBName(""); setSending(null); }
      };
      berry.current = b;
      const info = await b.connect(chosen);
      setBInfo({ ...info }); setBName(chosen.name); setBMsg("");
    } catch (e: any) {
      berry.current = null;
      setBMsg(bleMsg(e));
    } finally { setBBusy(null); }
  };

  const disconnect = async () => {
    const b = berry.current; berry.current = null;
    if (b?.info?.id) bleHeartbeat(b.info.id, false);
    await b?.disconnect(); setBInfo(null); setBName(""); setBMsg("");
  };

  const sendNow = async () => {
    const b = berry.current; if (!b?.device || !b.info?.id) return;
    setSending(0); setBMsg("");
    try {
      const { rows, upto } = await b.dump(n => setSending(n));
      for (let i = 0; i < rows.length; i += UPLOAD_CHUNK) await uploadRows(b.info.id, rows.slice(i, i + UPLOAD_CHUNK), b.info.fw, b.info.bat ?? null);
      if (upto) await b.ack(upto);            // only after the server has them
      setBInfo({ ...(await b.refreshInfo()) });
      setBMsg(t("sent", { n: rows.length }));
      load();
    } catch (e: any) {
      if (isTripOver(e)) { finish("done"); return; }
      setBMsg(e instanceof ApiError ? (e.offline ? t("sendFailNet") : t("err")) : bleMsg(e));
    } finally { setSending(null); }
  };

  const endTrip = () => Alert.alert(t("endQ"), t("endMsg"), [
    { text: t("no"), style: "cancel" },
    { text: t("yes"), style: "destructive", onPress: async () => {
      await flush().catch(() => 0);
      try { await leave(); } catch (e) { if (!isTripOver(e) && e instanceof ApiError && !e.offline) { /* still end locally */ } }
      finish("left");
    } }
  ]);

  const ago = (ms: number | null) => {
    if (!ms) return t("offline");
    const m = Math.round((Date.now() - skew - ms) / 60000);
    return m <= 0 ? t("justNow") : `${m} ${t("ago")}`;
  };

  const trip = data?.trip;
  const ownerName = data?.owner?.name || "";
  const badge = Math.max(unseen, msgOpen ? 0 : data?.unread || 0);
  const devices = data?.devices || [];
  const gpsOk = !!gps?.on && (!gps.lastFix || Date.now() - gps.lastFix < 5 * 60_000);
  const connectedDevId = bInfo?.id;
  const unknownConnected = !!bInfo && !devices.some(d => d.id === connectedDevId);

  const blePanel = (dev?: Dev) => {
    if (!bInfo) return null;
    const unsent = bInfo.unsent ?? 0;
    const lost = bInfo.link === "lost" || bInfo.link === "never" || dev?.link === "lost";
    return (
      <View style={s.ble}>
        <View style={s.row}><Icon name="bluetooth" size={20} color={C.info} /><Text style={[s.bleH, dirStyle]} numberOfLines={1}>{t("connected")} · {bName}</Text></View>
        <View style={s.stats}>
          {bInfo.bat != null ? <Stat k={t("battery")} v={`${bInfo.bat}%`} /> : null}
          <Stat k={t("unsent")} v={String(unsent)} warn={unsent > 0} />
          <Stat k={t("link")} v={bInfo.link === "ok" ? <Icon name="check-circle" size={26} color={C.ok} /> : bInfo.link === "lost" ? <Icon name="wifi-off" size={26} color={C.lost} /> : "—"} />
        </View>
        {unsent > 0 && lost ? (
          <Btn big kind="primary" icon="upload" busy={sending !== null} title={sending !== null ? `${t("sending")} ${sending}` : t("sendNow")} onPress={sendNow} />
        ) : unsent > 0 ? <Text style={[s.small, dirStyle]}>{t("willSendItself")}</Text> : null}
        <Btn kind="ghost" title={t("disconnect")} onPress={disconnect} disabled={sending !== null} />
      </View>
    );
  };

  return (
    <SafeAreaView style={s.wrap} edges={["top", "left", "right"]}>
      <View style={s.head}>
        <Image source={require("../../assets/icon.png")} style={s.logo} />
        <Text style={[s.brand, dirStyle]} numberOfLines={1}>{t("appName")}</Text>
        <LangPicker compact />
        <Pressable onPress={onHelp} style={s.round} accessibilityRole="button" accessibilityLabel={t("help")}><Icon name="help" size={22} color={C.text} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.berry]} tintColor={C.berry} progressBackgroundColor={C.card} />}>
        {/* trip */}
        <Card style={s.tripCard}>
          <Text style={[s.tripK, dirStyle]}>{t("trip")}</Text>
          <Text style={[s.tripName, dirStyle]}>{trip?.name || "—"}</Text>
          {(trip?.from || trip?.to) ? (
            <View style={[s.row, { marginTop: 8, flexWrap: "wrap" }]}>
              <Text style={[s.route, dirStyle]}>{trip?.from || "?"}</Text>
              <View style={{ marginHorizontal: 8 }}><Icon name="arrow-right" size={20} color="#94a3b8" /></View>
              <Text style={[s.route, dirStyle]}>{trip?.to || "?"}</Text>
            </View>) : null}
          {trip?.vehicle ? <IconLine icon="truck" color="#94a3b8" style={s.tripSub}>{trip.vehicle}</IconLine> : null}
          <IconLine icon={offline ? "wifi-off" : "refresh"} color={offline ? "#fca5a5" : "#94a3b8"} style={[s.tripSub, offline && { color: "#fca5a5" }]}>
            {offline ? t("noNet") : `${t("updated")} ${hhmm(fetchedAt)} · ${t("refresh")}`}
          </IconLine>
        </Card>

        {/* new message banner */}
        {banner ? (
          <Pressable onPress={openMessages} style={({ pressed }) => [s.banner, pressed && { backgroundColor: C.dark }]} accessibilityRole="button">
            <View style={s.row}>
              <Icon name="message" size={22} color="#fff" width={2} />
              <Text style={[s.bannerH, dirStyle]}>{t("newMsgBanner")}</Text>
            </View>
            <Text style={[s.bannerT, dirStyle]} numberOfLines={2}>{msgText(banner)}</Text>
          </Pressable>) : null}

        {/* messages */}
        <Pressable onPress={openMessages} accessibilityRole="button" accessibilityLabel={t("messages")}
          style={({ pressed }) => [s.msgCard, pressed && { backgroundColor: C.line2 }]}>
          <View style={[s.badge, { backgroundColor: C.soft }]}><Icon name="message" size={24} color={C.berry} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.big, dirStyle]}>{t("messages")}</Text>
            {ownerName ? <Text style={[s.small, dirStyle]} numberOfLines={1}>{t("owner")} · {ownerName}</Text> : null}
          </View>
          {badge ? <View style={s.unread}><Text style={s.unreadT}>{badge > 99 ? "99+" : badge}</Text></View> : null}
          <Icon name="chevron-right" size={22} color={C.faint} />
        </Pressable>
        {hint ? (
          <View style={s.hint}>
            <Icon name="info" size={20} color={C.info} />
            <Text style={[s.hintT, dirStyle]}>{t("noVoice", { lang: langLabel(hint) })}</Text>
            <Pressable onPress={dismissHint} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("close")}><Icon name="x" size={18} color={C.info} /></Pressable>
          </View>) : null}

        {/* route recording */}
        <Card style={gpsOk ? undefined : { backgroundColor: C.badBg, borderColor: C.badLine }}>
          <View style={s.row}>
            <View style={[s.badge, { backgroundColor: gpsOk ? C.okBg : C.card }]}><Icon name="map-pin" size={24} color={gpsOk ? C.ok : C.bad} /></View>
            <Text style={[s.big, { flex: 1 }, dirStyle]}>{gpsOk ? t("recording") : t("gpsOff")}</Text>
            <Dot color={gpsOk ? C.ok : C.bad} />
          </View>
          <View style={s.sep} />
          <IconLine icon="clock" style={s.line}>{t("lastFix")}: <Text style={[s.b, dirStyle]}>{hhmm(gps?.lastFix)}</Text></IconLine>
          <IconLine icon="upload" style={s.line}>{t("waiting")}: <Text style={[s.b, dirStyle]}>{gps?.waiting ?? 0} {t("points")}</Text></IconLine>
          {gps && !gps.background ? (<>
            <View style={s.warnBox}><Icon name="alert-triangle" size={20} color={C.warn} /><Text style={[s.warn, dirStyle]}>{t("bgWarn")}</Text></View>
            <Btn kind="ghost" icon="settings" title={t("openSettings")} onPress={() => Linking.openSettings()} />
          </>) : null}
          {!gps?.on ? <Btn icon="map-pin" title={t("gpsFix")} onPress={() => startTracking().then(r => { if (r === "denied") Linking.openSettings(); loadGps(); }).catch(() => Linking.openSettings())} /> : null}
        </Card>

        {/* hotspot */}
        <Card>
          <View style={s.row}>
            <View style={[s.badge, { backgroundColor: C.warnBg }]}><Icon name="wifi" size={24} color={C.warn} /></View>
            <Text style={[s.big, { flex: 1 }, dirStyle]}>{t("hotspot")}</Text>
          </View>
          <Text style={[s.tip, dirStyle]}>{t("hotspotTip")}</Text>
        </Card>

        {/* berries */}
        <View style={[s.row, { marginTop: 10, marginBottom: 10 }]}>
          <Text style={[s.section, { flex: 1 }, dirStyle]}>{t("berries")}</Text>
          {devices.length ? <Text style={[s.count, dirStyle]}>{devices.length}</Text> : null}
        </View>
        {!devices.length ? <Card><Text style={[s.line, dirStyle]}>{t("noBerries")}</Text></Card> : null}
        {devices.map(d => {
          const lastSeen = toMs(d.last_seen);
          const lost = d.link === "lost";
          return (
            <Card key={d.id} style={lost ? { borderColor: C.lostLine, borderLeftWidth: 4, borderLeftColor: C.lost } : undefined}>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.devName, dirStyle]}>{d.label || d.name}</Text>
                  {d.label && d.name ? <Text style={[s.small, dirStyle]}>{d.name}</Text> : null}
                </View>
                {d.battery != null ? <IconLine icon="battery" style={[s.line, { marginTop: 0 }]}><Text style={[s.b, dirStyle]}>{`${d.battery}%`}</Text></IconLine> : null}
              </View>
              <View style={[s.row, { marginTop: 8 }]}><Dot color={d.online ? C.ok : C.faint} />
                <Text style={[s.line, { marginTop: 0 }, dirStyle]}>{d.online ? t("online") : t("seen")} · {ago(lastSeen)}</Text></View>
              <Pill style={{ marginTop: 10, marginBottom: 6 }} tone={lost ? "lost" : d.link === "ok" ? "ok" : "neutral"}
                label={lost ? `${t("linkLost")}${d.lost_since ? ` · ${t("lostSince")} ${hhmm(toMs(d.lost_since)! + skew)}` : ""}` : d.link === "ok" ? t("linkOk") : t("linkUnknown")} />
              {connectedDevId === d.id ? blePanel(d) : (
                <Btn kind={lost ? "primary" : "ghost"} icon="bluetooth" title={bBusy === d.id ? t("connecting") : t("connectBle")} busy={bBusy === d.id}
                  disabled={!!bBusy || sending !== null} onPress={() => connect(d)} />
              )}
              {bBusy === d.id && bMsg ? <Text style={[s.small, dirStyle]}>{bMsg}</Text> : null}
            </Card>
          );
        })}
        {unknownConnected ? <Card>{blePanel()}</Card> : null}
        {!devices.length && !bInfo ? <Btn kind="ghost" icon="bluetooth" title={t("connectBle")} busy={bBusy === "*"} onPress={() => connect()} /> : null}
        {bMsg && !bBusy ? <Text style={[s.small, { textAlign: "center", marginBottom: 10 }, dirText]}>{bMsg}</Text> : null}

        {/* my details, read aloud, keep awake, end */}
        <Pressable onPress={() => setDetails(true)} accessibilityRole="button" style={({ pressed }) => [s.msgCard, pressed && { backgroundColor: C.line2 }]}>
          <Icon name="user" size={22} color={C.muted} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[s.line, { marginTop: 0 }, dirStyle]}>{t("myDetails")}</Text>
            {data?.phone ? <Text style={[s.small, dirStyle]}>{data.phone}</Text> : null}
          </View>
          <Icon name="chevron-right" size={22} color={C.faint} />
        </Pressable>
        <Card style={s.rowCard}>
          <Icon name="volume" size={22} color={C.muted} />
          <Text style={[s.line, { flex: 1, marginTop: 0, marginLeft: 12 }, dirStyle]}>{t("readAloud")}</Text>
          <Switch value={aloud} onValueChange={setAloud} trackColor={{ true: C.ok, false: C.isDark ? "#334155" : C.line }} thumbColor="#fff" />
        </Card>
        <Card style={s.rowCard}>
          <Icon name="sun" size={22} color={C.muted} />
          <Text style={[s.line, { flex: 1, marginTop: 0, marginLeft: 12 }, dirStyle]}>{t("keepAwake")}</Text>
          <Switch value={awake} onValueChange={setAwake} trackColor={{ true: C.ok, false: C.isDark ? "#334155" : C.line }} thumbColor="#fff" />
        </Card>
        <Btn kind="danger" icon="log-out" title={t("endTrip")} onPress={endTrip} style={{ marginTop: 6, marginBottom: 30 }} />
      </ScrollView>
      <Messages visible={msgOpen} onClose={closeMessages} ownerName={ownerName} onTripOver={() => { setMsgOpen(false); finish("done"); }} />
      <DetailsSheet visible={details} phone={data?.phone || ""} onClose={() => setDetails(false)}
        onSaved={p => setData(d => (d ? { ...d, phone: p } : d))} onTripOver={() => { setDetails(false); finish("done"); }} />
    </SafeAreaView>
  );
}

/** "My details": the name and phone number the owner sees. */
function DetailsSheet({ visible, phone: serverPhone, onClose, onSaved, onTripOver }: {
  visible: boolean; phone: string; onClose: () => void; onSaved: (phone: string) => void; onTripOver: () => void;
}) {
  const { t, dirStyle } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!visible) return;
    setErr("");
    AsyncStorage.multiGet(["btd.name", "btd.phone"]).then(([[, n], [, p]]) => { setName(n || ""); setPhone(serverPhone || p || ""); });
  }, [visible]);
  const save = async () => {
    setErr("");
    if (!phoneOk(phone)) { setErr(t("badPhone")); return; }
    setBusy(true);
    try {
      const j = await updateProfile({ name: name.trim(), phone: phone.trim() });
      await AsyncStorage.multiSet([["btd.name", j.name ?? name.trim()], ["btd.phone", j.phone ?? phone.trim()]]);
      onSaved(j.phone ?? phone.trim()); onClose();
    } catch (e: any) {
      if (isTripOver(e)) { onTripOver(); return; }
      setErr(e instanceof ApiError && e.offline ? t("noNet") : t("err"));
    } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.sheetWrap}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t("close")} />
        <View style={s.sheet}>
          <View style={s.row}>
            <Text style={[s.big, { flex: 1 }, dirStyle]}>{t("myDetails")}</Text>
            <Pressable onPress={onClose} style={s.round} accessibilityRole="button" accessibilityLabel={t("close")}><Icon name="x" size={20} color={C.text} /></Pressable>
          </View>
          <Text style={[s.small, dirStyle]}>{t("myDetailsHelp")}</Text>
          <Text style={[s.label, dirStyle]}>{t("yourName")}</Text>
          <TextInput value={name} onChangeText={setName} style={[s.input, dirStyle]} maxLength={60} autoComplete="name" />
          <Text style={[s.label, dirStyle]}>{t("yourPhone")}</Text>
          <TextInput value={phone} onChangeText={v => setPhone(v.replace(/[^0-9+ ]/g, ""))} style={s.input} keyboardType="phone-pad" maxLength={20} autoComplete="tel" />
          {err ? <Text style={[s.errT, dirStyle]}>{err}</Text> : null}
          <Btn big title={t("save")} busy={busy} onPress={save} style={{ marginTop: 16 }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function IconLine({ icon, children, style, color }: { icon: IconName; children: React.ReactNode; style?: any; color?: string }) {
  const { dirStyle } = useT();
  const C = useC();
  const s = useStyles(makeStyles);
  return (
    <View style={[s.row, { marginTop: 8 }]}>
      <View style={{ marginRight: 10 }}><Icon name={icon} size={20} color={color ?? C.muted} /></View>
      <Text style={[style, { marginTop: 0, flexShrink: 1 }, dirStyle]}>{children}</Text>
    </View>
  );
}

function Stat({ k, v, warn }: { k: string; v: React.ReactNode; warn?: boolean }) {
  const C = useC();
  const s = useStyles(makeStyles);
  return (
    <View style={s.stat}>
      {typeof v === "string" ? <Text style={[s.statV, warn && { color: C.warn }]}>{v}</Text> : <View style={{ height: 32, justifyContent: "center" }}>{v}</View>}
      <Text style={s.statK}>{k}</Text>
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.card },
  logo: { width: 34, height: 34, borderRadius: 8, marginRight: 10 },
  brand: { flex: 1, fontSize: 18, fontWeight: "600", color: C.ink, letterSpacing: -0.3 },
  round: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center", marginLeft: 8, backgroundColor: C.card },
  langBtn: { flexDirection: "row", alignItems: "center", height: 48, paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  langT: { fontSize: 16, fontWeight: "600", color: C.text, marginLeft: 6 },
  scroll: { padding: 16, paddingBottom: 40 },
  // Always a dark slate card with light text: slate-900 on light, a raised slate-800 on dark.
  tripCard: { backgroundColor: C.isDark ? "#1e293b" : C.ink, borderColor: C.isDark ? "#334155" : C.ink, padding: 18 },
  tripK: { color: "#94a3b8", fontSize: 13, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8 },
  tripName: { color: "#fff", fontSize: 24, fontWeight: "700", marginTop: 4, letterSpacing: -0.4 },
  route: { color: "#e2e8f0", fontSize: 19, fontWeight: "600" },
  tripSub: { color: "#cbd5e1", fontSize: 16 },
  row: { flexDirection: "row", alignItems: "center" },
  rowCard: { flexDirection: "row", alignItems: "center" },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginRight: 14 },
  big: { fontSize: 21, fontWeight: "700", color: C.ink, flexShrink: 1, letterSpacing: -0.3 },
  sep: { height: 1, backgroundColor: C.line2, marginTop: 14, marginBottom: 4 },
  line: { fontSize: 17, color: C.text, marginTop: 6 },
  b: { fontWeight: "700", color: C.ink },
  warnBox: { flexDirection: "row", alignItems: "flex-start", backgroundColor: C.warnBg, borderWidth: 1, borderColor: C.warnLine, borderRadius: R, padding: 12, marginTop: 12 },
  warn: { flex: 1, color: C.isDark ? C.warn : "#78350f", fontSize: 16, fontWeight: "600", marginLeft: 10, lineHeight: 22 },
  tip: { fontSize: 17, color: C.text, lineHeight: 26, marginTop: 12 },
  section: { fontSize: 19, fontWeight: "700", color: C.ink, letterSpacing: -0.3 },
  count: { fontSize: 15, fontWeight: "600", color: C.muted, backgroundColor: C.line2, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2, overflow: "hidden" },
  devName: { fontSize: 20, fontWeight: "700", color: C.ink, letterSpacing: -0.3 },
  small: { fontSize: 15, color: C.muted, marginTop: 4 },
  ble: { marginTop: 10, padding: 14, borderRadius: R, backgroundColor: C.infoBg, borderWidth: 1, borderColor: C.infoLine },
  bleH: { fontSize: 17, fontWeight: "600", color: C.ink, marginLeft: 8, flexShrink: 1 },
  stats: { flexDirection: "row", marginVertical: 12 },
  stat: { flex: 1, alignItems: "center" },
  statV: { fontSize: 24, fontWeight: "700", color: C.ink, height: 32 },
  statK: { fontSize: 13, color: C.muted, textAlign: "center", marginTop: 2 },
  banner: { backgroundColor: C.berry, borderRadius: R, padding: 14, marginBottom: 12 },
  bannerH: { flex: 1, color: "#fff", fontSize: 17, fontWeight: "700", marginLeft: 10 },
  bannerT: { color: "#ffe4e6", fontSize: 16, marginTop: 6, lineHeight: 22 },
  msgCard: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderRadius: R, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: C.line },
  unread: { minWidth: 28, height: 28, borderRadius: 14, backgroundColor: C.berry, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, marginRight: 8 },
  unreadT: { color: "#fff", fontSize: 15, fontWeight: "700" },
  hint: { flexDirection: "row", alignItems: "flex-start", backgroundColor: C.infoBg, borderWidth: 1, borderColor: C.infoLine, borderRadius: R, padding: 12, marginBottom: 12 },
  hintT: { flex: 1, color: C.info, fontSize: 15, marginHorizontal: 10, lineHeight: 21 },
  sheetWrap: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 20, paddingBottom: 34, borderTopWidth: 1, borderColor: C.line },
  label: { fontSize: 16, fontWeight: "600", color: C.text, marginTop: 14, marginBottom: 8 },
  input: { fontSize: 19, color: C.ink, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, borderRadius: RB, paddingHorizontal: 16, paddingVertical: 14, minHeight: 54 },
  errT: { color: C.bad, fontSize: 15, fontWeight: "600", marginTop: 12 }
});
