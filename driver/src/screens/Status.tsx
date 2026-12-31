/* The only main screen: trip, route recording, hotspot reminder, berries, Bluetooth. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Palette, R, hhmm, toMs, useC, useStyles } from "../theme";
import { LANGS, useT } from "../i18n";
import { Btn, Card, Dot, Icon, IconName, Pill } from "../ui";
import { ApiError, Dev, TripResp, bleHeartbeat, cachedTrip, fetchTrip, isTripOver, leave, uploadRows } from "../api";
import { SEND_EVERY_MS, flush, gpsStatus, startTracking, stopTracking, tripEndedInBackground } from "../gps";
import { Berry, BerryInfo, BleError, Found, advName, scan } from "../ble";

const TRIP_REFRESH_MS = 60_000;
const HEARTBEAT_MS = 60_000;
const UPLOAD_CHUNK = 2000;
const KEEP_AWAKE_KEY = "btd.keepAwake";

type Gps = Awaited<ReturnType<typeof gpsStatus>>;

export default function Status({ onEnded, onHelp }: { onEnded: (why: "done" | "left") => void; onHelp: () => void }) {
  const { t, lang, setLang } = useT();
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

  const load = useCallback(async () => {
    try {
      const j = await fetchTrip();
      setData(j); setOffline(false); setFetchedAt(Date.now());
      if (j.server_time) setSkew(Date.now() - toMs(j.server_time)!);
      if (j.trip.status === "done" || j.trip.end) finish("done");
    } catch (e) {
      if (isTripOver(e)) finish("done");
      else if (e instanceof ApiError && e.offline) setOffline(true);
    }
  }, [finish]);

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
      setBMsg(e instanceof BleError ? (e.code === "off" ? t("btOff") : e.code === "perm" ? t("btPerm") : e.code === "none" ? t("noBerryFound") : e.message) : e?.message || t("err"));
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
      setBMsg(e instanceof ApiError && e.offline ? t("sendFailNet") : e?.message || t("err"));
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

  const cycleLang = () => { const i = LANGS.findIndex(l => l.id === lang); setLang(LANGS[(i + 1) % LANGS.length].id); };

  const ago = (ms: number | null) => {
    if (!ms) return t("offline");
    const m = Math.round((Date.now() - skew - ms) / 60000);
    return m <= 0 ? t("justNow") : `${m} ${t("ago")}`;
  };

  const trip = data?.trip;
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
        <View style={s.row}><Icon name="bluetooth" size={20} color={C.info} /><Text style={s.bleH} numberOfLines={1}>{t("connected")} · {bName}</Text></View>
        <View style={s.stats}>
          <Stat k={t("battery")} v={bInfo.bat != null ? `${bInfo.bat}%` : "—"} />
          <Stat k={t("unsent")} v={String(unsent)} warn={unsent > 0} />
          <Stat k={t("link")} v={bInfo.link === "ok" ? <Icon name="check-circle" size={26} color={C.ok} /> : bInfo.link === "lost" ? <Icon name="wifi-off" size={26} color={C.lost} /> : "—"} />
        </View>
        {unsent > 0 && lost ? (
          <Btn big kind="primary" icon="upload" busy={sending !== null} title={sending !== null ? `${t("sending")} ${sending}` : t("sendNow")} onPress={sendNow} />
        ) : unsent > 0 ? <Text style={s.small}>{t("willSendItself")}</Text> : null}
        <Btn kind="ghost" title={t("disconnect")} onPress={disconnect} disabled={sending !== null} />
      </View>
    );
  };

  return (
    <SafeAreaView style={s.wrap} edges={["top", "left", "right"]}>
      <View style={s.head}>
        <Image source={require("../../assets/icon.png")} style={s.logo} />
        <Text style={s.brand} numberOfLines={1}>{t("appName")}</Text>
        <Pressable onPress={cycleLang} style={s.langBtn} accessibilityRole="button" accessibilityLabel="Language">
          <Icon name="globe" size={20} color={C.text} /><Text style={s.langT}>{lang.toUpperCase()}</Text>
        </Pressable>
        <Pressable onPress={onHelp} style={s.round} accessibilityRole="button" accessibilityLabel={t("help")}><Icon name="help" size={22} color={C.text} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.berry]} tintColor={C.berry} progressBackgroundColor={C.card} />}>
        {/* trip */}
        <Card style={s.tripCard}>
          <Text style={s.tripK}>{t("trip")}</Text>
          <Text style={s.tripName}>{trip?.name || "—"}</Text>
          {(trip?.from || trip?.to) ? (
            <View style={[s.row, { marginTop: 8, flexWrap: "wrap" }]}>
              <Text style={s.route}>{trip?.from || "?"}</Text>
              <View style={{ marginHorizontal: 8 }}><Icon name="arrow-right" size={20} color="#94a3b8" /></View>
              <Text style={s.route}>{trip?.to || "?"}</Text>
            </View>) : null}
          {trip?.vehicle ? <IconLine icon="truck" color="#94a3b8" style={s.tripSub}>{trip.vehicle}</IconLine> : null}
          <IconLine icon={offline ? "wifi-off" : "refresh"} color={offline ? "#fca5a5" : "#94a3b8"} style={[s.tripSub, offline && { color: "#fca5a5" }]}>
            {offline ? t("noNet") : `${t("updated")} ${hhmm(fetchedAt)} · ${t("refresh")}`}
          </IconLine>
        </Card>

        {/* route recording */}
        <Card style={gpsOk ? undefined : { backgroundColor: C.badBg, borderColor: C.badLine }}>
          <View style={s.row}>
            <View style={[s.badge, { backgroundColor: gpsOk ? C.okBg : C.card }]}><Icon name="map-pin" size={24} color={gpsOk ? C.ok : C.bad} /></View>
            <Text style={[s.big, { flex: 1 }]}>{gpsOk ? t("recording") : t("gpsOff")}</Text>
            <Dot color={gpsOk ? C.ok : C.bad} />
          </View>
          <View style={s.sep} />
          <IconLine icon="clock" style={s.line}>{t("lastFix")}: <Text style={s.b}>{hhmm(gps?.lastFix)}</Text></IconLine>
          <IconLine icon="upload" style={s.line}>{t("waiting")}: <Text style={s.b}>{gps?.waiting ?? 0} {t("points")}</Text></IconLine>
          {gps && !gps.background ? (<>
            <View style={s.warnBox}><Icon name="alert-triangle" size={20} color={C.warn} /><Text style={s.warn}>{t("bgWarn")}</Text></View>
            <Btn kind="ghost" icon="settings" title={t("openSettings")} onPress={() => Linking.openSettings()} />
          </>) : null}
          {!gps?.on ? <Btn icon="map-pin" title={t("gpsFix")} onPress={() => startTracking().then(r => { if (r === "denied") Linking.openSettings(); loadGps(); }).catch(() => Linking.openSettings())} /> : null}
        </Card>

        {/* hotspot */}
        <Card>
          <View style={s.row}>
            <View style={[s.badge, { backgroundColor: C.warnBg }]}><Icon name="wifi" size={24} color={C.warn} /></View>
            <Text style={[s.big, { flex: 1 }]}>{t("hotspot")}</Text>
          </View>
          <Text style={s.tip}>{t("hotspotTip")}</Text>
        </Card>

        {/* berries */}
        <View style={[s.row, { marginTop: 10, marginBottom: 10 }]}>
          <Text style={[s.section, { flex: 1 }]}>{t("berries")}</Text>
          {devices.length ? <Text style={s.count}>{devices.length}</Text> : null}
        </View>
        {!devices.length ? <Card><Text style={s.line}>{t("noBerries")}</Text></Card> : null}
        {devices.map(d => {
          const lastSeen = toMs(d.last_seen);
          const lost = d.link === "lost";
          return (
            <Card key={d.id} style={lost ? { borderColor: C.lostLine, borderLeftWidth: 4, borderLeftColor: C.lost } : undefined}>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.devName}>{d.label || d.name}</Text>
                  {d.label && d.name ? <Text style={s.small}>{d.name}</Text> : null}
                </View>
                <IconLine icon="battery" style={[s.line, { marginTop: 0 }]}><Text style={s.b}>{d.battery != null ? `${d.battery}%` : "—"}</Text></IconLine>
              </View>
              <View style={[s.row, { marginTop: 8 }]}><Dot color={d.online ? C.ok : C.faint} />
                <Text style={[s.line, { marginTop: 0 }]}>{d.online ? t("online") : t("seen")} · {ago(lastSeen)}</Text></View>
              <Pill style={{ marginTop: 10, marginBottom: 6 }} tone={lost ? "lost" : d.link === "ok" ? "ok" : "neutral"}
                label={lost ? `${t("linkLost")}${d.lost_since ? ` · ${t("lostSince")} ${hhmm(toMs(d.lost_since)! + skew)}` : ""}` : d.link === "ok" ? t("linkOk") : t("linkUnknown")} />
              {connectedDevId === d.id ? blePanel(d) : (
                <Btn kind={lost ? "primary" : "ghost"} icon="bluetooth" title={bBusy === d.id ? t("connecting") : t("connectBle")} busy={bBusy === d.id}
                  disabled={!!bBusy || sending !== null} onPress={() => connect(d)} />
              )}
              {bBusy === d.id && bMsg ? <Text style={s.small}>{bMsg}</Text> : null}
            </Card>
          );
        })}
        {unknownConnected ? <Card>{blePanel()}</Card> : null}
        {!devices.length && !bInfo ? <Btn kind="ghost" icon="bluetooth" title={t("connectBle")} busy={bBusy === "*"} onPress={() => connect()} /> : null}
        {bMsg && !bBusy ? <Text style={[s.small, { textAlign: "center", marginBottom: 10 }]}>{bMsg}</Text> : null}

        {/* keep awake + end */}
        <Card style={s.rowCard}>
          <Icon name="sun" size={22} color={C.muted} />
          <Text style={[s.line, { flex: 1, marginTop: 0, marginLeft: 12 }]}>{t("keepAwake")}</Text>
          <Switch value={awake} onValueChange={setAwake} trackColor={{ true: C.ok, false: C.isDark ? "#334155" : C.line }} thumbColor="#fff" />
        </Card>
        <Btn kind="danger" icon="log-out" title={t("endTrip")} onPress={endTrip} style={{ marginTop: 6, marginBottom: 30 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function IconLine({ icon, children, style, color }: { icon: IconName; children: React.ReactNode; style?: any; color?: string }) {
  const C = useC();
  const s = useStyles(makeStyles);
  return (
    <View style={[s.row, { marginTop: 8 }]}>
      <View style={{ marginRight: 10 }}><Icon name={icon} size={20} color={color ?? C.muted} /></View>
      <Text style={[style, { marginTop: 0, flexShrink: 1 }]}>{children}</Text>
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
  statK: { fontSize: 13, color: C.muted, textAlign: "center", marginTop: 2 }
});
