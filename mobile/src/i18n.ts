/* Languages for the owner app's native screens (walkthrough, setup video, offline screen).
   The 13 languages of docs/CONTRACT.md "Languages (v2.3)". The chosen language is kept in
   AsyncStorage "bt-lang" and handed to the website in the WebView (localStorage "bt-lang"),
   so the web screens follow the same language. Default: the phone's language, else English. */
import React, { createContext, useContext } from "react";
import { NativeModules, Platform, TextStyle } from "react-native";

export const LANGS = [
  { code: "en", name: "English" }, { code: "hi", name: "हिन्दी" }, { code: "bn", name: "বাংলা" },
  { code: "mr", name: "मराठी" }, { code: "te", name: "తెలుగు" }, { code: "ta", name: "தமிழ்" },
  { code: "gu", name: "ગુજરાતી" }, { code: "ur", name: "اردو" }, { code: "kn", name: "ಕನ್ನಡ" },
  { code: "or", name: "ଓଡ଼ିଆ" }, { code: "ml", name: "മലയാളം" }, { code: "pa", name: "ਪੰਜਾਬੀ" },
  { code: "as", name: "অসমীয়া" }
] as const;
export type Lang = typeof LANGS[number]["code"];
export const LANG_KEY = "bt-lang";
export const isLang = (x: unknown): x is Lang => typeof x === "string" && LANGS.some(l => l.code === x);
export const langName = (l: Lang) => LANGS.find(x => x.code === l)?.name || "English";

/** The phone's language if it is one of ours, else English. */
export function phoneLang(): Lang {
  const tags: string[] = [];
  try {
    if (Platform.OS === "ios") {
      const st = NativeModules.SettingsManager?.settings;
      if (st?.AppleLanguages?.length) tags.push(...st.AppleLanguages);
      if (st?.AppleLocale) tags.push(st.AppleLocale);
    } else if (NativeModules.I18nManager?.localeIdentifier) tags.push(NativeModules.I18nManager.localeIdentifier);
  } catch {}
  try { tags.push(Intl.DateTimeFormat().resolvedOptions().locale); } catch {}
  for (const t of tags) { const c = String(t || "").toLowerCase().split(/[-_]/)[0]; if (isLang(c)) return c; }
  return "en";
}

const en = {
  offline: "You're offline", offlineP: "Your berries keep logging on their own and sync later.", tryAgain: "Try again", setupVideo: "Setup video",
  helpA11y: "How to use BerryTwin", locOpen: "Location is only allowed while the app is open.",
  otaOff: "Over-the-air updates are not set up in this build.", otaLatest: "You have the latest version.", otaRestart: "Restarting…", otaFail: "Could not check for updates: ",
  language: "Language", chooseLang: "Choose language",
  skip: "Skip", back: "Back", next: "Next", getStarted: "Get started", watchVideo: "Watch the setup video", stepOf: "Step {n} of {m}",
  knocks: "Knocks", temp: "Temperature", squeeze: "Squeeze", kitCode: "Kit code", holdBoot: "Hold BOOT 2 s", pair: "Pair", driverCode: "Driver code",
  every8: "Every 8 min", driverGps: "Driver GPS", hotspotLost: "Hotspot lost", knockMap: "Knock map", graphs: "Graphs", alerts: "Alerts",
  introT: "Welcome to BerryTwin", introB: "Small loggers ride inside your crates and record knocks, temperature and squeeze for the whole journey.",
  pairT: "Activate your kit and pair berries", pairB: "Sign in with your email and enter your kit code. Then hold a berry's BOOT button for 2 s and tap “Pair berry”.",
  tripT: "Create a trip, share the driver code", tripB: "Send the 6-letter code by WhatsApp or SMS. The driver enters it in the BerryTwin Driver app and keeps the hotspot on.",
  liveT: "Watch it live", liveB: "Berries sync over the driver's hotspot every 8 minutes; the truck's position comes from the driver's phone.",
  repT: "Reports and alerts", repB: "Every knock on the map, temperature graphs and offline time per berry — with alerts as soon as a limit is crossed.",
  msgT: "Message your driver", msgB: "Write to the driver from the trip page. They hear it in their own language and can reply. The driver's phone number, with Call and WhatsApp, is on the live trip.", call: "Call", heard: "Read aloud", reply: "Reply",
  close: "Close", closeA11y: "Close video", videoTitle: "Set up your berry", videoErr: "The video could not play", openBrowser: "Open in browser", inVideo: "In this video",
  videoSteps: "1. Charge the berry and switch it on.\n2. Hold BOOT for 2 seconds to enter pair mode.\n3. Pair it from Devices → “Pair berry”, phone close by.\n4. Add the driver's hotspot name and password.\n5. Put the berry in a crate and start the trip."
};
export type Key = keyof typeof en;

const STR: Record<Lang, Partial<Record<Key, string>>> = {
  en,
  hi: {
    offline: "आप ऑफ़लाइन हैं", offlineP: "आपके बेरी अपने-आप रिकॉर्ड करते रहेंगे और बाद में सिंक होंगे।", tryAgain: "फिर से कोशिश करें", setupVideo: "सेटअप वीडियो",
    helpA11y: "BerryTwin कैसे चलाएँ", locOpen: "लोकेशन सिर्फ़ ऐप खुला रहने पर ही मिलती है।",
    otaOff: "इस बिल्ड में ऑनलाइन अपडेट चालू नहीं है।", otaLatest: "आपके पास सबसे नया वर्ज़न है।", otaRestart: "फिर से शुरू हो रहा है…", otaFail: "अपडेट नहीं देख पाए: ",
    language: "भाषा", chooseLang: "भाषा चुनें",
    skip: "छोड़ें", back: "वापस", next: "आगे", getStarted: "शुरू करें", watchVideo: "सेटअप वीडियो देखें", stepOf: "चरण {n} / {m}",
    knocks: "झटके", temp: "तापमान", squeeze: "दबाव", kitCode: "किट कोड", holdBoot: "BOOT 2 सेकंड दबाएँ", pair: "जोड़ें", driverCode: "ड्राइवर कोड",
    every8: "हर 8 मिनट", driverGps: "ड्राइवर का GPS", hotspotLost: "हॉटस्पॉट बंद", knockMap: "झटकों का नक्शा", graphs: "ग्राफ़", alerts: "अलर्ट",
    introT: "BerryTwin में स्वागत है", introB: "छोटे लॉगर आपके क्रेट में रहते हैं और पूरे सफ़र में झटके, तापमान और दबाव रिकॉर्ड करते हैं।",
    pairT: "किट चालू करें और बेरी जोड़ें", pairB: "अपने ईमेल से साइन इन करें और किट कोड डालें। फिर बेरी का BOOT बटन 2 सेकंड दबाकर रखें और “बेरी जोड़ें” दबाएँ।",
    tripT: "ट्रिप बनाएँ, ड्राइवर को कोड भेजें", tripB: "6 अक्षर का कोड WhatsApp या SMS से भेजें। ड्राइवर इसे BerryTwin Driver ऐप में डालता है और हॉटस्पॉट चालू रखता है।",
    liveT: "लाइव देखें", liveB: "बेरी हर 8 मिनट में ड्राइवर के हॉटस्पॉट से डेटा भेजते हैं; ट्रक की जगह ड्राइवर के फ़ोन से आती है।",
    repT: "रिपोर्ट और अलर्ट", repB: "हर झटका नक्शे पर, तापमान के ग्राफ़ और हर बेरी का ऑफ़लाइन समय — सीमा पार होते ही अलर्ट।",
    msgT: "ड्राइवर को संदेश भेजें", msgB: "ट्रिप पेज से ड्राइवर को लिखें। ड्राइवर इसे अपनी भाषा में सुनता है और जवाब दे सकता है। लाइव ट्रिप पर ड्राइवर का फ़ोन नंबर, कॉल और WhatsApp के साथ मिलता है।", call: "कॉल", heard: "पढ़कर सुनाया", reply: "जवाब",
    close: "बंद करें", closeA11y: "वीडियो बंद करें", videoTitle: "अपना बेरी सेट करें", videoErr: "वीडियो नहीं चल पाया", openBrowser: "ब्राउज़र में खोलें", inVideo: "इस वीडियो में",
    videoSteps: "1. बेरी चार्ज करें और चालू करें।\n2. जोड़ने के लिए BOOT 2 सेकंड दबाकर रखें।\n3. फ़ोन पास रखकर डिवाइस → “बेरी जोड़ें” से जोड़ें।\n4. ड्राइवर के हॉटस्पॉट का नाम और पासवर्ड डालें।\n5. बेरी को क्रेट में रखें और ट्रिप शुरू करें।"
  },
  bn: {
    offline: "আপনি অফলাইনে আছেন", offlineP: "আপনার বেরিগুলো নিজে থেকেই রেকর্ড করতে থাকবে আর পরে সিঙ্ক হবে।", tryAgain: "আবার চেষ্টা করুন", setupVideo: "সেটআপ ভিডিও",
    helpA11y: "BerryTwin কীভাবে চালাবেন", locOpen: "অ্যাপ খোলা থাকলেই শুধু লোকেশন পাওয়া যাবে।",
    otaOff: "এই বিল্ডে অনলাইন আপডেট চালু নেই।", otaLatest: "আপনার কাছে সবচেয়ে নতুন ভার্সন আছে।", otaRestart: "আবার চালু হচ্ছে…", otaFail: "আপডেট দেখা গেল না: ",
    language: "ভাষা", chooseLang: "ভাষা বেছে নিন",
    skip: "বাদ দিন", back: "পিছনে", next: "পরের", getStarted: "শুরু করুন", watchVideo: "সেটআপ ভিডিও দেখুন", stepOf: "ধাপ {n} / {m}",
    knocks: "ধাক্কা", temp: "তাপমাত্রা", squeeze: "চাপ", kitCode: "কিট কোড", holdBoot: "BOOT 2 সেকেন্ড চাপুন", pair: "যুক্ত করুন", driverCode: "ড্রাইভার কোড",
    every8: "প্রতি 8 মিনিটে", driverGps: "ড্রাইভারের GPS", hotspotLost: "হটস্পট বন্ধ", knockMap: "ধাক্কার ম্যাপ", graphs: "গ্রাফ", alerts: "সতর্কবার্তা",
    introT: "BerryTwin-এ স্বাগতম", introB: "ছোট লগার আপনার ক্রেটের ভিতরে থাকে আর পুরো যাত্রায় ধাক্কা, তাপমাত্রা ও চাপ রেকর্ড করে।",
    pairT: "কিট চালু করুন, বেরি যুক্ত করুন", pairB: "ইমেল দিয়ে সাইন ইন করে কিট কোড দিন। তারপর বেরির BOOT বোতাম 2 সেকেন্ড চেপে রাখুন আর “বেরি যুক্ত করুন” চাপুন।",
    tripT: "ট্রিপ বানান, ড্রাইভারকে কোড পাঠান", tripB: "6 অক্ষরের কোড WhatsApp বা SMS-এ পাঠান। ড্রাইভার সেটা BerryTwin Driver অ্যাপে দেবে আর হটস্পট চালু রাখবে।",
    liveT: "লাইভ দেখুন", liveB: "বেরিগুলো প্রতি 8 মিনিটে ড্রাইভারের হটস্পট দিয়ে ডেটা পাঠায়; ট্রাকের জায়গা আসে ড্রাইভারের ফোন থেকে।",
    repT: "রিপোর্ট ও সতর্কবার্তা", repB: "ম্যাপে প্রতিটা ধাক্কা, তাপমাত্রার গ্রাফ আর প্রতিটা বেরির অফলাইন সময় — সীমা পার হলেই সতর্কবার্তা।",
    msgT: "ড্রাইভারকে মেসেজ পাঠান", msgB: "ট্রিপ পেজ থেকে ড্রাইভারকে লিখুন। ড্রাইভার নিজের ভাষায় শুনবে আর উত্তর দিতে পারবে। লাইভ ট্রিপে ড্রাইভারের ফোন নম্বর, কল আর WhatsApp সহ থাকে।", call: "কল", heard: "পড়ে শোনানো", reply: "উত্তর",
    close: "বন্ধ", closeA11y: "ভিডিও বন্ধ করুন", videoTitle: "আপনার বেরি সেট করুন", videoErr: "ভিডিও চালানো গেল না", openBrowser: "ব্রাউজারে খুলুন", inVideo: "এই ভিডিওতে",
    videoSteps: "1. বেরি চার্জ করে চালু করুন।\n2. যুক্ত করার জন্য BOOT 2 সেকেন্ড চেপে রাখুন।\n3. ফোন কাছে রেখে ডিভাইস → “বেরি যুক্ত করুন” থেকে যুক্ত করুন।\n4. ড্রাইভারের হটস্পটের নাম ও পাসওয়ার্ড দিন।\n5. বেরি ক্রেটে রেখে ট্রিপ শুরু করুন।"
  },
  mr: {
    offline: "तुम्ही ऑफलाइन आहात", offlineP: "तुमच्या बेरी स्वतःहून नोंद करत राहतील आणि नंतर सिंक होतील.", tryAgain: "पुन्हा प्रयत्न करा", setupVideo: "सेटअप व्हिडिओ",
    helpA11y: "BerryTwin कसे वापरायचे", locOpen: "ॲप उघडे असतानाच लोकेशन मिळते.",
    otaOff: "या बिल्डमध्ये ऑनलाइन अपडेट सुरू नाही.", otaLatest: "तुमच्याकडे सर्वात नवीन व्हर्जन आहे.", otaRestart: "पुन्हा सुरू होत आहे…", otaFail: "अपडेट तपासता आले नाही: ",
    language: "भाषा", chooseLang: "भाषा निवडा",
    skip: "वगळा", back: "मागे", next: "पुढे", getStarted: "सुरू करा", watchVideo: "सेटअप व्हिडिओ पहा", stepOf: "पायरी {n} / {m}",
    knocks: "धक्के", temp: "तापमान", squeeze: "दाब", kitCode: "किट कोड", holdBoot: "BOOT 2 सेकंद दाबा", pair: "जोडा", driverCode: "ड्रायव्हर कोड",
    every8: "दर 8 मिनिटांनी", driverGps: "ड्रायव्हरचा GPS", hotspotLost: "हॉटस्पॉट बंद", knockMap: "धक्क्यांचा नकाशा", graphs: "आलेख", alerts: "सूचना",
    introT: "BerryTwin मध्ये स्वागत आहे", introB: "छोटे लॉगर तुमच्या क्रेटमध्ये असतात आणि पूर्ण प्रवासात धक्के, तापमान आणि दाब नोंदवतात.",
    pairT: "किट सुरू करा आणि बेरी जोडा", pairB: "ईमेलने साइन इन करा आणि किट कोड टाका. मग बेरीचे BOOT बटण 2 सेकंद दाबून ठेवा आणि “बेरी जोडा” दाबा.",
    tripT: "ट्रिप तयार करा, ड्रायव्हरला कोड पाठवा", tripB: "6 अक्षरी कोड WhatsApp किंवा SMS ने पाठवा. ड्रायव्हर तो BerryTwin Driver ॲपमध्ये टाकतो आणि हॉटस्पॉट सुरू ठेवतो.",
    liveT: "लाइव्ह पहा", liveB: "बेरी दर 8 मिनिटांनी ड्रायव्हरच्या हॉटस्पॉटवरून माहिती पाठवतात; ट्रकची जागा ड्रायव्हरच्या फोनवरून कळते.",
    repT: "रिपोर्ट आणि सूचना", repB: "नकाशावर प्रत्येक धक्का, तापमानाचे आलेख आणि प्रत्येक बेरीचा ऑफलाइन वेळ — मर्यादा ओलांडताच सूचना.",
    msgT: "ड्रायव्हरला संदेश पाठवा", msgB: "ट्रिप पेजवरून ड्रायव्हरला लिहा. ड्रायव्हरला तो त्याच्या भाषेत ऐकू येतो आणि तो उत्तर देऊ शकतो. लाइव्ह ट्रिपवर ड्रायव्हरचा फोन नंबर, कॉल आणि WhatsApp सोबत दिसतो.", call: "कॉल", heard: "वाचून दाखवले", reply: "उत्तर",
    close: "बंद", closeA11y: "व्हिडिओ बंद करा", videoTitle: "तुमची बेरी सेट करा", videoErr: "व्हिडिओ चालू झाला नाही", openBrowser: "ब्राउझरमध्ये उघडा", inVideo: "या व्हिडिओमध्ये",
    videoSteps: "1. बेरी चार्ज करा आणि सुरू करा.\n2. जोडण्यासाठी BOOT 2 सेकंद दाबून ठेवा.\n3. फोन जवळ ठेवून डिव्हाइस → “बेरी जोडा” मधून जोडा.\n4. ड्रायव्हरच्या हॉटस्पॉटचे नाव आणि पासवर्ड टाका.\n5. बेरी क्रेटमध्ये ठेवा आणि ट्रिप सुरू करा."
  },
  te: {
    offline: "మీరు ఆఫ్‌లైన్‌లో ఉన్నారు", offlineP: "మీ బెర్రీలు సొంతంగా రికార్డ్ చేస్తూనే ఉంటాయి, తర్వాత సింక్ అవుతాయి.", tryAgain: "మళ్ళీ ప్రయత్నించండి", setupVideo: "సెటప్ వీడియో",
    helpA11y: "BerryTwin ఎలా వాడాలి", locOpen: "యాప్ తెరిచి ఉన్నప్పుడే లొకేషన్ వస్తుంది.",
    otaOff: "ఈ బిల్డ్‌లో ఆన్‌లైన్ అప్‌డేట్‌లు లేవు.", otaLatest: "మీ దగ్గర కొత్త వెర్షన్ ఉంది.", otaRestart: "మళ్ళీ మొదలవుతోంది…", otaFail: "అప్‌డేట్ చూడలేకపోయాం: ",
    language: "భాష", chooseLang: "భాష ఎంచుకోండి",
    skip: "వదిలేయండి", back: "వెనక్కి", next: "తర్వాత", getStarted: "మొదలుపెట్టండి", watchVideo: "సెటప్ వీడియో చూడండి", stepOf: "దశ {n} / {m}",
    knocks: "కుదుపులు", temp: "ఉష్ణోగ్రత", squeeze: "ఒత్తిడి", kitCode: "కిట్ కోడ్", holdBoot: "BOOT 2 సెకన్లు నొక్కండి", pair: "జత చేయండి", driverCode: "డ్రైవర్ కోడ్",
    every8: "ప్రతి 8 నిమిషాలకు", driverGps: "డ్రైవర్ GPS", hotspotLost: "హాట్‌స్పాట్ పోయింది", knockMap: "కుదుపుల మ్యాప్", graphs: "గ్రాఫులు", alerts: "హెచ్చరికలు",
    introT: "BerryTwin కు స్వాగతం", introB: "చిన్న లాగర్లు మీ క్రేట్లలో ఉండి, ప్రయాణం మొత్తం కుదుపులు, ఉష్ణోగ్రత, ఒత్తిడి రికార్డ్ చేస్తాయి.",
    pairT: "కిట్ మొదలుపెట్టి బెర్రీలను జత చేయండి", pairB: "మీ ఈమెయిల్‌తో సైన్ ఇన్ చేసి కిట్ కోడ్ ఇవ్వండి. తర్వాత బెర్రీ BOOT బటన్‌ను 2 సెకన్లు నొక్కి పట్టి “బెర్రీ జత చేయండి” నొక్కండి.",
    tripT: "ట్రిప్ సృష్టించి, డ్రైవర్‌కు కోడ్ పంపండి", tripB: "6 అక్షరాల కోడ్‌ను WhatsApp లేదా SMS లో పంపండి. డ్రైవర్ దాన్ని BerryTwin Driver యాప్‌లో ఇచ్చి హాట్‌స్పాట్ ఆన్‌లో ఉంచుతారు.",
    liveT: "లైవ్‌గా చూడండి", liveB: "బెర్రీలు ప్రతి 8 నిమిషాలకు డ్రైవర్ హాట్‌స్పాట్ ద్వారా డేటా పంపుతాయి; ట్రక్ ఎక్కడుందో డ్రైవర్ ఫోన్ చెబుతుంది.",
    repT: "రిపోర్టులు, హెచ్చరికలు", repB: "మ్యాప్‌పై ప్రతి కుదుపు, ఉష్ణోగ్రత గ్రాఫులు, ప్రతి బెర్రీ ఆఫ్‌లైన్ సమయం — హద్దు దాటగానే హెచ్చరిక.",
    msgT: "డ్రైవర్‌కు మెసేజ్ పంపండి", msgB: "ట్రిప్ పేజీ నుంచి డ్రైవర్‌కు రాయండి. డ్రైవర్ తన భాషలో విని జవాబు ఇవ్వగలరు. లైవ్ ట్రిప్‌లో డ్రైవర్ ఫోన్ నంబర్, కాల్, WhatsApp తో ఉంటుంది.", call: "కాల్", heard: "చదివి వినిపిస్తుంది", reply: "జవాబు",
    close: "మూసివేయి", closeA11y: "వీడియో మూసివేయండి", videoTitle: "మీ బెర్రీని సెట్ చేయండి", videoErr: "వీడియో ప్లే కాలేదు", openBrowser: "బ్రౌజర్‌లో తెరవండి", inVideo: "ఈ వీడియోలో",
    videoSteps: "1. బెర్రీని చార్జ్ చేసి ఆన్ చేయండి.\n2. జత చేయడానికి BOOT ను 2 సెకన్లు నొక్కి పట్టండి.\n3. ఫోన్ దగ్గర పెట్టి పరికరాలు → “బెర్రీ జత చేయండి” తో జత చేయండి.\n4. డ్రైవర్ హాట్‌స్పాట్ పేరు, పాస్‌వర్డ్ ఇవ్వండి.\n5. బెర్రీని క్రేట్‌లో పెట్టి ట్రిప్ మొదలుపెట్టండి."
  },
  ta: {
    offline: "நீங்கள் ஆஃப்லைனில் உள்ளீர்கள்", offlineP: "உங்கள் பெர்ரிகள் தானாகவே பதிவு செய்துகொண்டே இருக்கும், பிறகு சிங்க் ஆகும்.", tryAgain: "மீண்டும் முயலவும்", setupVideo: "அமைப்பு வீடியோ",
    helpA11y: "BerryTwin எப்படி பயன்படுத்துவது", locOpen: "ஆப் திறந்திருக்கும்போது மட்டுமே இருப்பிடம் கிடைக்கும்.",
    otaOff: "இந்த பில்டில் ஆன்லைன் அப்டேட் இல்லை.", otaLatest: "உங்களிடம் புதிய பதிப்பு உள்ளது.", otaRestart: "மீண்டும் தொடங்குகிறது…", otaFail: "அப்டேட் பார்க்க முடியவில்லை: ",
    language: "மொழி", chooseLang: "மொழியைத் தேர்ந்தெடுக்கவும்",
    skip: "தவிர்", back: "பின்", next: "அடுத்து", getStarted: "தொடங்கு", watchVideo: "அமைப்பு வீடியோ பார்க்கவும்", stepOf: "படி {n} / {m}",
    knocks: "அதிர்வுகள்", temp: "வெப்பநிலை", squeeze: "அழுத்தம்", kitCode: "கிட் குறியீடு", holdBoot: "BOOT 2 வினாடி அழுத்தவும்", pair: "இணை", driverCode: "ஓட்டுநர் குறியீடு",
    every8: "ஒவ்வொரு 8 நிமிடமும்", driverGps: "ஓட்டுநர் GPS", hotspotLost: "ஹாட்ஸ்பாட் இல்லை", knockMap: "அதிர்வு வரைபடம்", graphs: "வரைபடங்கள்", alerts: "எச்சரிக்கைகள்",
    introT: "BerryTwin-க்கு வரவேற்கிறோம்", introB: "சிறிய லாகர்கள் உங்கள் பெட்டிகளுக்குள் இருந்து, பயணம் முழுவதும் அதிர்வு, வெப்பநிலை, அழுத்தத்தைப் பதிவு செய்கின்றன.",
    pairT: "கிட்டை இயக்கி பெர்ரிகளை இணைக்கவும்", pairB: "உங்கள் மின்னஞ்சலில் உள்நுழைந்து கிட் குறியீட்டை உள்ளிடவும். பிறகு பெர்ரியின் BOOT பொத்தானை 2 வினாடி அழுத்திப் பிடித்து “பெர்ரியை இணை” அழுத்தவும்.",
    tripT: "பயணத்தை உருவாக்கி, ஓட்டுநருக்குக் குறியீடு அனுப்பவும்", tripB: "6 எழுத்துக் குறியீட்டை WhatsApp அல்லது SMS-ல் அனுப்பவும். ஓட்டுநர் அதை BerryTwin Driver ஆப்பில் உள்ளிட்டு ஹாட்ஸ்பாட்டை ஆனில் வைப்பார்.",
    liveT: "நேரலையில் பாருங்கள்", liveB: "பெர்ரிகள் ஒவ்வொரு 8 நிமிடமும் ஓட்டுநரின் ஹாட்ஸ்பாட் வழியாகத் தரவு அனுப்புகின்றன; லாரி எங்கே என்பது ஓட்டுநரின் போனிலிருந்து வருகிறது.",
    repT: "அறிக்கைகள், எச்சரிக்கைகள்", repB: "வரைபடத்தில் ஒவ்வொரு அதிர்வும், வெப்பநிலை வரைபடங்கள், ஒவ்வொரு பெர்ரியின் ஆஃப்லைன் நேரமும் — வரம்பைத் தாண்டியதும் எச்சரிக்கை.",
    msgT: "ஓட்டுநருக்குச் செய்தி அனுப்புங்கள்", msgB: "பயணப் பக்கத்திலிருந்து ஓட்டுநருக்கு எழுதுங்கள். அவர் தன் மொழியில் கேட்டு பதில் அனுப்பலாம். நேரலைப் பயணத்தில் ஓட்டுநரின் போன் எண், அழைப்பு மற்றும் WhatsApp உடன் இருக்கும்.", call: "அழை", heard: "படித்துக் காட்டும்", reply: "பதில்",
    close: "மூடு", closeA11y: "வீடியோவை மூடு", videoTitle: "உங்கள் பெர்ரியை அமைக்கவும்", videoErr: "வீடியோ இயங்கவில்லை", openBrowser: "பிரவுசரில் திற", inVideo: "இந்த வீடியோவில்",
    videoSteps: "1. பெர்ரியை சார்ஜ் செய்து ஆன் செய்யவும்.\n2. இணைக்க BOOT-ஐ 2 வினாடி அழுத்திப் பிடிக்கவும்.\n3. போனை அருகில் வைத்து சாதனங்கள் → “பெர்ரியை இணை” மூலம் இணைக்கவும்.\n4. ஓட்டுநரின் ஹாட்ஸ்பாட் பெயர், கடவுச்சொல்லை உள்ளிடவும்.\n5. பெர்ரியை பெட்டியில் வைத்து பயணத்தைத் தொடங்கவும்."
  },
  gu: {
    offline: "તમે ઑફલાઇન છો", offlineP: "તમારી બેરી જાતે જ રેકોર્ડ કરતી રહેશે અને પછી સિંક થશે.", tryAgain: "ફરી પ્રયાસ કરો", setupVideo: "સેટઅપ વીડિયો",
    helpA11y: "BerryTwin કેવી રીતે વાપરવું", locOpen: "ઍપ ખુલ્લી હોય ત્યારે જ લોકેશન મળે છે.",
    otaOff: "આ બિલ્ડમાં ઑનલાઇન અપડેટ ચાલુ નથી.", otaLatest: "તમારી પાસે સૌથી નવું વર્ઝન છે.", otaRestart: "ફરી શરૂ થઈ રહ્યું છે…", otaFail: "અપડેટ તપાસી શક્યા નહીં: ",
    language: "ભાષા", chooseLang: "ભાષા પસંદ કરો",
    skip: "છોડો", back: "પાછા", next: "આગળ", getStarted: "શરૂ કરો", watchVideo: "સેટઅપ વીડિયો જુઓ", stepOf: "પગલું {n} / {m}",
    knocks: "ધક્કા", temp: "તાપમાન", squeeze: "દબાણ", kitCode: "કિટ કોડ", holdBoot: "BOOT 2 સેકન્ડ દબાવો", pair: "જોડો", driverCode: "ડ્રાઇવર કોડ",
    every8: "દર 8 મિનિટે", driverGps: "ડ્રાઇવરનો GPS", hotspotLost: "હોટસ્પોટ બંધ", knockMap: "ધક્કાનો નકશો", graphs: "ગ્રાફ", alerts: "ચેતવણી",
    introT: "BerryTwin માં સ્વાગત છે", introB: "નાના લોગર તમારા ક્રેટમાં રહે છે અને આખી મુસાફરીમાં ધક્કા, તાપમાન અને દબાણ નોંધે છે.",
    pairT: "કિટ ચાલુ કરો અને બેરી જોડો", pairB: "તમારા ઈમેલથી સાઇન ઇન કરો અને કિટ કોડ લખો. પછી બેરીનું BOOT બટન 2 સેકન્ડ દબાવી રાખો અને “બેરી જોડો” દબાવો.",
    tripT: "ટ્રિપ બનાવો, ડ્રાઇવરને કોડ મોકલો", tripB: "6 અક્ષરનો કોડ WhatsApp કે SMS થી મોકલો. ડ્રાઇવર તેને BerryTwin Driver ઍપમાં લખે છે અને હોટસ્પોટ ચાલુ રાખે છે.",
    liveT: "લાઇવ જુઓ", liveB: "બેરી દર 8 મિનિટે ડ્રાઇવરના હોટસ્પોટથી ડેટા મોકલે છે; ટ્રક ક્યાં છે તે ડ્રાઇવરના ફોનથી ખબર પડે છે.",
    repT: "રિપોર્ટ અને ચેતવણી", repB: "નકશા પર દરેક ધક્કો, તાપમાનના ગ્રાફ અને દરેક બેરીનો ઑફલાઇન સમય — હદ વટાવે કે તરત ચેતવણી.",
    msgT: "ડ્રાઇવરને સંદેશ મોકલો", msgB: "ટ્રિપ પેજ પરથી ડ્રાઇવરને લખો. ડ્રાઇવર તેને પોતાની ભાષામાં સાંભળે છે અને જવાબ આપી શકે છે. લાઇવ ટ્રિપ પર ડ્રાઇવરનો ફોન નંબર, કૉલ અને WhatsApp સાથે દેખાય છે.", call: "કૉલ", heard: "વાંચીને સંભળાવે", reply: "જવાબ",
    close: "બંધ", closeA11y: "વીડિયો બંધ કરો", videoTitle: "તમારી બેરી સેટ કરો", videoErr: "વીડિયો ચાલ્યો નહીં", openBrowser: "બ્રાઉઝરમાં ખોલો", inVideo: "આ વીડિયોમાં",
    videoSteps: "1. બેરી ચાર્જ કરો અને ચાલુ કરો.\n2. જોડવા માટે BOOT 2 સેકન્ડ દબાવી રાખો.\n3. ફોન નજીક રાખીને ડિવાઇસ → “બેરી જોડો” થી જોડો.\n4. ડ્રાઇવરના હોટસ્પોટનું નામ અને પાસવર્ડ લખો.\n5. બેરી ક્રેટમાં મૂકો અને ટ્રિપ શરૂ કરો."
  },
  ur: {
    offline: "آپ آف لائن ہیں", offlineP: "آپ کی بیریاں خود ریکارڈ کرتی رہیں گی اور بعد میں سنک ہوں گی۔", tryAgain: "دوبارہ کوشش کریں", setupVideo: "سیٹ اپ ویڈیو",
    helpA11y: "BerryTwin کیسے چلائیں", locOpen: "لوکیشن صرف ایپ کھلی ہونے پر ملتی ہے۔",
    otaOff: "اس بلڈ میں آن لائن اپڈیٹ چالو نہیں ہے۔", otaLatest: "آپ کے پاس سب سے نیا ورژن ہے۔", otaRestart: "دوبارہ شروع ہو رہا ہے…", otaFail: "اپڈیٹ نہیں دیکھ سکے: ",
    language: "زبان", chooseLang: "زبان چنیں",
    skip: "چھوڑیں", back: "واپس", next: "آگے", getStarted: "شروع کریں", watchVideo: "سیٹ اپ ویڈیو دیکھیں", stepOf: "مرحلہ {n} / {m}",
    knocks: "جھٹکے", temp: "درجہ حرارت", squeeze: "دباؤ", kitCode: "کٹ کوڈ", holdBoot: "BOOT 2 سیکنڈ دبائیں", pair: "جوڑیں", driverCode: "ڈرائیور کوڈ",
    every8: "ہر 8 منٹ", driverGps: "ڈرائیور کا GPS", hotspotLost: "ہاٹ اسپاٹ بند", knockMap: "جھٹکوں کا نقشہ", graphs: "گراف", alerts: "الرٹ",
    introT: "BerryTwin میں خوش آمدید", introB: "چھوٹے لاگر آپ کے کریٹ میں رہتے ہیں اور پورے سفر میں جھٹکے، درجہ حرارت اور دباؤ ریکارڈ کرتے ہیں۔",
    pairT: "کٹ چالو کریں اور بیری جوڑیں", pairB: "اپنی ای میل سے سائن ان کریں اور کٹ کوڈ ڈالیں۔ پھر بیری کا BOOT بٹن 2 سیکنڈ دبائے رکھیں اور “بیری جوڑیں” دبائیں۔",
    tripT: "ٹرپ بنائیں، ڈرائیور کو کوڈ بھیجیں", tripB: "6 حرفی کوڈ WhatsApp یا SMS سے بھیجیں۔ ڈرائیور اسے BerryTwin Driver ایپ میں ڈالتا ہے اور ہاٹ اسپاٹ چالو رکھتا ہے۔",
    liveT: "لائیو دیکھیں", liveB: "بیریاں ہر 8 منٹ میں ڈرائیور کے ہاٹ اسپاٹ سے ڈیٹا بھیجتی ہیں؛ ٹرک کی جگہ ڈرائیور کے فون سے آتی ہے۔",
    repT: "رپورٹ اور الرٹ", repB: "نقشے پر ہر جھٹکا، درجہ حرارت کے گراف اور ہر بیری کا آف لائن وقت — حد پار ہوتے ہی الرٹ۔",
    msgT: "ڈرائیور کو پیغام بھیجیں", msgB: "ٹرپ پیج سے ڈرائیور کو لکھیں۔ ڈرائیور اسے اپنی زبان میں سنتا ہے اور جواب دے سکتا ہے۔ لائیو ٹرپ پر ڈرائیور کا فون نمبر، کال اور WhatsApp کے ساتھ ملتا ہے۔", call: "کال", heard: "پڑھ کر سنایا", reply: "جواب",
    close: "بند", closeA11y: "ویڈیو بند کریں", videoTitle: "اپنی بیری سیٹ کریں", videoErr: "ویڈیو نہیں چل سکی", openBrowser: "براؤزر میں کھولیں", inVideo: "اس ویڈیو میں",
    videoSteps: "1. بیری چارج کریں اور چالو کریں۔\n2. جوڑنے کے لیے BOOT کو 2 سیکنڈ دبائے رکھیں۔\n3. فون قریب رکھ کر ڈیوائس ← “بیری جوڑیں” سے جوڑیں۔\n4. ڈرائیور کے ہاٹ اسپاٹ کا نام اور پاس ورڈ ڈالیں۔\n5. بیری کریٹ میں رکھیں اور ٹرپ شروع کریں۔"
  },
  kn: {
    offline: "ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ", offlineP: "ನಿಮ್ಮ ಬೆರ್ರಿಗಳು ತಾವೇ ದಾಖಲಿಸುತ್ತಲೇ ಇರುತ್ತವೆ, ನಂತರ ಸಿಂಕ್ ಆಗುತ್ತವೆ.", tryAgain: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", setupVideo: "ಸೆಟಪ್ ವೀಡಿಯೊ",
    helpA11y: "BerryTwin ಹೇಗೆ ಬಳಸುವುದು", locOpen: "ಆ್ಯಪ್ ತೆರೆದಿರುವಾಗ ಮಾತ್ರ ಲೊಕೇಶನ್ ಸಿಗುತ್ತದೆ.",
    otaOff: "ಈ ಬಿಲ್ಡ್‌ನಲ್ಲಿ ಆನ್‌ಲೈನ್ ಅಪ್‌ಡೇಟ್ ಇಲ್ಲ.", otaLatest: "ನಿಮ್ಮಲ್ಲಿ ಹೊಸ ಆವೃತ್ತಿ ಇದೆ.", otaRestart: "ಮತ್ತೆ ಶುರುವಾಗುತ್ತಿದೆ…", otaFail: "ಅಪ್‌ಡೇಟ್ ನೋಡಲು ಆಗಲಿಲ್ಲ: ",
    language: "ಭಾಷೆ", chooseLang: "ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ",
    skip: "ಬಿಡಿ", back: "ಹಿಂದೆ", next: "ಮುಂದೆ", getStarted: "ಶುರು ಮಾಡಿ", watchVideo: "ಸೆಟಪ್ ವೀಡಿಯೊ ನೋಡಿ", stepOf: "ಹಂತ {n} / {m}",
    knocks: "ಕುಲುಕು", temp: "ತಾಪಮಾನ", squeeze: "ಒತ್ತಡ", kitCode: "ಕಿಟ್ ಕೋಡ್", holdBoot: "BOOT 2 ಸೆಕೆಂಡ್ ಒತ್ತಿ", pair: "ಜೋಡಿಸಿ", driverCode: "ಡ್ರೈವರ್ ಕೋಡ್",
    every8: "ಪ್ರತಿ 8 ನಿಮಿಷ", driverGps: "ಡ್ರೈವರ್ GPS", hotspotLost: "ಹಾಟ್‌ಸ್ಪಾಟ್ ಇಲ್ಲ", knockMap: "ಕುಲುಕುಗಳ ನಕ್ಷೆ", graphs: "ಗ್ರಾಫ್", alerts: "ಎಚ್ಚರಿಕೆ",
    introT: "BerryTwin ಗೆ ಸ್ವಾಗತ", introB: "ಸಣ್ಣ ಲಾಗರ್‌ಗಳು ನಿಮ್ಮ ಕ್ರೇಟ್‌ಗಳೊಳಗೆ ಇದ್ದು, ಪ್ರಯಾಣದುದ್ದಕ್ಕೂ ಕುಲುಕು, ತಾಪಮಾನ ಮತ್ತು ಒತ್ತಡ ದಾಖಲಿಸುತ್ತವೆ.",
    pairT: "ಕಿಟ್ ಶುರು ಮಾಡಿ, ಬೆರ್ರಿ ಜೋಡಿಸಿ", pairB: "ನಿಮ್ಮ ಇಮೇಲ್‌ನಿಂದ ಸೈನ್ ಇನ್ ಮಾಡಿ ಕಿಟ್ ಕೋಡ್ ಹಾಕಿ. ನಂತರ ಬೆರ್ರಿಯ BOOT ಬಟನ್ 2 ಸೆಕೆಂಡ್ ಒತ್ತಿ ಹಿಡಿದು “ಬೆರ್ರಿ ಜೋಡಿಸಿ” ಒತ್ತಿ.",
    tripT: "ಟ್ರಿಪ್ ಮಾಡಿ, ಡ್ರೈವರ್‌ಗೆ ಕೋಡ್ ಕಳಿಸಿ", tripB: "6 ಅಕ್ಷರದ ಕೋಡ್ ಅನ್ನು WhatsApp ಅಥವಾ SMS ಮೂಲಕ ಕಳಿಸಿ. ಡ್ರೈವರ್ ಅದನ್ನು BerryTwin Driver ಆ್ಯಪ್‌ನಲ್ಲಿ ಹಾಕಿ ಹಾಟ್‌ಸ್ಪಾಟ್ ಆನ್ ಇಡುತ್ತಾರೆ.",
    liveT: "ಲೈವ್ ನೋಡಿ", liveB: "ಬೆರ್ರಿಗಳು ಪ್ರತಿ 8 ನಿಮಿಷಕ್ಕೆ ಡ್ರೈವರ್ ಹಾಟ್‌ಸ್ಪಾಟ್ ಮೂಲಕ ಡೇಟಾ ಕಳಿಸುತ್ತವೆ; ಲಾರಿ ಎಲ್ಲಿದೆ ಎಂಬುದು ಡ್ರೈವರ್ ಫೋನ್‌ನಿಂದ ತಿಳಿಯುತ್ತದೆ.",
    repT: "ವರದಿ ಮತ್ತು ಎಚ್ಚರಿಕೆ", repB: "ನಕ್ಷೆಯಲ್ಲಿ ಪ್ರತಿ ಕುಲುಕು, ತಾಪಮಾನ ಗ್ರಾಫ್ ಮತ್ತು ಪ್ರತಿ ಬೆರ್ರಿಯ ಆಫ್‌ಲೈನ್ ಸಮಯ — ಮಿತಿ ದಾಟಿದ ಕೂಡಲೇ ಎಚ್ಚರಿಕೆ.",
    msgT: "ಡ್ರೈವರ್‌ಗೆ ಸಂದೇಶ ಕಳಿಸಿ", msgB: "ಟ್ರಿಪ್ ಪುಟದಿಂದ ಡ್ರೈವರ್‌ಗೆ ಬರೆಯಿರಿ. ಡ್ರೈವರ್ ತಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಕೇಳಿ ಉತ್ತರ ಕೊಡಬಹುದು. ಲೈವ್ ಟ್ರಿಪ್‌ನಲ್ಲಿ ಡ್ರೈವರ್ ಫೋನ್ ನಂಬರ್, ಕಾಲ್ ಮತ್ತು WhatsApp ಜೊತೆ ಇರುತ್ತದೆ.", call: "ಕಾಲ್", heard: "ಓದಿ ಹೇಳುತ್ತದೆ", reply: "ಉತ್ತರ",
    close: "ಮುಚ್ಚಿ", closeA11y: "ವೀಡಿಯೊ ಮುಚ್ಚಿ", videoTitle: "ನಿಮ್ಮ ಬೆರ್ರಿ ಸೆಟ್ ಮಾಡಿ", videoErr: "ವೀಡಿಯೊ ಪ್ಲೇ ಆಗಲಿಲ್ಲ", openBrowser: "ಬ್ರೌಸರ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ", inVideo: "ಈ ವೀಡಿಯೊದಲ್ಲಿ",
    videoSteps: "1. ಬೆರ್ರಿ ಚಾರ್ಜ್ ಮಾಡಿ ಆನ್ ಮಾಡಿ.\n2. ಜೋಡಿಸಲು BOOT ಅನ್ನು 2 ಸೆಕೆಂಡ್ ಒತ್ತಿ ಹಿಡಿಯಿರಿ.\n3. ಫೋನ್ ಹತ್ತಿರ ಇಟ್ಟು ಸಾಧನಗಳು → “ಬೆರ್ರಿ ಜೋಡಿಸಿ” ಮೂಲಕ ಜೋಡಿಸಿ.\n4. ಡ್ರೈವರ್ ಹಾಟ್‌ಸ್ಪಾಟ್ ಹೆಸರು ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಹಾಕಿ.\n5. ಬೆರ್ರಿಯನ್ನು ಕ್ರೇಟ್‌ನಲ್ಲಿ ಇಟ್ಟು ಟ್ರಿಪ್ ಶುರು ಮಾಡಿ."
  },
  or: {
    offline: "ଆପଣ ଅଫଲାଇନରେ ଅଛନ୍ତି", offlineP: "ଆପଣଙ୍କ ବେରି ନିଜେ ରେକର୍ଡ କରିଚାଲିବ ଏବଂ ପରେ ସିଙ୍କ ହେବ।", tryAgain: "ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ", setupVideo: "ସେଟଅପ ଭିଡିଓ",
    helpA11y: "BerryTwin କେମିତି ବ୍ୟବହାର କରିବେ", locOpen: "ଆପ୍ ଖୋଲା ଥିଲେ ହିଁ ଲୋକେସନ ମିଳେ।",
    otaOff: "ଏହି ବିଲ୍ଡରେ ଅନଲାଇନ ଅପଡେଟ ଚାଲୁ ନାହିଁ।", otaLatest: "ଆପଣଙ୍କ ପାଖରେ ସବୁଠୁ ନୂଆ ଭର୍ସନ ଅଛି।", otaRestart: "ପୁଣି ଆରମ୍ଭ ହେଉଛି…", otaFail: "ଅପଡେଟ ଦେଖିହେଲା ନାହିଁ: ",
    language: "ଭାଷା", chooseLang: "ଭାଷା ବାଛନ୍ତୁ",
    skip: "ଛାଡନ୍ତୁ", back: "ପଛକୁ", next: "ଆଗକୁ", getStarted: "ଆରମ୍ଭ କରନ୍ତୁ", watchVideo: "ସେଟଅପ ଭିଡିଓ ଦେଖନ୍ତୁ", stepOf: "ପାଦ {n} / {m}",
    knocks: "ଝଟକା", temp: "ତାପମାତ୍ରା", squeeze: "ଚାପ", kitCode: "କିଟ କୋଡ", holdBoot: "BOOT 2 ସେକେଣ୍ଡ ଦବାନ୍ତୁ", pair: "ଯୋଡନ୍ତୁ", driverCode: "ଡ୍ରାଇଭର କୋଡ",
    every8: "ପ୍ରତି 8 ମିନିଟ", driverGps: "ଡ୍ରାଇଭରଙ୍କ GPS", hotspotLost: "ହଟସ୍ପଟ ବନ୍ଦ", knockMap: "ଝଟକା ମାନଚିତ୍ର", graphs: "ଗ୍ରାଫ", alerts: "ସତର୍କତା",
    introT: "BerryTwin କୁ ସ୍ୱାଗତ", introB: "ଛୋଟ ଲଗର ଆପଣଙ୍କ କ୍ରେଟ ଭିତରେ ରହି ପୁରା ଯାତ୍ରାରେ ଝଟକା, ତାପମାତ୍ରା ଓ ଚାପ ରେକର୍ଡ କରେ।",
    pairT: "କିଟ ଚାଲୁ କରନ୍ତୁ, ବେରି ଯୋଡନ୍ତୁ", pairB: "ଆପଣଙ୍କ ଇମେଲରେ ସାଇନ ଇନ କରି କିଟ କୋଡ ଦିଅନ୍ତୁ। ତା’ପରେ ବେରିର BOOT ବଟନ 2 ସେକେଣ୍ଡ ଦବାଇ ରଖନ୍ତୁ ଏବଂ “ବେରି ଯୋଡନ୍ତୁ” ଦବାନ୍ତୁ।",
    tripT: "ଟ୍ରିପ ତିଆରି କରନ୍ତୁ, ଡ୍ରାଇଭରଙ୍କୁ କୋଡ ପଠାନ୍ତୁ", tripB: "6 ଅକ୍ଷରର କୋଡ WhatsApp କିମ୍ବା SMS ରେ ପଠାନ୍ତୁ। ଡ୍ରାଇଭର ଏହାକୁ BerryTwin Driver ଆପରେ ଦେଇ ହଟସ୍ପଟ ଚାଲୁ ରଖନ୍ତି।",
    liveT: "ଲାଇଭ ଦେଖନ୍ତୁ", liveB: "ବେରି ପ୍ରତି 8 ମିନିଟରେ ଡ୍ରାଇଭରଙ୍କ ହଟସ୍ପଟ ଦେଇ ଡାଟା ପଠାଏ; ଟ୍ରକ କେଉଁଠି ଅଛି ତାହା ଡ୍ରାଇଭରଙ୍କ ଫୋନରୁ ଜଣାପଡେ।",
    repT: "ରିପୋର୍ଟ ଓ ସତର୍କତା", repB: "ମାନଚିତ୍ରରେ ପ୍ରତି ଝଟକା, ତାପମାତ୍ରା ଗ୍ରାଫ ଓ ପ୍ରତି ବେରିର ଅଫଲାଇନ ସମୟ — ସୀମା ପାର ହେଲେ ତୁରନ୍ତ ସତର୍କତା।",
    msgT: "ଡ୍ରାଇଭରଙ୍କୁ ମେସେଜ ପଠାନ୍ତୁ", msgB: "ଟ୍ରିପ ପେଜରୁ ଡ୍ରାଇଭରଙ୍କୁ ଲେଖନ୍ତୁ। ଡ୍ରାଇଭର ନିଜ ଭାଷାରେ ଶୁଣନ୍ତି ଏବଂ ଉତ୍ତର ଦେଇପାରନ୍ତି। ଲାଇଭ ଟ୍ରିପରେ ଡ୍ରାଇଭରଙ୍କ ଫୋନ ନମ୍ବର, କଲ ଓ WhatsApp ସହ ଥାଏ।", call: "କଲ", heard: "ପଢି ଶୁଣାଏ", reply: "ଉତ୍ତର",
    close: "ବନ୍ଦ", closeA11y: "ଭିଡିଓ ବନ୍ଦ କରନ୍ତୁ", videoTitle: "ଆପଣଙ୍କ ବେରି ସେଟ କରନ୍ତୁ", videoErr: "ଭିଡିଓ ଚାଲିଲା ନାହିଁ", openBrowser: "ବ୍ରାଉଜରରେ ଖୋଲନ୍ତୁ", inVideo: "ଏହି ଭିଡିଓରେ",
    videoSteps: "1. ବେରି ଚାର୍ଜ କରି ଚାଲୁ କରନ୍ତୁ।\n2. ଯୋଡିବା ପାଇଁ BOOT 2 ସେକେଣ୍ଡ ଦବାଇ ରଖନ୍ତୁ।\n3. ଫୋନ ପାଖରେ ରଖି ଡିଭାଇସ → “ବେରି ଯୋଡନ୍ତୁ” ରୁ ଯୋଡନ୍ତୁ।\n4. ଡ୍ରାଇଭରଙ୍କ ହଟସ୍ପଟ ନାମ ଓ ପାସୱାର୍ଡ ଦିଅନ୍ତୁ।\n5. ବେରି କ୍ରେଟରେ ରଖି ଟ୍ରିପ ଆରମ୍ଭ କରନ୍ତୁ।"
  },
  ml: {
    offline: "നിങ്ങൾ ഓഫ്‌ലൈനാണ്", offlineP: "നിങ്ങളുടെ ബെറികൾ സ്വയം രേഖപ്പെടുത്തിക്കൊണ്ടിരിക്കും, പിന്നീട് സിങ്ക് ആകും.", tryAgain: "വീണ്ടും ശ്രമിക്കുക", setupVideo: "സെറ്റപ്പ് വീഡിയോ",
    helpA11y: "BerryTwin എങ്ങനെ ഉപയോഗിക്കാം", locOpen: "ആപ്പ് തുറന്നിരിക്കുമ്പോൾ മാത്രമേ ലൊക്കേഷൻ കിട്ടൂ.",
    otaOff: "ഈ ബിൽഡിൽ ഓൺലൈൻ അപ്‌ഡേറ്റ് ഇല്ല.", otaLatest: "നിങ്ങളുടെ കൈയിൽ പുതിയ പതിപ്പാണ്.", otaRestart: "വീണ്ടും തുടങ്ങുന്നു…", otaFail: "അപ്‌ഡേറ്റ് നോക്കാൻ കഴിഞ്ഞില്ല: ",
    language: "ഭാഷ", chooseLang: "ഭാഷ തിരഞ്ഞെടുക്കുക",
    skip: "ഒഴിവാക്കുക", back: "പിന്നോട്ട്", next: "അടുത്തത്", getStarted: "തുടങ്ങാം", watchVideo: "സെറ്റപ്പ് വീഡിയോ കാണുക", stepOf: "ഘട്ടം {n} / {m}",
    knocks: "കുലുക്കം", temp: "താപനില", squeeze: "മർദ്ദം", kitCode: "കിറ്റ് കോഡ്", holdBoot: "BOOT 2 സെക്കൻഡ് അമർത്തുക", pair: "ജോടിയാക്കുക", driverCode: "ഡ്രൈവർ കോഡ്",
    every8: "ഓരോ 8 മിനിറ്റിലും", driverGps: "ഡ്രൈവറുടെ GPS", hotspotLost: "ഹോട്ട്‌സ്‌പോട്ട് പോയി", knockMap: "കുലുക്ക മാപ്പ്", graphs: "ഗ്രാഫുകൾ", alerts: "അലർട്ടുകൾ",
    introT: "BerryTwin-ലേക്ക് സ്വാഗതം", introB: "ചെറിയ ലോഗറുകൾ നിങ്ങളുടെ ക്രേറ്റുകൾക്കുള്ളിലിരുന്ന് യാത്രയിലുടനീളം കുലുക്കം, താപനില, മർദ്ദം എന്നിവ രേഖപ്പെടുത്തുന്നു.",
    pairT: "കിറ്റ് തുടങ്ങി ബെറികൾ ജോടിയാക്കുക", pairB: "ഇമെയിൽ കൊണ്ട് സൈൻ ഇൻ ചെയ്ത് കിറ്റ് കോഡ് നൽകുക. പിന്നെ ബെറിയുടെ BOOT ബട്ടൺ 2 സെക്കൻഡ് അമർത്തിപ്പിടിച്ച് “ബെറി ജോടിയാക്കുക” അമർത്തുക.",
    tripT: "ട്രിപ്പ് ഉണ്ടാക്കി ഡ്രൈവർക്ക് കോഡ് അയയ്ക്കുക", tripB: "6 അക്ഷര കോഡ് WhatsApp അല്ലെങ്കിൽ SMS വഴി അയയ്ക്കുക. ഡ്രൈവർ അത് BerryTwin Driver ആപ്പിൽ നൽകി ഹോട്ട്‌സ്‌പോട്ട് ഓണാക്കി വെക്കും.",
    liveT: "ലൈവായി കാണുക", liveB: "ബെറികൾ ഓരോ 8 മിനിറ്റിലും ഡ്രൈവറുടെ ഹോട്ട്‌സ്‌പോട്ട് വഴി ഡാറ്റ അയയ്ക്കുന്നു; ലോറി എവിടെയാണെന്ന് ഡ്രൈവറുടെ ഫോണിൽ നിന്ന് അറിയാം.",
    repT: "റിപ്പോർട്ടുകളും അലർട്ടുകളും", repB: "മാപ്പിൽ ഓരോ കുലുക്കവും, താപനില ഗ്രാഫുകളും, ഓരോ ബെറിയുടെ ഓഫ്‌ലൈൻ സമയവും — പരിധി കടന്നാലുടൻ അലർട്ട്.",
    msgT: "ഡ്രൈവർക്ക് സന്ദേശം അയയ്ക്കുക", msgB: "ട്രിപ്പ് പേജിൽ നിന്ന് ഡ്രൈവർക്ക് എഴുതുക. ഡ്രൈവർ സ്വന്തം ഭാഷയിൽ കേട്ട് മറുപടി നൽകും. ലൈവ് ട്രിപ്പിൽ ഡ്രൈവറുടെ ഫോൺ നമ്പർ, കോൾ, WhatsApp എന്നിവയോടെ ഉണ്ട്.", call: "വിളിക്കുക", heard: "വായിച്ചു കേൾപ്പിക്കും", reply: "മറുപടി",
    close: "അടയ്ക്കുക", closeA11y: "വീഡിയോ അടയ്ക്കുക", videoTitle: "നിങ്ങളുടെ ബെറി സെറ്റ് ചെയ്യുക", videoErr: "വീഡിയോ പ്ലേ ആയില്ല", openBrowser: "ബ്രൗസറിൽ തുറക്കുക", inVideo: "ഈ വീഡിയോയിൽ",
    videoSteps: "1. ബെറി ചാർജ് ചെയ്ത് ഓണാക്കുക.\n2. ജോടിയാക്കാൻ BOOT 2 സെക്കൻഡ് അമർത്തിപ്പിടിക്കുക.\n3. ഫോൺ അടുത്ത് വെച്ച് ഉപകരണങ്ങൾ → “ബെറി ജോടിയാക്കുക” വഴി ജോടിയാക്കുക.\n4. ഡ്രൈവറുടെ ഹോട്ട്‌സ്‌പോട്ട് പേരും പാസ്‌വേഡും നൽകുക.\n5. ബെറി ക്രേറ്റിൽ വെച്ച് ട്രിപ്പ് തുടങ്ങുക."
  },
  pa: {
    offline: "ਤੁਸੀਂ ਆਫ਼ਲਾਈਨ ਹੋ", offlineP: "ਤੁਹਾਡੀਆਂ ਬੇਰੀਆਂ ਆਪਣੇ-ਆਪ ਰਿਕਾਰਡ ਕਰਦੀਆਂ ਰਹਿਣਗੀਆਂ ਅਤੇ ਬਾਅਦ ਵਿੱਚ ਸਿੰਕ ਹੋਣਗੀਆਂ।", tryAgain: "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ", setupVideo: "ਸੈੱਟਅੱਪ ਵੀਡੀਓ",
    helpA11y: "BerryTwin ਕਿਵੇਂ ਵਰਤਣਾ ਹੈ", locOpen: "ਲੋਕੇਸ਼ਨ ਸਿਰਫ਼ ਐਪ ਖੁੱਲ੍ਹੀ ਹੋਣ 'ਤੇ ਹੀ ਮਿਲਦੀ ਹੈ।",
    otaOff: "ਇਸ ਬਿਲਡ ਵਿੱਚ ਔਨਲਾਈਨ ਅੱਪਡੇਟ ਚਾਲੂ ਨਹੀਂ ਹੈ।", otaLatest: "ਤੁਹਾਡੇ ਕੋਲ ਸਭ ਤੋਂ ਨਵਾਂ ਵਰਜਨ ਹੈ।", otaRestart: "ਦੁਬਾਰਾ ਸ਼ੁਰੂ ਹੋ ਰਿਹਾ ਹੈ…", otaFail: "ਅੱਪਡੇਟ ਨਹੀਂ ਦੇਖ ਸਕੇ: ",
    language: "ਭਾਸ਼ਾ", chooseLang: "ਭਾਸ਼ਾ ਚੁਣੋ",
    skip: "ਛੱਡੋ", back: "ਪਿੱਛੇ", next: "ਅੱਗੇ", getStarted: "ਸ਼ੁਰੂ ਕਰੋ", watchVideo: "ਸੈੱਟਅੱਪ ਵੀਡੀਓ ਦੇਖੋ", stepOf: "ਕਦਮ {n} / {m}",
    knocks: "ਝਟਕੇ", temp: "ਤਾਪਮਾਨ", squeeze: "ਦਬਾਅ", kitCode: "ਕਿੱਟ ਕੋਡ", holdBoot: "BOOT 2 ਸਕਿੰਟ ਦਬਾਓ", pair: "ਜੋੜੋ", driverCode: "ਡਰਾਈਵਰ ਕੋਡ",
    every8: "ਹਰ 8 ਮਿੰਟ", driverGps: "ਡਰਾਈਵਰ ਦਾ GPS", hotspotLost: "ਹੌਟਸਪੌਟ ਬੰਦ", knockMap: "ਝਟਕਿਆਂ ਦਾ ਨਕਸ਼ਾ", graphs: "ਗ੍ਰਾਫ਼", alerts: "ਅਲਰਟ",
    introT: "BerryTwin ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ", introB: "ਛੋਟੇ ਲੌਗਰ ਤੁਹਾਡੇ ਕਰੇਟਾਂ ਵਿੱਚ ਰਹਿੰਦੇ ਹਨ ਅਤੇ ਪੂਰੇ ਸਫ਼ਰ ਦੌਰਾਨ ਝਟਕੇ, ਤਾਪਮਾਨ ਅਤੇ ਦਬਾਅ ਰਿਕਾਰਡ ਕਰਦੇ ਹਨ।",
    pairT: "ਕਿੱਟ ਚਾਲੂ ਕਰੋ ਅਤੇ ਬੇਰੀਆਂ ਜੋੜੋ", pairB: "ਆਪਣੀ ਈਮੇਲ ਨਾਲ ਸਾਈਨ ਇਨ ਕਰੋ ਅਤੇ ਕਿੱਟ ਕੋਡ ਪਾਓ। ਫਿਰ ਬੇਰੀ ਦਾ BOOT ਬਟਨ 2 ਸਕਿੰਟ ਦਬਾ ਕੇ ਰੱਖੋ ਅਤੇ “ਬੇਰੀ ਜੋੜੋ” ਦਬਾਓ।",
    tripT: "ਟ੍ਰਿਪ ਬਣਾਓ, ਡਰਾਈਵਰ ਨੂੰ ਕੋਡ ਭੇਜੋ", tripB: "6 ਅੱਖਰਾਂ ਦਾ ਕੋਡ WhatsApp ਜਾਂ SMS ਰਾਹੀਂ ਭੇਜੋ। ਡਰਾਈਵਰ ਇਸ ਨੂੰ BerryTwin Driver ਐਪ ਵਿੱਚ ਪਾਉਂਦਾ ਹੈ ਅਤੇ ਹੌਟਸਪੌਟ ਚਾਲੂ ਰੱਖਦਾ ਹੈ।",
    liveT: "ਲਾਈਵ ਦੇਖੋ", liveB: "ਬੇਰੀਆਂ ਹਰ 8 ਮਿੰਟ ਵਿੱਚ ਡਰਾਈਵਰ ਦੇ ਹੌਟਸਪੌਟ ਰਾਹੀਂ ਡਾਟਾ ਭੇਜਦੀਆਂ ਹਨ; ਟਰੱਕ ਦੀ ਥਾਂ ਡਰਾਈਵਰ ਦੇ ਫ਼ੋਨ ਤੋਂ ਪਤਾ ਲੱਗਦੀ ਹੈ।",
    repT: "ਰਿਪੋਰਟਾਂ ਅਤੇ ਅਲਰਟ", repB: "ਨਕਸ਼ੇ 'ਤੇ ਹਰ ਝਟਕਾ, ਤਾਪਮਾਨ ਦੇ ਗ੍ਰਾਫ਼ ਅਤੇ ਹਰ ਬੇਰੀ ਦਾ ਆਫ਼ਲਾਈਨ ਸਮਾਂ — ਹੱਦ ਪਾਰ ਹੁੰਦੇ ਹੀ ਅਲਰਟ।",
    msgT: "ਡਰਾਈਵਰ ਨੂੰ ਸੁਨੇਹਾ ਭੇਜੋ", msgB: "ਟ੍ਰਿਪ ਪੇਜ ਤੋਂ ਡਰਾਈਵਰ ਨੂੰ ਲਿਖੋ। ਡਰਾਈਵਰ ਇਸ ਨੂੰ ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਸੁਣਦਾ ਹੈ ਅਤੇ ਜਵਾਬ ਦੇ ਸਕਦਾ ਹੈ। ਲਾਈਵ ਟ੍ਰਿਪ 'ਤੇ ਡਰਾਈਵਰ ਦਾ ਫ਼ੋਨ ਨੰਬਰ, ਕਾਲ ਅਤੇ WhatsApp ਨਾਲ ਮਿਲਦਾ ਹੈ।", call: "ਕਾਲ", heard: "ਪੜ੍ਹ ਕੇ ਸੁਣਾਇਆ", reply: "ਜਵਾਬ",
    close: "ਬੰਦ ਕਰੋ", closeA11y: "ਵੀਡੀਓ ਬੰਦ ਕਰੋ", videoTitle: "ਆਪਣੀ ਬੇਰੀ ਸੈੱਟ ਕਰੋ", videoErr: "ਵੀਡੀਓ ਨਹੀਂ ਚੱਲੀ", openBrowser: "ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਖੋਲ੍ਹੋ", inVideo: "ਇਸ ਵੀਡੀਓ ਵਿੱਚ",
    videoSteps: "1. ਬੇਰੀ ਚਾਰਜ ਕਰੋ ਅਤੇ ਚਾਲੂ ਕਰੋ।\n2. ਜੋੜਨ ਲਈ BOOT 2 ਸਕਿੰਟ ਦਬਾ ਕੇ ਰੱਖੋ।\n3. ਫ਼ੋਨ ਨੇੜੇ ਰੱਖ ਕੇ ਡਿਵਾਈਸ → “ਬੇਰੀ ਜੋੜੋ” ਤੋਂ ਜੋੜੋ।\n4. ਡਰਾਈਵਰ ਦੇ ਹੌਟਸਪੌਟ ਦਾ ਨਾਂ ਅਤੇ ਪਾਸਵਰਡ ਪਾਓ।\n5. ਬੇਰੀ ਕਰੇਟ ਵਿੱਚ ਰੱਖੋ ਅਤੇ ਟ੍ਰਿਪ ਸ਼ੁਰੂ ਕਰੋ।"
  },
  as: {
    offline: "আপুনি অফলাইনত আছে", offlineP: "আপোনাৰ বেৰীবোৰে নিজে নিজে ৰেকৰ্ড কৰি থাকিব আৰু পিছত চিংক হ'ব।", tryAgain: "আকৌ চেষ্টা কৰক", setupVideo: "ছেটআপ ভিডিঅ'",
    helpA11y: "BerryTwin কেনেকৈ ব্যৱহাৰ কৰিব", locOpen: "এপ খোলা থাকিলেহে লোকেশ্যন পোৱা যায়।",
    otaOff: "এই বিল্ডত অনলাইন আপডেট চালু নাই।", otaLatest: "আপোনাৰ ওচৰত আটাইতকৈ নতুন সংস্কৰণ আছে।", otaRestart: "আকৌ আৰম্ভ হৈছে…", otaFail: "আপডেট চাব পৰা নগ'ল: ",
    language: "ভাষা", chooseLang: "ভাষা বাছক",
    skip: "এৰি দিয়ক", back: "পিছলৈ", next: "পিছৰটো", getStarted: "আৰম্ভ কৰক", watchVideo: "ছেটআপ ভিডিঅ' চাওক", stepOf: "পদক্ষেপ {n} / {m}",
    knocks: "জোকাৰণি", temp: "উষ্ণতা", squeeze: "চাপ", kitCode: "কিট ক'ড", holdBoot: "BOOT 2 ছেকেণ্ড টিপক", pair: "সংযোগ কৰক", driverCode: "ড্ৰাইভাৰ ক'ড",
    every8: "প্ৰতি 8 মিনিটত", driverGps: "ড্ৰাইভাৰৰ GPS", hotspotLost: "হটস্পট বন্ধ", knockMap: "জোকাৰণিৰ মানচিত্ৰ", graphs: "গ্ৰাফ", alerts: "সতৰ্কবাণী",
    introT: "BerryTwin লৈ স্বাগতম", introB: "সৰু লগাৰবোৰ আপোনাৰ ক্ৰেটৰ ভিতৰত থাকে আৰু গোটেই যাত্ৰাত জোকাৰণি, উষ্ণতা আৰু চাপ ৰেকৰ্ড কৰে।",
    pairT: "কিট চালু কৰক, বেৰী সংযোগ কৰক", pairB: "আপোনাৰ ইমেইলেৰে ছাইন ইন কৰি কিট ক'ড দিয়ক। তাৰ পিছত বেৰীৰ BOOT বুটাম 2 ছেকেণ্ড টিপি ধৰক আৰু “বেৰী সংযোগ কৰক” টিপক।",
    tripT: "ট্ৰিপ বনাওক, ড্ৰাইভাৰক ক'ড পঠিয়াওক", tripB: "6 আখৰৰ ক'ড WhatsApp বা SMS-ৰে পঠিয়াওক। ড্ৰাইভাৰে ইয়াক BerryTwin Driver এপত দিয়ে আৰু হটস্পট চালু ৰাখে।",
    liveT: "লাইভ চাওক", liveB: "বেৰীবোৰে প্ৰতি 8 মিনিটত ড্ৰাইভাৰৰ হটস্পটেৰে ডাটা পঠিয়ায়; ট্ৰাকখন ক'ত আছে ড্ৰাইভাৰৰ ফোনৰ পৰা জনা যায়।",
    repT: "ৰিপোৰ্ট আৰু সতৰ্কবাণী", repB: "মানচিত্ৰত প্ৰতিটো জোকাৰণি, উষ্ণতাৰ গ্ৰাফ আৰু প্ৰতিটো বেৰীৰ অফলাইন সময় — সীমা পাৰ হ'লেই সতৰ্কবাণী।",
    msgT: "ড্ৰাইভাৰলৈ বাৰ্তা পঠিয়াওক", msgB: "ট্ৰিপ পেজৰ পৰা ড্ৰাইভাৰলৈ লিখক। ড্ৰাইভাৰে নিজৰ ভাষাত শুনে আৰু উত্তৰ দিব পাৰে। লাইভ ট্ৰিপত ড্ৰাইভাৰৰ ফোন নম্বৰ, কল আৰু WhatsApp-ৰ সৈতে থাকে।", call: "কল", heard: "পঢ়ি শুনায়", reply: "উত্তৰ",
    close: "বন্ধ", closeA11y: "ভিডিঅ' বন্ধ কৰক", videoTitle: "আপোনাৰ বেৰী ছেট কৰক", videoErr: "ভিডিঅ' চলিব নোৱাৰিলে", openBrowser: "ব্ৰাউজাৰত খোলক", inVideo: "এই ভিডিঅ'ত",
    videoSteps: "1. বেৰী চাৰ্জ কৰি চালু কৰক।\n2. সংযোগৰ বাবে BOOT 2 ছেকেণ্ড টিপি ধৰক।\n3. ফোন ওচৰত ৰাখি ডিভাইচ → “বেৰী সংযোগ কৰক”ৰ পৰা সংযোগ কৰক।\n4. ড্ৰাইভাৰৰ হটস্পটৰ নাম আৰু পাছৱৰ্ড দিয়ক।\n5. বেৰী ক্ৰেটত ৰাখি ট্ৰিপ আৰম্ভ কৰক।"
  }
};

/** Translate a key; {name} placeholders are filled from vars. Falls back to English. */
export function tr(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s = STR[lang]?.[key] ?? en[key];
  if (vars) for (const k in vars) s = s.split("{" + k + "}").join(String(vars[k]));
  return s;
}
/** Urdu reads right to left: apply to Text styles (the layout stays left to right). */
export const rtlText = (lang: Lang): TextStyle | null => lang === "ur" ? { writingDirection: "rtl", textAlign: "right" } : null;

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: Key, vars?: Record<string, string | number>) => string; rtl: TextStyle | null };
export const I18n = createContext<Ctx>({ lang: "en", setLang: () => {}, t: (k, v) => tr("en", k, v), rtl: null });
export const useT = () => useContext(I18n);
export const makeCtx = (lang: Lang, setLang: (l: Lang) => void): Ctx => ({ lang, setLang, t: (k, v) => tr(lang, k, v), rtl: rtlText(lang) });
