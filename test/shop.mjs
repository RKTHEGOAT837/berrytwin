// Shop: order from the page, admin confirms, "Paid" emails a kit code that activates in the app.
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
const br = await chromium.launch(); const errs = [];
const pg = await br.newPage({ viewport: { width: 1280, height: 900 } }); pg.on("pageerror", e => errs.push(String(e)));
await pg.goto("http://localhost:8888/pages/shop/"); await pg.waitForTimeout(1500);
ok((await pg.$$(".kit")).length === 3, "shop shows 3 kits");
await pg.click('[data-add="farm"]'); await pg.click('[data-d="1"][data-id="farm"]'); await pg.click('[data-add="starter"]');
const tot = await pg.textContent("#sum .tot"); ok(tot.includes("43,997"), "cart total " + tot.trim());
await pg.click("#o-go"); await pg.waitForTimeout(300);
ok(!(await pg.$("#o-err.hide")), "empty form is refused: " + (await pg.textContent("#o-err")));
for (const [k, v] of Object.entries({ "#o-name": "Kavya Shah", "#o-org": "Shah Farms", "#o-email": "kavya@test.in", "#o-phone": "98250 12345", "#o-addr": "12 Market Yard", "#o-city": "Mahabaleshwar", "#o-state": "Maharashtra", "#o-pin": "412806" })) await pg.fill(k, v);
await pg.click("#o-go"); await pg.waitForTimeout(1500);
const done = await pg.textContent("#checkout"); const oid = (done.match(/BT[A-Z0-9]{6,}/) || [])[0];
ok(!!oid && done.includes("43,997"), "order placed: " + oid);
ok(mail().some(m => m.to?.includes?.("kavya@test.in") || JSON.stringify(m).includes("kavya@test.in")), "customer got a confirmation email");
await pg.screenshot({ path: "/tmp/shop-done.png" });
// status lookup
await pg.goto("http://localhost:8888/pages/shop/?order=" + oid); await pg.waitForTimeout(1200);
await pg.fill("#s-email", "kavya@test.in"); await pg.click("#sf button"); await pg.waitForTimeout(800);
ok((await pg.textContent("#sres")).includes("Order received"), "customer can check the order");
// admin
await call("/admin/auth/request", { email: "owner@test.in" });
const adm = (await call("/admin/auth/verify", { email: "owner@test.in", code: code() })).session;
const ol = await call("/admin/orders", null, adm); ok(ol.orders?.[0]?.id === oid && ol.orders[0].items.length === 2, "admin sees the order");
await call("/admin/orders/update", { id: oid, status: "confirmed", public_note: "Pay ₹43,997 to UPI berrytwin@upi" }, adm);
const paid = await call("/admin/orders/update", { id: oid, status: "paid" }, adm);
ok(/^BT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(paid.kit_code || ""), "marking Paid creates a kit code " + paid.kit_code);
const kitMail = mail().filter(m => JSON.stringify(m).includes(paid.kit_code)); ok(kitMail.length >= 1, "kit code emailed to the customer");
const again = await call("/admin/orders/update", { id: oid, status: "shipped" }, adm); ok(!again.kit_code, "no second kit code on Shipped");
await call("/auth/request", { email: "kavya@test.in" });
const s = (await call("/auth/verify", { email: "kavya@test.in", code: code() })).session;
const act = await call("/kit/activate", { code: paid.kit_code }, s); ok(act.slots === 12, "kit code activates 12 berry slots (2×5 + 2)");
// products editor
const pr = await call("/admin/products", null, adm);
pr.products[0].price = 6999; pr.products[2].active = false;
await call("/admin/products", { products: pr.products }, adm);
const pub = await call("/shop/products"); ok(pub.products.length === 2 && pub.products[0].price === 6999, "admin price change and hiding show in the shop");
// admin UI
const ap = await br.newPage({ viewport: { width: 1280, height: 900 } }); ap.on("pageerror", e => errs.push("admin " + e));
await ap.addInitScript(([t]) => { sessionStorage.setItem("bt.admin", t); localStorage.setItem("bt.admin.walked", "1"); }, [adm]);
await ap.goto("http://localhost:8888/admin/#/orders"); await ap.waitForTimeout(1800);
ok((await ap.textContent("#view") || "").includes(oid), "admin Orders page lists it");
await ap.screenshot({ path: "/tmp/shop-admin.png" });
await ap.goto("http://localhost:8888/admin/#/products"); await ap.waitForTimeout(1500);
ok((await ap.$$("[data-i]")).length === 3, "admin Products editor shows 3 products");
ok(!errs.length, "no page errors " + errs.join(" | "));
await br.close();
