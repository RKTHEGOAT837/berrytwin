// End-to-end check of the trip simulator page (site/driver/sim/) against the local test server.
import fs from "node:fs";
import { chromium } from "/home/claude/.npm-global/lib/node_modules/playwright/index.mjs";
const B = "http://localhost:8888/api";
const mail = () => JSON.parse(fs.readFileSync("/tmp/bt-mail.json"));
const code = () => mail().at(-1).subject.match(/\d{6}/)?.[0];
async function call(p, body, tok) {
  const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-bt-client": "desktop/test", ...(tok ? { authorization: "Bearer " + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) console.log("  !", p, r.status, j.error); return j;
}
const ok = (c, m) => console.log(c ? "✅" : "❌", m);
await call("/admin/auth/request", { email: "owner@test.in" });
const adm = (await call("/admin/auth/verify", { email: "owner@test.in", code: code() })).session;
const kc = await call("/admin/kits", { count: 1, slots: 4, label: "Sim" }, adm);
await call("/auth/request", { email: "sim@test.in" });
const s = (await call("/auth/verify", { email: "sim@test.in", code: code() })).session;
ok((await call("/kit/activate", { code: kc.codes[0] }, s)).slots === 4, "owner ready with a 4-slot kit");

const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1300, height: 1000 } });
const errs = []; pg.on("pageerror", e => errs.push(String(e)));
await pg.goto("http://localhost:8888/driver/sim/");
await pg.click("#mk"); await pg.waitForTimeout(1500);
const codes = await pg.$$eval(".code", els => els.map(e => e.textContent.trim()));
ok(codes.length === 2 && codes.every(c => /^\d{6}$/.test(c)), "two pairing codes shown " + codes.join(" "));
const ids = [];
for (const c of codes) { const r = await call("/devices/pair-code", { code: c, name: "Sim " + c.slice(-2) }, s); ids.push(r.device?.id); }
ok(ids.every(Boolean), "owner paired both with the Wi-Fi code");
await pg.waitForTimeout(6500);
ok((await pg.$$eval(".pill.ok", e => e.filter(x => x.textContent === "paired").length)) === 2, "page sees both berries paired");
const trip = (await call("/trips", { name: "Sim run", from: "Mahabaleshwar", to: "Ahmedabad", devices: ids }, s)).trip;
const dc = (await call(`/trips/${trip.id}/driver`, {}, s)).code;
await pg.fill("#dcode", dc); await pg.click("#join"); await pg.waitForTimeout(1500);
ok((await pg.textContent("#joinRes")).includes("2 virtual berries on this trip"), "driver joined: " + (await pg.textContent("#joinRes")).trim());
// a 24-second trip with 6-second syncs, for the test
await pg.evaluate(() => { const d = document.querySelector("#dur"); d.insertAdjacentHTML("afterbegin", '<option value="24">24 s</option>'); d.value = "24"; const y = document.querySelector("#sync"); y.insertAdjacentHTML("afterbegin", '<option value="6">6 s</option>'); y.value = "6"; });
await pg.click("#play");
await pg.waitForTimeout(13000);
const live = await call(`/trips/${trip.id}/live`, null, s);
ok(live.position && live.driver?.active, `live view: truck at ${live.position?.[1]},${live.position?.[2]} · driver active`);
await pg.screenshot({ path: "/tmp/sim-mid.png" });
await pg.waitForTimeout(16000);
ok((await pg.textContent("#state")) === "arrived", "trip arrived");
await call(`/trips/${trip.id}/end`, {}, s);
const rep = await call(`/trips/${trip.id}`, null, s);
const sum = rep.summary || [];
ok(sum.length === 2, "report: " + sum.map(x => `${x.name} grade ${x.grade} (${x.score}) hard ${x.bad}`).join(" · "));
ok((rep.events || []).some(e => e.level === "bad" && e.lat), `knock events on the map: ${(rep.events || []).length}`);
ok((rep.link_events || []).some(e => e.kind === "lost"), `hotspot loss logged: ${(rep.link_events || []).map(e => e.kind).join(",")}`);
ok(rep.trip.points > 5, "GPS points " + rep.trip.points);
const al = await call("/alerts", null, s); ok(al.unread > 0, "alerts raised: " + al.unread);
ok(!errs.length, "no page errors " + errs.join(" | "));
await pg.screenshot({ path: "/tmp/sim-end.png" });
// mode 2: the real Driver app is the driver, the page plays berries only
const trip2 = (await call("/trips", { name: "Phone driver run", devices: ids }, s)).trip;
const dc2 = (await call(`/trips/${trip2.id}/driver`, {}, s)).code;
const phone = await call("/driver/join", { code: dc2, name: "Real phone" });
await call("/driver/gps", { points: [[Math.floor(Date.now() / 1000), 17.92, 73.66, 20, 5]] }, phone.driver_token);
await pg.selectOption("#mode", "app"); await pg.click("#play"); await pg.waitForTimeout(27000);
const still = await call("/driver/trip", null, phone.driver_token);
ok(still.ok && still.devices.length === 2, "phone driver still signed in; it sees " + still.devices.map(d => d.name + (d.online ? " online" : "")).join(", "));
const rep2 = await call(`/trips/${trip2.id}`, null, s);
ok((rep2.summary || []).every(x => x.rows > 0 || x.readings > 0 || x.score != null) && rep2.trip.points === 1, `berries-only: report has ${(rep2.summary||[]).length} berries, GPS only from the phone (${rep2.trip.points} point)`);
await br.close();
