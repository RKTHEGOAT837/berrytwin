// Chat in the iPhone driver web app and the owner web app, against the local test server.
import fs from "node:fs";
import { chromium } from "/home/claude/.npm-global/lib/node_modules/playwright/index.mjs";
const B = "http://localhost:8888/api";
const mail = () => JSON.parse(fs.readFileSync("/tmp/bt-mail.json"));
const code = () => mail().at(-1).subject.match(/\d{6}/)?.[0];
async function call(p, body, tok) {
  const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-bt-client": "desktop/test", ...(tok ? { authorization: "Bearer " + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r.json().catch(() => ({}));
}
const ok = (c, m) => console.log(c ? "✅" : "❌", m);
await call("/auth/request", { email: "o@test.in" });
const s = (await call("/auth/verify", { email: "o@test.in", code: code(), profile: { name: "Ramesh" } })).session;
const trip = (await call("/trips", { name: "UI chat trip", from: "Wai", to: "Surat" }, s)).trip;
const dc = (await call(`/trips/${trip.id}/driver`, {}, s)).code;
const br = await chromium.launch();
const errs = [];
// iPhone driver
const ip = await br.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", viewport: { width: 390, height: 844 }, geolocation: { latitude: 17.9, longitude: 73.7 }, permissions: ["geolocation"] });
const d = await ip.newPage(); d.on("pageerror", e => errs.push("driver: " + e));
await d.addInitScript(() => { localStorage.setItem("btd.skip", "true"); localStorage.setItem("btd.walked", "true"); window.__said = []; window.speechSynthesis && (speechSynthesis.speak = u => window.__said.push(u.text + "|" + u.lang)); });
await d.goto("http://localhost:8888/iphone/driver/?code=" + dc);
await d.fill("#nm", "Suresh"); await d.selectOption("#lg", "hi");
await d.click("#go"); await d.waitForTimeout(800);
ok((await d.textContent("#err")).includes("मोबाइल नंबर"), "phone number is required (error shown in Hindi)");
await d.fill("#ph", "98765 43210"); await d.click("#go"); await d.waitForTimeout(1500);
const live = await call(`/trips/${trip.id}/live`, null, s);
ok(live.driver?.phone === "98765 43210" && live.driver.lang === "hi", "owner sees the phone and Hindi");
// owner web app (desktop client) sends a message
const oc = await br.newContext({ viewport: { width: 1280, height: 900 } });
const o = await oc.newPage(); o.on("pageerror", e => errs.push("owner: " + e));
await o.addInitScript(([tok]) => { localStorage.setItem("bt.session", JSON.stringify(tok)); localStorage.setItem("bt.walked", "true"); window.btDesktop = { platform: "desktop", version: "2.1.1", apiBase: "" }; }, [s]);
await o.goto("http://localhost:8888/application/?client=desktop#/trip/" + trip.id); await o.waitForTimeout(2500);
const hasChat = await o.$("#chat"); ok(!!hasChat, "owner trip page has the chat card");
if (hasChat) { await o.fill("#chatIn", "Please call me when you reach Pune"); await o.click("#chatSend"); await o.waitForTimeout(800); }
else await call(`/trips/${trip.id}/messages`, { text: "Please call me when you reach Pune" }, s);
ok(!!(await o.$("a[href^='tel:']")), "owner sees a call button for the driver");
await o.screenshot({ path: "/tmp/chat-owner.png" });
// driver gets it: status poll is 60 s, so open the chat directly
await d.click("#openChat"); await d.waitForTimeout(1500);
const bubbles = await d.$$eval(".bub.them .bt", e => e.map(x => x.textContent));
ok(bubbles.some(b => b.includes("Pune")), "driver sees the owner's message: " + bubbles.join(" | "));
await d.click('[data-q="ok"]'); await d.waitForTimeout(800);
await d.fill("#tx", "मैं 2 घंटे में पहुँचूँगा"); await d.click("#sd"); await d.waitForTimeout(800);
await call(`/trips/${trip.id}/messages`, { text: "Thank you" }, s);
await d.waitForTimeout(9000);
const said = await d.evaluate(() => window.__said);
ok(said.some(x => x.includes("Thank you") && x.includes("hi")), "new owner message read aloud in Hindi: " + said.join(" / "));
await d.screenshot({ path: "/tmp/chat-driver.png" });
const om = await call(`/trips/${trip.id}/messages`, null, s);
ok(om.messages.filter(m => m.from === "driver").length === 2 && om.messages.some(m => m.quick === "ok"), "owner got the quick reply and the typed reply");
const al = await call("/alerts", null, s); ok(al.alerts.some(a => a.kind === "message" && a.trip === trip.id), "driver reply shows in the owner's Alerts");
ok(!errs.length, "no page errors " + errs.join(" | "));
await br.close();
