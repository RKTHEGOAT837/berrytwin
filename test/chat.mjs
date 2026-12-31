// Owner <-> driver messages against the local test server.
import fs from "node:fs";
const B = "http://localhost:8888/api";
const mail = () => JSON.parse(fs.readFileSync("/tmp/bt-mail.json"));
const code = () => mail().at(-1).subject.match(/\d{6}/)?.[0];
async function call(p, body, tok) {
  const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-bt-client": "desktop/test", ...(tok ? { authorization: "Bearer " + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) console.log("  !", p, r.status, j.error); return j;
}
const ok = (c, m) => console.log(c ? "✅" : "❌", m);
await call("/auth/request", { email: "chat@test.in" });
const s = (await call("/auth/verify", { email: "chat@test.in", code: code(), profile: { name: "Ramesh" } })).session;
const trip = (await call("/trips", { name: "Chat trip" }, s)).trip;
const dc = (await call(`/trips/${trip.id}/driver`, {}, s)).code;
const d = await call("/driver/join", { code: dc, name: "Suresh", phone: "+91 98765 43210", lang: "hi" });
const live = await call(`/trips/${trip.id}/live`, null, s);
ok(live.driver.phone === "+91 98765 43210" && live.driver.lang === "hi", "owner sees driver phone " + live.driver.phone + " and language " + live.driver.lang);
const m1 = await call(`/trips/${trip.id}/messages`, { text: "Please drive slowly near the speed breakers" }, s);
ok(m1.message?.from === "owner" && m1.driver_lang === "hi", "owner sent a message");
const dt = await call("/driver/trip?lang=hi", null, d.driver_token);
ok(dt.unread === 1 && dt.owner.name === "Ramesh" && dt.phone === "+91 98765 43210", "driver sees 1 unread from " + dt.owner.name);
const dm = await call("/driver/messages?lang=hi", null, d.driver_token);
ok(dm.messages.length === 1 && dm.messages[0].shown, "driver reads it (translated: " + dm.messages[0].translated + ")");
ok((await call("/driver/trip", null, d.driver_token)).unread === 0, "marked read for the driver");
const r1 = await call("/driver/messages", { text: "ठीक है, धीरे चलाऊंगा", lang: "hi" }, d.driver_token);
ok(r1.message?.lang === "hi", "driver replied in Hindi");
await call("/driver/messages", { text: "OK", quick: "ok", lang: "hi" }, d.driver_token);
ok((await call(`/trips/${trip.id}/live`, null, s)).unread_messages === 2, "owner sees 2 unread");
const om = await call(`/trips/${trip.id}/messages?lang=en`, null, s);
ok(om.messages.length === 3 && om.messages[1].text.includes("धीरे") && om.driver.phone, "owner reads the thread with the original text");
ok((await call(`/trips/${trip.id}/live`, null, s)).unread_messages === 0, "marked read for the owner");
const pr = await call("/driver/profile", { phone: "+91 90000 11111" }, d.driver_token);
ok((await call(`/trips/${trip.id}/live`, null, s)).driver.phone === "+91 90000 11111", "driver updated phone, owner sees it");
const since = om.messages.at(-1).t;
ok((await call(`/trips/${trip.id}/messages?since=${since}`, null, s)).messages.length === 0, "since= returns only new messages");
await call(`/trips/${trip.id}/end`, {}, s);
const after = await fetch(B + "/driver/messages", { headers: { authorization: "Bearer " + d.driver_token } }); ok(after.status === 401, "ending the trip signs the driver out of it");
