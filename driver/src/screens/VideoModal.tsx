/* The berry setup video (CONTRACT.md → Media). Plays in-app with expo-av; if that fails
   (codec, no internet, old phone) it offers the browser. */
import React, { useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Modal, StyleSheet, Text, View } from "react-native";
import { ResizeMode, Video } from "expo-av";
import { SafeAreaView } from "react-native-safe-area-context";
import { POSTER_URL, VIDEO_URL, useC } from "../theme";
import { useT } from "../i18n";
import { Btn } from "../ui";

export default function VideoModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t, dirText } = useT();
  const C = useC();
  const [loading, setLoading] = useState(true);
  const asked = useRef(false);
  const fail = () => {
    if (asked.current) return; asked.current = true;
    Alert.alert(t("videoTitle"), t("videoFail"), [
      { text: t("close"), style: "cancel" },
      { text: t("openBrowser"), onPress: () => Linking.openURL(VIDEO_URL) }
    ]);
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} onShow={() => { asked.current = false; setLoading(true); }}>
      <SafeAreaView style={s.wrap}>
        <Text style={[s.h, dirText]}>{t("videoTitle")}</Text>
        <View style={s.player}>
          {visible && (
            <Video source={{ uri: VIDEO_URL }} posterSource={{ uri: POSTER_URL }} usePoster
              style={StyleSheet.absoluteFill} resizeMode={ResizeMode.CONTAIN} useNativeControls shouldPlay
              onLoad={() => setLoading(false)} onError={() => { setLoading(false); fail(); }} />
          )}
          {loading && <ActivityIndicator size="large" color="#fff" />}
        </View>
        <View style={{ padding: 16, backgroundColor: C.bg }}>
          <Btn kind="ghost" icon="globe" title={t("openBrowser")} onPress={() => Linking.openURL(VIDEO_URL)} />
          <Btn title={t("close")} onPress={onClose} big />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0b1220" },
  h: { color: "#f8fafc", fontSize: 20, fontWeight: "600", textAlign: "center", padding: 16, letterSpacing: -0.3 },
  player: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }
});
