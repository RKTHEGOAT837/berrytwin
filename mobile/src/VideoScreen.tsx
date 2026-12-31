/* Native setup-video screen: how to set up an already assembled berry and connect it.
   Streams the video from the website so it can be replaced without an app update. */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { Palette, useC, useStyles } from "./theme";
import { Icon } from "./Icon";

export default function VideoScreen({ base, onClose }: { base: string; onClose: () => void }) {
  const url = base + "/media/berry-setup.mp4";
  const C = useC();
  const s = useStyles(makeStyles);
  const player = useVideoPlayer(url, p => { p.loop = false; p.play(); });
  const [status, setStatus] = useState<string>("loading");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const sub = player.addListener("statusChange", ({ status, error }) => { setStatus(status); if (error) setErr(error.message); });
    return () => sub.remove();
  }, [player]);
  return (
    <SafeAreaView style={s.wrap}>
      <View style={s.top}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close video"><View style={s.closeRow}><Icon name="x" size={20} color="#e2e8f0" /><Text style={s.close}>Close</Text></View></Pressable>
        <Text style={s.title}>Set up your berry</Text><View style={{ width: 80 }} />
      </View>
      <View style={s.stage}>
        <VideoView player={player} style={s.video} nativeControls allowsFullscreen contentFit="contain" />
        {status === "loading" && <ActivityIndicator style={StyleSheet.absoluteFill} color={C.berry} size="large" />}
      </View>
      {err ? (<View style={s.box}><View style={s.row}><Icon name="alert-triangle" size={20} color={C.warn} /><Text style={[s.h, { marginLeft: 8 }]}>The video could not play</Text></View><Text style={s.p}>{err}</Text>
        <Pressable style={s.btn} onPress={() => Linking.openURL(url)}><View style={s.row}><Icon name="globe" size={18} color="#fff" /><Text style={[s.btnT, { marginLeft: 8 }]}>Open in browser</Text></View></Pressable></View>)
        : (<View style={s.box}><Text style={s.h}>In this video</Text>
          <Text style={s.p}>1. Charge the berry and switch it on.{"\n"}2. Hold BOOT for 2 seconds to enter pair mode.{"\n"}3. Pair it from Devices → “Pair berry”, phone close by.{"\n"}4. Add the driver's hotspot name and password.{"\n"}5. Put the berry in a crate and start the trip.</Text></View>)}
    </SafeAreaView>
  );
}
const makeStyles = (C: Palette) => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0b1220" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, height: 52 },
  closeRow: { flexDirection: "row", alignItems: "center", width: 80 },
  close: { color: "#e2e8f0", fontSize: 15, fontWeight: "500", marginLeft: 6 }, title: { color: "#f8fafc", fontSize: 16, fontWeight: "600" },
  stage: { width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000", justifyContent: "center" }, video: { width: "100%", height: "100%" },
  box: { flex: 1, backgroundColor: C.bg, padding: 20 },
  row: { flexDirection: "row", alignItems: "center" },
  h: { fontSize: 17, fontWeight: "600", color: C.ink, letterSpacing: -0.2 }, p: { fontSize: 15, lineHeight: 26, color: C.text, marginTop: 10 },
  btn: { backgroundColor: C.berry, minHeight: 48, borderRadius: 6, alignItems: "center", justifyContent: "center", marginTop: 16 }, btnT: { color: "#fff", fontWeight: "600", fontSize: 15 }
});
