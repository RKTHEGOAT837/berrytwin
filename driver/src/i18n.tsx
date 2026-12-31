/* Three languages, very simple words. Add a key in all three tables. */
import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Lang = "en" | "hi" | "gu";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" }, { id: "hi", label: "हिंदी" }, { id: "gu", label: "ગુજરાતી" }
];

const en = {
  appName: "BerryTwin Driver",
  chooseLang: "Choose language",
  next: "Next", back: "Back", skip: "Skip", start: "Start",
  watchVideo: "Watch setup video",
  videoTitle: "How to set up the berry",
  videoFail: "The video could not play here. Open it in the browser?",
  openBrowser: "Open in browser", close: "Close",
  w1t: "Turn ON your hotspot", w1b: "Keep the phone hotspot ON for the whole trip. Use 2.4 GHz (iPhone: \"Maximise Compatibility\"). Use the name and password the owner gave you.",
  w2t: "Type the trip code", w2b: "The owner sends you a 6-letter code on WhatsApp or SMS. Type it in this app.",
  w3t: "Allow location", w3b: "Choose \"Allow all the time\". The app saves the route, even with the screen off.",
  w4t: "Watch the berries", w4b: "Green = all good. Red = the berry lost the hotspot. Stand near it and tap \"Connect by Bluetooth\".",
  joinTitle: "Join the trip",
  joinHelp: "Type the 6-letter code the owner sent you.",
  code: "Trip code", yourName: "Your name", yourPhone: "Phone number (optional)",
  join: "Join trip", joining: "Joining…",
  badCode: "The code must have 6 letters or numbers.",
  noNet: "No internet. Check the signal and try again.",
  trip: "Trip", vehicle: "Vehicle",
  recording: "Recording route", gpsOff: "Route NOT recording", gpsFix: "Turn on location",
  lastFix: "Last location", waiting: "Waiting to send", points: "points",
  bgWarn: "Location is only allowed while the app is open. Set it to \"Allow all the time\".",
  openSettings: "Open settings",
  hotspot: "Hotspot", hotspotTip: "Keep hotspot ON · 2.4 GHz · iPhone: \"Maximise Compatibility\" ON · same name & password as the owner set.",
  berries: "Berries in the truck", noBerries: "No berries on this trip yet.",
  online: "Online", offline: "Not seen", seen: "Seen", ago: "min ago", justNow: "just now",
  battery: "Battery", linkOk: "Hotspot OK", linkLost: "Hotspot LOST", linkUnknown: "Hotspot —",
  lostSince: "lost since",
  connectBle: "Connect by Bluetooth", connecting: "Connecting…", disconnect: "Disconnect",
  searching: "Looking for berries… keep the phone close.",
  pickBerry: "Which berry?", pickHelp: "Pick the berry next to you.", cancel: "Cancel",
  noBerryFound: "No berry found. Switch it on and stand close to it.",
  btOff: "Turn Bluetooth on and try again.", btPerm: "Bluetooth permission is needed.",
  connected: "Connected", unsent: "Readings not sent", link: "Hotspot",
  sendNow: "Send readings now", sending: "Sending…", sent: "Sent {n} readings. Thank you!",
  sendFailNet: "No internet now. The readings stay safe on the berry. Try again later.",
  willSendItself: "The berry sends by hotspot itself.",
  updated: "Updated", refresh: "Pull down to refresh",
  keepAwake: "Keep screen on",
  endTrip: "End my trip", endQ: "End the trip on this phone?", endMsg: "The route stops recording. Do this only when you have delivered the load.", yes: "Yes, end", no: "No",
  ended: "This trip has ended. Thank you!", newTrip: "Join another trip",
  help: "Help", err: "Something went wrong"
};
type Dict = typeof en;

const hi: Dict = {
  appName: "BerryTwin ड्राइवर",
  chooseLang: "भाषा चुनें",
  next: "आगे", back: "पीछे", skip: "छोड़ें", start: "शुरू करें",
  watchVideo: "सेटअप वीडियो देखें",
  videoTitle: "बेरी कैसे लगाएं",
  videoFail: "वीडियो यहाँ नहीं चला। ब्राउज़र में खोलें?",
  openBrowser: "ब्राउज़र में खोलें", close: "बंद करें",
  w1t: "हॉटस्पॉट चालू करें", w1b: "पूरी यात्रा में फोन का हॉटस्पॉट चालू रखें। 2.4 GHz रखें (iPhone: \"Maximise Compatibility\")। मालिक ने जो नाम और पासवर्ड दिया वही रखें।",
  w2t: "ट्रिप कोड डालें", w2b: "मालिक WhatsApp या SMS पर 6 अक्षर का कोड भेजेगा। वह कोड इस ऐप में डालें।",
  w3t: "लोकेशन की अनुमति दें", w3b: "\"हमेशा अनुमति दें\" चुनें। स्क्रीन बंद होने पर भी ऐप रास्ता सेव करता है।",
  w4t: "बेरी पर नज़र रखें", w4b: "हरा = सब ठीक। लाल = बेरी का हॉटस्पॉट छूट गया। उसके पास जाकर \"ब्लूटूथ से जोड़ें\" दबाएं।",
  joinTitle: "ट्रिप से जुड़ें",
  joinHelp: "मालिक का भेजा 6 अक्षर का कोड डालें।",
  code: "ट्रिप कोड", yourName: "आपका नाम", yourPhone: "फ़ोन नंबर (ज़रूरी नहीं)",
  join: "ट्रिप से जुड़ें", joining: "जुड़ रहे हैं…",
  badCode: "कोड में 6 अक्षर या अंक होने चाहिए।",
  noNet: "इंटरनेट नहीं है। सिग्नल देखें और फिर कोशिश करें।",
  trip: "ट्रिप", vehicle: "गाड़ी",
  recording: "रास्ता रिकॉर्ड हो रहा है", gpsOff: "रास्ता रिकॉर्ड नहीं हो रहा", gpsFix: "लोकेशन चालू करें",
  lastFix: "आखिरी लोकेशन", waiting: "भेजना बाकी", points: "पॉइंट",
  bgWarn: "लोकेशन सिर्फ ऐप खुला होने पर चालू है। \"हमेशा अनुमति दें\" चुनें।",
  openSettings: "सेटिंग खोलें",
  hotspot: "हॉटस्पॉट", hotspotTip: "हॉटस्पॉट चालू रखें · 2.4 GHz · iPhone: \"Maximise Compatibility\" चालू · मालिक वाला नाम और पासवर्ड।",
  berries: "गाड़ी में बेरी", noBerries: "इस ट्रिप में अभी कोई बेरी नहीं।",
  online: "ऑनलाइन", offline: "नहीं दिखी", seen: "दिखी", ago: "मिनट पहले", justNow: "अभी",
  battery: "बैटरी", linkOk: "हॉटस्पॉट ठीक", linkLost: "हॉटस्पॉट छूटा", linkUnknown: "हॉटस्पॉट —",
  lostSince: "कब से",
  connectBle: "ब्लूटूथ से जोड़ें", connecting: "जोड़ रहे हैं…", disconnect: "अलग करें",
  searching: "बेरी ढूंढ रहे हैं… फ़ोन पास रखें।",
  pickBerry: "कौन सी बेरी?", pickHelp: "अपने पास वाली बेरी चुनें।", cancel: "रद्द करें",
  noBerryFound: "कोई बेरी नहीं मिली। उसे चालू करें और पास खड़े रहें।",
  btOff: "ब्लूटूथ चालू करें और फिर कोशिश करें।", btPerm: "ब्लूटूथ की अनुमति चाहिए।",
  connected: "जुड़ गया", unsent: "न भेजी रीडिंग", link: "हॉटस्पॉट",
  sendNow: "अभी रीडिंग भेजें", sending: "भेज रहे हैं…", sent: "{n} रीडिंग भेज दी। धन्यवाद!",
  sendFailNet: "अभी इंटरनेट नहीं है। रीडिंग बेरी में सुरक्षित है। बाद में फिर कोशिश करें।",
  willSendItself: "बेरी खुद हॉटस्पॉट से भेज देगी।",
  updated: "अपडेट", refresh: "रिफ्रेश के लिए नीचे खींचें",
  keepAwake: "स्क्रीन चालू रखें",
  endTrip: "मेरी ट्रिप खत्म करें", endQ: "इस फ़ोन पर ट्रिप खत्म करें?", endMsg: "रास्ता रिकॉर्ड होना बंद हो जाएगा। माल पहुंचाने के बाद ही करें।", yes: "हाँ, खत्म करें", no: "नहीं",
  ended: "यह ट्रिप खत्म हो गई। धन्यवाद!", newTrip: "दूसरी ट्रिप से जुड़ें",
  help: "मदद", err: "कुछ गड़बड़ हुई"
};

const gu: Dict = {
  appName: "BerryTwin ડ્રાઇવર",
  chooseLang: "ભાષા પસંદ કરો",
  next: "આગળ", back: "પાછળ", skip: "છોડો", start: "શરૂ કરો",
  watchVideo: "સેટઅપ વિડિયો જુઓ",
  videoTitle: "બેરી કેવી રીતે લગાવવી",
  videoFail: "વિડિયો અહીં ચાલ્યો નહીં. બ્રાઉઝરમાં ખોલવો છે?",
  openBrowser: "બ્રાઉઝરમાં ખોલો", close: "બંધ કરો",
  w1t: "હોટસ્પોટ ચાલુ કરો", w1b: "આખી મુસાફરી દરમિયાન ફોનનું હોટસ્પોટ ચાલુ રાખો. 2.4 GHz રાખો (iPhone: \"Maximise Compatibility\"). માલિકે આપેલું નામ અને પાસવર્ડ જ રાખો.",
  w2t: "ટ્રિપ કોડ લખો", w2b: "માલિક WhatsApp અથવા SMS પર 6 અક્ષરનો કોડ મોકલશે. તે કોડ આ એપમાં લખો.",
  w3t: "લોકેશનની પરવાનગી આપો", w3b: "\"હંમેશા પરવાનગી આપો\" પસંદ કરો. સ્ક્રીન બંધ હોય તો પણ એપ રસ્તો સાચવે છે.",
  w4t: "બેરી પર નજર રાખો", w4b: "લીલું = બધું બરાબર. લાલ = બેરીનું હોટસ્પોટ છૂટી ગયું. તેની પાસે જઈને \"બ્લૂટૂથથી જોડો\" દબાવો.",
  joinTitle: "ટ્રિપમાં જોડાઓ",
  joinHelp: "માલિકે મોકલેલો 6 અક્ષરનો કોડ લખો.",
  code: "ટ્રિપ કોડ", yourName: "તમારું નામ", yourPhone: "ફોન નંબર (જરૂરી નથી)",
  join: "ટ્રિપમાં જોડાઓ", joining: "જોડાઈ રહ્યા છીએ…",
  badCode: "કોડમાં 6 અક્ષર અથવા અંક હોવા જોઈએ.",
  noNet: "ઇન્ટરનેટ નથી. સિગ્નલ તપાસો અને ફરી પ્રયાસ કરો.",
  trip: "ટ્રિપ", vehicle: "વાહન",
  recording: "રસ્તો રેકોર્ડ થાય છે", gpsOff: "રસ્તો રેકોર્ડ થતો નથી", gpsFix: "લોકેશન ચાલુ કરો",
  lastFix: "છેલ્લું લોકેશન", waiting: "મોકલવાના બાકી", points: "પોઇન્ટ",
  bgWarn: "લોકેશન ફક્ત એપ ખુલ્લી હોય ત્યારે જ ચાલુ છે. \"હંમેશા પરવાનગી આપો\" પસંદ કરો.",
  openSettings: "સેટિંગ ખોલો",
  hotspot: "હોટસ્પોટ", hotspotTip: "હોટસ્પોટ ચાલુ રાખો · 2.4 GHz · iPhone: \"Maximise Compatibility\" ચાલુ · માલિકવાળું નામ અને પાસવર્ડ.",
  berries: "વાહનમાં બેરી", noBerries: "આ ટ્રિપમાં હજી કોઈ બેરી નથી.",
  online: "ઓનલાઇન", offline: "દેખાઈ નથી", seen: "દેખાઈ", ago: "મિનિટ પહેલાં", justNow: "હમણાં",
  battery: "બેટરી", linkOk: "હોટસ્પોટ બરાબર", linkLost: "હોટસ્પોટ છૂટ્યું", linkUnknown: "હોટસ્પોટ —",
  lostSince: "ક્યારથી",
  connectBle: "બ્લૂટૂથથી જોડો", connecting: "જોડાઈ રહ્યું છે…", disconnect: "અલગ કરો",
  searching: "બેરી શોધી રહ્યા છીએ… ફોન પાસે રાખો.",
  pickBerry: "કઈ બેરી?", pickHelp: "તમારી પાસેની બેરી પસંદ કરો.", cancel: "રદ કરો",
  noBerryFound: "કોઈ બેરી મળી નહીં. તેને ચાલુ કરો અને પાસે ઊભા રહો.",
  btOff: "બ્લૂટૂથ ચાલુ કરો અને ફરી પ્રયાસ કરો.", btPerm: "બ્લૂટૂથની પરવાનગી જોઈએ.",
  connected: "જોડાઈ ગયું", unsent: "ન મોકલેલા રીડિંગ", link: "હોટસ્પોટ",
  sendNow: "હમણાં રીડિંગ મોકલો", sending: "મોકલી રહ્યા છીએ…", sent: "{n} રીડિંગ મોકલ્યા. આભાર!",
  sendFailNet: "હમણાં ઇન્ટરનેટ નથી. રીડિંગ બેરીમાં સુરક્ષિત છે. પછી ફરી પ્રયાસ કરો.",
  willSendItself: "બેરી જાતે હોટસ્પોટથી મોકલી દેશે.",
  updated: "અપડેટ", refresh: "રિફ્રેશ કરવા નીચે ખેંચો",
  keepAwake: "સ્ક્રીન ચાલુ રાખો",
  endTrip: "મારી ટ્રિપ પૂરી કરો", endQ: "આ ફોન પર ટ્રિપ પૂરી કરવી છે?", endMsg: "રસ્તાનું રેકોર્ડિંગ બંધ થઈ જશે. માલ પહોંચાડ્યા પછી જ કરો.", yes: "હા, પૂરી કરો", no: "ના",
  ended: "આ ટ્રિપ પૂરી થઈ. આભાર!", newTrip: "બીજી ટ્રિપમાં જોડાઓ",
  help: "મદદ", err: "કંઈક ખોટું થયું"
};

const TABLES: Record<Lang, Dict> = { en, hi, gu };
export type Key = keyof Dict;
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: Key, v?: Record<string, string | number>) => string };
const I18n = createContext<Ctx>({ lang: "en", setLang: () => {}, t: k => en[k] });
const LANG_KEY = "btd.lang";

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setL] = useState<Lang>("en");
  useEffect(() => { AsyncStorage.getItem(LANG_KEY).then(v => { if (v === "en" || v === "hi" || v === "gu") setL(v); }); }, []);
  const setLang = (l: Lang) => { setL(l); AsyncStorage.setItem(LANG_KEY, l); };
  const t = (k: Key, v?: Record<string, string | number>) => {
    let s = TABLES[lang][k] || en[k];
    if (v) for (const [a, b] of Object.entries(v)) s = s.replace(`{${a}}`, String(b));
    return s;
  };
  return <I18n.Provider value={{ lang, setLang, t }}>{children}</I18n.Provider>;
}
export const useT = () => useContext(I18n);
