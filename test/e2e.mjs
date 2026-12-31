import fs from "node:fs";
const B = "http://localhost:8888/api";
const mail = () => JSON.parse(fs.readFileSync("/tmp/bt-mail.json"));
const code = () => mail().at(-1).subject.match(/\d{6}/)?.[0];
async function call(p, body, tok, extra = {}) {
  const r = await fetch(B + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-bt-client": "desktop/test", ...(tok ? { authorization: "Bearer " + tok } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  const j = await r.json().catch(() => ({ status: r.status, loc: r.headers.get("location") })); if (!r.ok && r.status !== 302) console.log("  !", p, r.status, j.error); return j;
}
const ok = (c, m) => console.log(c ? "✅" : "❌", m);
// admin
await call("/admin/auth/request", { email: "owner@test.in" });
const adm = (await call("/admin/auth/verify", { email: "owner@test.in", code: code() })).session;
ok(adm, "admin sign-in");
const kc = await call("/admin/kits", { count: 2, slots: 2, label: "Test" }, adm);
ok(kc.codes?.length === 2, "kit codes " + kc.codes?.join(" "));
ok((await call("/admin/auth/request", { email: "stranger@x.in" })).error, "non-admin refused");
// user
const r1 = await call("/auth/request", { email: "farmer@test.in" }); ok(r1.isNew, "user code requested (new)");
const bad = await call("/auth/verify", { email: "farmer@test.in", code: "000000" }); ok(bad.error, "wrong code rejected");
const v = await call("/auth/verify", { email: "farmer@test.in", code: code(), profile: { name: "Ramesh Patel", org: "Patel Farms", role: "farmer" } });
const s = v.session; ok(s && v.account.name === "Ramesh Patel", "user signed in");
ok(mail().some(m => m.subject === "Welcome to BerryTwin"), "welcome email sent");
const p0 = await call("/devices/pair", { device_id: "aabbccddeeff", token: "t".repeat(40) }, s); ok(p0.needs_activation, "pair refused before activation");
const act = await call("/kit/activate", { code: kc.codes[0] }, s); ok(act.slots === 2, "kit activated, slots " + act.slots);
const p1 = await call("/devices/pair", { device_id: "aabbccddeeff", token: "a".repeat(40), name: "Top crate", fw: "2.0.0" }, s); ok(p1.device?.name === "Top crate", "berry paired");
await call("/devices/pair", { device_id: "112233445566", token: "b".repeat(40), name: "Foam liner", fw: "2.0.0" }, s);
// config
const c = await call("/devices/aabbccddeeff/config", { config: { shock_warn_g: 2.5, log_interval_s: 30 } }, s); ok(c.device.cfg_ver === 2, "config saved v" + c.device.cfg_ver);
// trip with gps
const now = Math.floor(Date.now() / 1000);
const trip = (await call("/trips", { name: "Test run", from: "Farm", to: "APMC Ahmedabad", devices: ["aabbccddeeff", "112233445566"], labels: { aabbccddeeff: "top", "112233445566": "bottom" }, start: (now - 3600) * 1000 }, s)).trip;
ok(trip?.status === "live", "trip started");
const pts = []; for (let i = 0; i <= 60; i++) pts.push([now - 3600 + i * 60, 23.0 + i * 0.002, 72.5 + i * 0.003, 40 + (i % 5), 8]);
ok((await call(`/trips/${trip.id}/gps`, { points: pts }, s)).points === 61, "gps uploaded");
// berry ingest over hotspot
const rows = []; for (let i = 0; i <= 60; i++) rows.push([now - 3600 + i * 60, i === 20 ? 6.8 : i === 40 ? 3.1 : 0.3, 6 + (i > 50 ? 6 : 0), i === 30 ? 75 : 10, 90, 0]);
const ing = await call("/ingest", { fw: "2.0.0", hw: "bt-c3", bat: 90, rows }, "a".repeat(40), { "x-device-id": "aabbccddeeff" });
ok(ing.accepted === 61 && ing.cfg_ver === 2 && ing.config.shock_warn_g === 2.5, `ingest accepted ${ing.accepted}, alerts ${ing.alerts}, fw_latest ${ing.fw_latest}`);
ok((await call("/ingest", { rows }, "wrong".repeat(8), { "x-device-id": "aabbccddeeff" })).needs_pairing, "bad device token refused");
ok(mail().some(m => m.subject.startsWith("BerryTwin alert")), "alert email sent");
// bluetooth upload for second berry
const r2 = rows.map(r => [r[0], r[1] / 2, r[2] - 1, 5, 80, 0]);
ok((await call("/devices/112233445566/upload", { rows: r2, fw: "2.0.0", bat: 80 }, s)).accepted === 61, "bluetooth upload");
await call(`/trips/${trip.id}/end`, {}, s);
const rep = await call(`/trips/${trip.id}`, null, s);
ok(rep.summary?.length === 2 && rep.events.some(e => e.lat), "report: " + rep.summary.map(x => `${x.name} ${x.grade}/${x.score} bad ${x.bad}`).join(", ") + `, ${rep.events.length} events, ${rep.distance_km} km`);
const em = await call(`/trips/${trip.id}/email`, { to: "buyer@test.in" }, s); ok(em.sent_to === "buyer@test.in", "trip report emailed");
const sh = await call(`/trips/${trip.id}/share`, {}, s); const pub = await call(`/share/${sh.share}`); ok(pub.shared && pub.trip.owner === undefined, "public share works");
const al = await call("/alerts", null, s); ok(al.unread > 0, "alerts: " + al.unread);
// firmware
const fw = await call("/firmware/latest?v=1.0.0"); ok(fw.firmware?.version === "2.2.0" && fw.update, "firmware latest (static) " + fw.firmware?.sha256?.slice(0, 12));
const fr = await call("/firmware/file/2.2.0"); ok(fr.loc && fr.loc.includes("/firmware/berrytwin-2.2.0.bin"), "firmware file redirect");
// admin firmware upload
const bin = fs.readFileSync("site/firmware/berrytwin-2.2.0.bin");
const up = await (await fetch(B + "/admin/firmware/upload?version=2.2.1&channel=beta&notes=test", { method: "POST", headers: { authorization: "Bearer " + adm, "content-type": "application/octet-stream" }, body: bin })).json();
ok(up.version === "2.2.1", "admin firmware upload 2.1.1 beta");
ok((await call("/firmware/latest?channel=beta")).firmware.version === "2.2.1" && (await call("/firmware/latest")).firmware.version === "2.2.0", "channels respected");
const got = await fetch(B + "/firmware/file/2.2.1"); ok(got.ok && (await got.arrayBuffer()).byteLength === bin.length, "uploaded firmware downloadable");
// releases + notice
await call("/admin/releases", { desktop: { version: "2.0.1", min: "2.0.0", url: "https://x/y.exe", sha256: "ab" }, notice: { text: "Maintenance Sunday", level: "warn" } }, adm);
const al2 = await call("/app/latest?platform=desktop&v=1.9.0"); ok(al2.required && al2.notice.text, "app update required for old desktop");
// support
const tk = await call("/support", { name: "Test", email: "farmer@test.in", topic: "Pairing", message: "Berry not found" }); ok(tk.ticket && tk.forwarded && tk.acked, "support ticket " + tk.ticket);
const rep2 = await call("/admin/tickets/reply", { id: tk.ticket, text: "Hold BOOT 2s", status: "closed" }, adm); ok(rep2.ticket.status === "closed", "admin replied");
const st = await call("/admin/status", null, adm); ok(st.users >= 1 && st.paired === 2, `status users ${st.users} paired ${st.paired} mails ${st.mails_sent}`);
const mc = await call("/admin/mailcheck", { send: true }, adm); ok(mc.sender.active && mc.test.ok, "mail check");
const bc = await call("/admin/broadcast", { subject: "Hi", text: "Hello everyone", test: true }, adm); ok(bc.sent === 1, "broadcast test");
await call("/admin/users/revoke", { email: "farmer@test.in" }, adm);
ok((await call("/me", null, s)).signin, "revoked user signed out");
console.log("audit entries:", (await call("/admin/audit", null, adm)).audit.length);

// ---------- v2.1: driver app, live view, hotspot loss ----------
await call("/admin/users/revoke", { email: "farmer@test.in", restore: true }, adm);
await call("/auth/request", { email: "farmer@test.in" });
const s2 = (await call("/auth/verify", { email: "farmer@test.in", code: code() })).session;
const n2 = Math.floor(Date.now() / 1000);
const trip2 = (await call("/trips", { name: "Live run", from: "Farm", to: "Market", devices: ["aabbccddeeff"], start: (n2 - 3000) * 1000, driver: "Sunil" }, s2)).trip;
ok(trip2.driver_name === "Sunil", "driver name kept as driver_name");
const dc = await call(`/trips/${trip2.id}/driver`, {}, s2); ok(/^[A-Z2-9]{6}$/.test(dc.code) && dc.message.includes(dc.code), "driver code " + dc.code);
ok((await call("/driver/join", { code: "ZZZZZZ" })).error, "bad driver code rejected");
const dj = await call("/driver/join", { code: dc.code.toLowerCase(), name: "Sunil", phone: "98xxxxxx01" }); ok(dj.driver_token?.startsWith("drv_") && dj.trip.id === trip2.id, "driver joined");
const D = dj.driver_token;
const dt = await call("/driver/trip", null, D); ok(dt.devices.length === 1 && dt.upload_interval_s === 480, "driver trip status, link " + dt.devices[0].link);
const g2 = []; for (let i = 0; i <= 50; i++) g2.push([n2 - 3000 + i * 60, 22.5 + i * 0.003, 72.9 + i * 0.002, 50, 5]);
ok((await call("/driver/gps", { points: g2 }, D)).points === 51, "driver gps");
ok((await call("/driver/ble", { device_id: "aabbccddeeff", connected: true, rssi: -60, bat: 77 }, D)).ok, "driver ble heartbeat");
const lr = []; for (let i = 0; i <= 50; i++) lr.push([n2 - 3000 + i * 60 + 17, 0.2, 7, 5, 80, i === 10 ? 4 : i === 30 ? 8 : 0]);
ok((await call("/driver/upload/aabbccddeeff", { rows: lr, fw: "2.1.0", bat: 77 }, D)).accepted > 0, "driver bluetooth upload with hotspot flags");
ok((await call("/driver/upload/112233445566", { rows: lr }, D)).error, "driver can't upload a berry not on the trip");
const lv = await call(`/trips/${trip2.id}/live`, null, s2);
ok(lv.position && lv.driver.active && lv.devices[0].driver_ble.connected && lv.next_update_s === 480, "owner live view: driver " + lv.driver.name + ", pos " + lv.position.slice(1, 3));
const rp2 = await call(`/trips/${trip2.id}`, null, s2);
const le = rp2.link_events; ok(le.length >= 2 && le[0].kind === "lost" && le[0].lat && le.find(e => e.kind === "back").minutes === 20, `link events: ${le.map(e => e.kind + (e.minutes ? "(" + e.minutes + "m)" : "")).join(", ")}; offline ${rp2.summary[0].offline_minutes} min`);
await call(`/trips/${trip2.id}/end`, {}, s2);
const after = await call("/driver/gps", { points: g2 }, D); ok(after.error, "driver blocked after trip end: " + after.error);
ok((await call("/driver/join", { code: dc.code })).error, "old code dead after end");
ok((await call("/app/latest?platform=driver_android")).latest === JSON.parse(fs.readFileSync("site/releases.json")).driver_android.version, "driver release channel");
// ---------- website = simulation: owner sign-in only from the apps ----------
const web = await (await fetch(B + "/auth/request", { method: "POST", headers: { "content-type": "application/json", "x-bt-client": "web/2.1.0" }, body: JSON.stringify({ email: "x@test.in" }) })).json();
ok(web.app_only, "website sign-in refused: " + web.error.slice(0, 50));
const none = await (await fetch(B + "/auth/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "x@test.in" }) })).json();
ok(none.app_only, "sign-in without app header refused");
// ---------- admin invites ----------
const iv = await call("/admin/invites", { email: "newfarmer@test.in", name: "Neha Shah", kind: "app", kit: true, slots: 3, message: "Welcome to the trial" }, adm);
ok(iv.invite && /^BT-/.test(iv.kit_code) && mail().at(-1).subject === "You're invited to BerryTwin" && mail().at(-1).htmlContent.includes(iv.kit_code), "app invite emailed with kit " + iv.kit_code);
const ia = await call("/admin/invites", { email: "helper@test.in", kind: "both" }, adm);
ok(ia.invite && (await call("/admin/admins", null, adm)).admins.some(a => a.email === "helper@test.in") && mail().at(-1).htmlContent.includes("/admin/"), "admin invite adds admin + emails portal link");
ok((await call("/admin/invites", null, adm)).invites.length === 2, "invite list");
ok((await call("/admin/invites/resend", { id: iv.invite.id }, adm)).invite.sends === 2, "invite resend");
await call("/admin/auth/request", { email: "helper@test.in" }); ok(mail().at(-1).subject.includes("admin"), "invited admin can get an admin code");
await call("/auth/request", { email: "newfarmer@test.in" });
const nf = (await call("/auth/verify", { email: "newfarmer@test.in", code: code() })).session;
ok((await call("/kit/activate", { code: iv.kit_code }, nf)).slots === 3, "invited user activates the emailed kit (3 slots)");
// ---------- Wi-Fi pairing code (iPhone) + firmware over Wi-Fi ----------
ok((await call("/devices/claim", { id: "ddeeff001122", token: "w".repeat(40), code: "482913", fw: "2.1.0", hw: "bt-c3" })).ok, "berry registers a Wi-Fi pairing code");
ok((await call("/devices/pair-code", { code: "000000" }, nf)).error, "wrong pairing code refused");
const pcd = await call("/devices/pair-code", { code: "482913", name: "Door side" }, nf);
ok(pcd.device?.id === "ddeeff001122" && pcd.device.name === "Door side", "paired with the 6-digit code");
ok((await call("/devices/pair-code", { code: "482913" }, nf)).error, "pairing code is single-use");
const okIngest = await call("/ingest", { fw: "2.1.0", rows: [[Math.floor(Date.now() / 1000), 0.2, 6, 5, null, 0]] }, "w".repeat(40), { "x-device-id": "ddeeff001122" });
ok(okIngest.accepted === 1 && !okIngest.ota, "code-paired berry uploads with its own token");
const ow = await call("/devices/ddeeff001122/ota-wifi", {}, nf); ok(ow.device?.fw_pending?.version === "2.2.0", "Wi-Fi update requested: " + ow.note);
const ing2 = await call("/ingest", { fw: "2.1.0", rows: [] }, "w".repeat(40), { "x-device-id": "ddeeff001122" });
ok(ing2.ota && ing2.ota.version === "2.2.0" && ing2.ota.sha256.length === 64 && ing2.ota.url.endsWith(".bin"), "berry is told to fetch " + ing2.ota?.url);
const ing3 = await call("/ingest", { fw: "2.2.0", rows: [] }, "w".repeat(40), { "x-device-id": "ddeeff001122" });
ok(!ing3.ota && (await call("/devices/ddeeff001122", null, nf)).device.fw_pending === null, "pending update cleared once the berry runs 2.2.0");
ok((await call("/devices/ddeeff001122/ota-wifi", {}, nf)).error, "no update offered when already current");
