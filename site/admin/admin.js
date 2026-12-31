/* BerryTwin admin portal. Admin sessions are separate from app sessions, last 12 hours,
   and are only issued to addresses on the admin list (the owner is BERRYTWIN_SUPPORT_EMAIL). */
import { icon } from "/assets/icons.js";
const root = document.getElementById("root");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (s, el = document) => el.querySelector(s);
let session = sessionStorage.getItem("bt.admin"), whoami = null;
const toast = (m, ms = 3500) => { const t = document.createElement("div"); t.className = "toast"; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), ms); };
const fmt = t => t ? new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "–";
const ago = t => { if (!t) return "never"; const s = (Date.now() - t) / 1000; return s < 60 ? "now" : s < 3600 ? Math.round(s / 60) + "m" : s < 86400 ? Math.round(s / 3600) + "h" : Math.round(s / 86400) + "d"; };
async function api(path, body, opts = {}) {
  const h = { ...(opts.headers || {}) }; if (session) h.authorization = "Bearer " + session;
  let b = body; if (body && !(body instanceof ArrayBuffer)) { b = JSON.stringify(body); h["content-type"] = "application/json"; }
  const r = await fetch("/api" + path, { method: body ? "POST" : "GET", headers: h, body: b });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { session = null; sessionStorage.removeItem("bt.admin"); render(); throw new Error("Signed out"); }
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return j;
}
function busy(b, on, t) { if (!b) return; if (on) { b.dataset.t = b.innerHTML; b.disabled = true; b.innerHTML = `<span class="spin"></span> ${t || ""}`; } else { b.disabled = false; b.innerHTML = b.dataset.t; } }

function signIn() {
  root.innerHTML = `<div class="auth-wrap"><button class="theme-btn" data-theme-toggle type="button"></button><div class="auth-card card" style="padding:28px">
    <a class="brand" href="/"><img src="/assets/logo.svg" alt="">BerryTwin <span class="tag" style="margin-left:4px">Admin</span></a>
    <form id="f1" style="margin-top:20px"><h2>Admin sign-in</h2><p class="muted small">Only addresses on the admin list receive a code.</p>
      <div class="field"><label>Email</label><input id="em" type="email" required autocomplete="email"></div><button class="btn" style="width:100%">Email me a code</button></form>
    <form id="f2" class="hide" style="margin-top:20px"><h2>Enter the code</h2><div class="field"><input id="cd" class="code-input" inputmode="numeric" maxlength="6" required></div><button class="btn" style="width:100%">Sign in</button></form>
    <div id="err" class="notice hide" style="margin-top:12px"></div></div></div>`;
  const err = m => { $("#err").textContent = m; $("#err").classList.toggle("hide", !m); };
  $("#f1").onsubmit = async e => { e.preventDefault(); err(""); const b = $("#f1 button"); busy(b, true);
    try { await api("/admin/auth/request", { email: $("#em").value.trim() }); $("#f1").classList.add("hide"); $("#f2").classList.remove("hide"); $("#cd").focus(); } catch (x) { err(x.message); } busy(b, false); };
  $("#f2").onsubmit = async e => { e.preventDefault(); err(""); const b = $("#f2 button"); busy(b, true);
    try { const j = await api("/admin/auth/verify", { email: $("#em").value.trim(), code: $("#cd").value }); session = j.session; sessionStorage.setItem("bt.admin", session); location.hash = "#/"; render(); } catch (x) { err(x.message); busy(b, false); } };
}

const NAV = [["#/", "gauge", "Overview"], ["#/users", "users", "Users"], ["#/berries", "cpu", "Berries"], ["#/kits", "key", "Kit codes"], ["#/firmware", "package", "Firmware OTA"],
             ["#/releases", "upload", "App releases"], ["#/email", "mail", "Email"], ["#/invite", "send", "Invite"], ["#/tickets", "message", "Support"], ["#/audit", "list", "Audit log"], ["#/admins", "shield", "Admins"]];
function shell(title, inner, actions = "") {
  const h = location.hash || "#/";
  root.innerHTML = `<div class="shell"><aside class="side scroll"><a class="brand" href="#/"><img src="/assets/logo.svg" alt="">BerryTwin<span class="adm">Admin</span></a>
    ${NAV.map(([href, ic, l]) => `<a class="nl ${h === href ? "on" : ""}" href="${href}"><span class="ic">${icon(ic, 17)}</span>${l}</a>`).join("")}
    <div class="sp" style="flex:1"></div><div class="foot hide-m">${esc(whoami?.email)} · ${esc(whoami?.role)}<br><a href="#" id="so">Sign out</a> · <a href="/app/">App</a></div></aside>
    <main class="main"><div class="topbar"><h1>${title}</h1>${actions}<button class="theme-btn" data-theme-toggle type="button"></button></div><div class="content"><div id="view">${inner}</div></div></main></div>`;
  const so = $("#so"); if (so) so.onclick = async e => { e.preventDefault(); try { await api("/admin/signout", {}); } catch {} session = null; sessionStorage.removeItem("bt.admin"); render(); };
}
const spin = `<div class="empty"><span class="spin"></span></div>`;

async function overview() {
  shell("Overview", spin);
  const s = await api("/admin/status");
  $("#view").innerHTML = `
    ${!s.mailer.configured ? `<div class="notice warn" style="margin-bottom:16px">${icon("alert-triangle", 15)}Email is not configured: set <code>BREVO_API_KEY</code> and <code>BREVO_SENDER_EMAIL</code> in Netlify → Project configuration → Environment variables, then redeploy. Sign-in codes cannot be sent until then.</div>` : ""}
    <div class="grid g4" style="margin-bottom:16px">
      <div class="card"><div class="stat-l">${icon("users", 15)}Users</div><div class="kpi">${s.users}</div></div>
      <div class="card"><div class="stat-l">${icon("cpu", 15)}Berries paired</div><div class="kpi">${s.paired}<small> / ${s.berries}</small></div></div>
      <div class="card"><div class="stat-l">${icon("activity", 15)}Online (15 min)</div><div class="kpi">${s.online}</div></div>
      <div class="card"><div class="stat-l">${icon("truck", 15)}Trips</div><div class="kpi">${s.trips}</div></div>
      <div class="card"><div class="stat-l">${icon("message", 15)}Open tickets</div><div class="kpi" style="color:${s.tickets_open ? "var(--bad)" : "inherit"}">${s.tickets_open}</div></div>
      <div class="card"><div class="stat-l">${icon("mail", 15)}Emails sent</div><div class="kpi">${s.mails_sent}</div></div>
      <div class="card"><div class="stat-l">${icon("package", 15)}Firmware (stable)</div><div class="kpi">${esc(s.firmware?.version || "–")}</div></div>
      <div class="card"><div class="stat-l">${icon("terminal", 15)}API</div><div class="kpi">${esc(s.version)}</div></div></div>
    <div class="grid g2"><div class="card" style="padding:0;overflow-x:auto"><h3 style="padding:16px 14px 6px">App versions</h3><table class="t"><tr><th>Platform</th><th>Latest</th><th>Minimum</th></tr>
      ${["desktop", "mac", "android", "ios", "driver_android", "driver_ios", "web"].map(p => `<tr><td class="mono">${p}</td><td>${esc(s.releases[p]?.version)}</td><td>${esc(s.releases[p]?.min || "–")}</td></tr>`).join("")}</table></div>
    <div class="card"><h3>Mail</h3><div class="kv small"><b>Brevo key + sender</b><span>${s.mailer.configured ? `<span class="pill ok">Set</span>` : `<span class="pill bad">Missing</span>`}</span><b>Support inbox</b><span>${s.mailer.support_set ? `<span class="pill ok">Set</span>` : `<span class="pill bad">BERRYTWIN_SUPPORT_EMAIL missing</span>`}</span></div>
      <a class="btn ghost sm" href="#/email" style="margin-top:12px">Run the mail check</a></div></div>`;
}

async function users() {
  shell("Users", spin);
  const j = await api("/admin/users");
  $("#view").innerHTML = `<input id="q" type="search" placeholder="Search email, name, organisation…" style="margin-bottom:14px;max-width:380px">
    <div class="card" style="padding:0;overflow-x:auto"><table class="t" id="ut"><tr><th>User</th><th>Role</th><th>Kits</th><th>Berries</th><th>Last seen</th><th>Client</th><th></th></tr>
    ${j.users.map(u => `<tr data-s="${esc((u.email + " " + u.name + " " + u.org).toLowerCase())}"><td><b>${esc(u.name || "–")}</b><div class="tiny muted">${esc(u.email)} · ${esc(u.org)}</div></td><td class="small">${esc(u.role)}</td>
      <td>${u.kits.length}</td><td>${u.berries}</td><td class="small">${ago(u.last_seen)}</td><td class="tiny muted">${esc(u.last_client || "")}</td>
      <td style="text-align:right"><button class="btn ${u.revoked ? "ghost" : "danger"} sm" data-e="${esc(u.email)}" data-r="${u.revoked ? 1 : 0}">${u.revoked ? "Restore" : "Suspend"}</button></td></tr>`).join("")}</table></div>`;
  $("#q").oninput = e => { const q = e.target.value.toLowerCase(); document.querySelectorAll("#ut tr[data-s]").forEach(r => r.style.display = r.dataset.s.includes(q) ? "" : "none"); };
  $("#ut").onclick = async e => { const b = e.target.closest("button[data-e]"); if (!b) return;
    if (!confirm((b.dataset.r === "1" ? "Restore " : "Suspend and sign out ") + b.dataset.e + "?")) return;
    await api("/admin/users/revoke", { email: b.dataset.e, restore: b.dataset.r === "1" }); users(); };
}

async function berries() {
  shell("Berries", spin);
  const j = await api("/admin/devices");
  $("#view").innerHTML = `<div class="card" style="padding:0;overflow-x:auto"><table class="t"><tr><th>Berry</th><th>Owner</th><th>Firmware</th><th>Battery</th><th>Last seen</th><th>Readings</th><th></th></tr>
    ${j.devices.map(d => `<tr><td><span class="dot ${d.online ? "on" : ""}" style="margin-right:6px"></span><b>${esc(d.name)}</b><div class="tiny muted mono">${d.id.toUpperCase()}</div></td><td class="small">${esc(d.owner || "— free —")}</td>
      <td class="small">${esc(d.fw)} <span class="tiny muted">${d.channel}</span></td><td>${d.battery ?? "–"}${d.battery != null ? "%" : ""}</td><td class="small">${ago(d.last_seen)}</td><td>${d.rows}</td>
      <td>${d.owner ? `<button class="btn danger sm" data-id="${d.id}">Release</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">No berries have been paired yet.</td></tr>`}</table></div>`;
  $("#view").onclick = async e => { const b = e.target.closest("button[data-id]"); if (!b) return; if (!confirm("Remove this berry from its owner so it can be paired again?")) return; await api("/admin/devices/release", { id: b.dataset.id }); berries(); };
}

async function kits() {
  shell("Kit codes", spin, `<button class="btn" id="mk">${icon("plus", 15)}Generate codes</button>`);
  const j = await api("/admin/kits");
  $("#view").innerHTML = `<p class="muted small">Each kit box carries one activation code. Only a SHA-256 of each code is stored, so codes are shown once when generated.</p>
    <div class="card" style="padding:0;overflow-x:auto"><table class="t"><tr><th>Label</th><th>Slots</th><th>Activated by</th><th>Created</th><th>Status</th><th></th></tr>
    ${j.kits.map(k => `<tr><td>${esc(k.label)}<div class="tiny muted mono">${k.hash}</div></td><td>${k.slots}</td><td class="small">${esc(k.owner || "–")}${k.activated ? `<div class="tiny muted">${fmt(k.activated)}</div>` : ""}</td>
      <td class="small">${fmt(k.created)}</td><td>${k.revoked ? `<span class="pill bad">revoked</span>` : k.owner ? `<span class="pill ok">active</span>` : `<span class="pill">unused</span>`}</td>
      <td><button class="btn ghost sm" data-h="${k.hash}" data-r="${k.revoked ? 1 : 0}">${k.revoked ? "Restore" : "Revoke"}</button></td></tr>`).join("") || `<tr><td colspan="6" class="muted">No codes yet.</td></tr>`}</table></div>`;
  $("#view").onclick = async e => { const b = e.target.closest("button[data-h]"); if (!b) return; await api("/admin/kits/revoke", { hash: b.dataset.h, restore: b.dataset.r === "1" }); kits(); };
  $("#mk").onclick = () => {
    const bg = document.createElement("div"); bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal"><h2>Generate kit codes</h2><div class="grid g3"><div class="field"><label>How many</label><input id="n" type="number" value="5" min="1" max="200"></div>
      <div class="field"><label>Berries per kit</label><input id="sl" type="number" value="2" min="1" max="20"></div><div class="field"><label>Batch label</label><input id="lb" placeholder="Pilot Jan 2027"></div></div>
      <div id="out"></div><div class="row" style="justify-content:flex-end"><button class="btn ghost" id="cl">Close</button><button class="btn" id="go">Generate</button></div></div>`;
    document.body.appendChild(bg);
    $("#cl", bg).onclick = () => { bg.remove(); kits(); };
    $("#go", bg).onclick = async e => { busy(e.target, true);
      try { const r = await api("/admin/kits", { count: +$("#n", bg).value, slots: +$("#sl", bg).value, label: $("#lb", bg).value });
        $("#out", bg).innerHTML = `<div class="notice warn" style="margin-bottom:10px">Save these now — they will not be shown again.</div><textarea rows="8" class="mono" readonly>${r.codes.join("\n")}</textarea>
          <button class="btn ghost sm" id="dl" style="margin:8px 0">${icon("download", 14)}Download CSV</button>`;
        $("#dl", bg).onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["code\n" + r.codes.join("\n")], { type: "text/csv" })); a.download = "berrytwin-kit-codes.csv"; a.click(); };
        e.target.remove(); } catch (x) { toast(x.message); busy(e.target, false); } };
  };
}

async function firmware() {
  shell("Firmware OTA", spin);
  const j = await api("/admin/firmware");
  $("#view").innerHTML = `<div class="grid g2" style="align-items:start">
    <form class="card" id="up"><h3>Publish new berry firmware</h3><p class="muted small">Upload the compiled app image (<code>BerryTwin.ino.bin</code>, starts with 0xE9). Every owner's app offers it and installs it on their berries over Bluetooth, after checking its SHA-256. Never reuse a version number.</p>
      <div class="grid g2"><div class="field"><label>Version</label><input name="version" placeholder="2.0.1" required pattern="\\d+\\.\\d+\\.\\d+"></div><div class="field"><label>Channel</label><select name="channel"><option value="beta">Beta first</option><option value="stable">Stable (everyone)</option></select></div></div>
      <div class="field"><label>Release notes</label><textarea name="notes" rows="2" placeholder="What changed, in plain words"></textarea></div>
      <div class="field"><label>Firmware file (.bin)</label><input type="file" name="bin" accept=".bin" required></div>
      <div id="upst" class="small" style="margin-bottom:8px"></div><button class="btn">Upload and publish</button></form>
    <div class="card" style="padding:0;overflow-x:auto"><h3 style="padding:16px 16px 0">Releases</h3><table class="t"><tr><th>Version</th><th>Channel</th><th>Size</th><th>Published</th><th></th></tr>
      ${j.firmware.map(f => `<tr style="${f.withdrawn ? "opacity:.5" : ""}"><td><b>${esc(f.version)}</b><div class="tiny muted">${esc(f.notes || "")}</div><div class="tiny muted mono">${f.sha256.slice(0, 16)}…</div></td>
        <td>${f.static ? `<span class="pill">built-in</span>` : `<select data-v="${esc(f.version)}" class="ch" style="width:auto;padding:5px"><option ${f.channel === "beta" ? "selected" : ""}>beta</option><option ${f.channel === "stable" ? "selected" : ""}>stable</option></select>`}</td>
        <td class="small">${(f.size / 1024).toFixed(0)} KB</td><td class="small">${fmt(f.published)}</td>
        <td>${f.static ? "" : `<button class="btn ghost sm" data-w="${esc(f.version)}" data-x="${f.withdrawn ? 0 : 1}">${f.withdrawn ? "Restore" : "Withdraw"}</button>`}</td></tr>`).join("")}</table></div></div>`;
  $("#up").onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(e.target), f = fd.get("bin"), b = $("#up button"); busy(b, true, "Uploading…");
    try { const buf = await f.arrayBuffer();
      const q = new URLSearchParams({ version: fd.get("version"), channel: fd.get("channel"), notes: fd.get("notes") });
      const r = await api("/admin/firmware/upload?" + q, buf, { headers: { "content-type": "application/octet-stream" } });
      toast(`Published ${r.version} (${(r.size / 1024).toFixed(0)} KB)`); firmware(); } catch (x) { $("#upst").textContent = "Error: " + x.message; busy(b, false); }
  };
  $("#view").addEventListener("change", async e => { if (e.target.classList.contains("ch")) { await api("/admin/firmware/edit", { version: e.target.dataset.v, channel: e.target.value }); toast("Channel changed"); } });
  $("#view").addEventListener("click", async e => { const b = e.target.closest("button[data-w]"); if (!b) return; await api("/admin/firmware/edit", { version: b.dataset.w, withdrawn: b.dataset.x === "1" }); firmware(); });
}

async function releases() {
  shell("App releases", spin);
  const s = await api("/admin/status"); const r = s.releases;
  const blk = (p, label, hint) => `<div class="card"><h3 class="row" style="gap:8px">${icon({ desktop: "monitor", mac: "laptop", android: "smartphone", ios: "smartphone", driver_android: "truck", driver_ios: "truck", web: "globe" }[p], 16)}${label}</h3><p class="muted small">${hint}</p><div class="grid g2"><div class="field"><label>Latest version</label><input data-p="${p}" data-f="version" value="${esc(r[p]?.version || "")}"></div>
    <div class="field"><label>Minimum allowed</label><input data-p="${p}" data-f="min" value="${esc(r[p]?.min || "")}"></div></div>
    ${p !== "web" ? `<div class="field"><label>Download URL</label><input data-p="${p}" data-f="url" value="${esc(r[p]?.url || "")}" placeholder="https://github.com/…/releases/download/…"></div>` : ""}
    ${["desktop", "mac", "android", "driver_android"].includes(p) ? `<div class="field"><label>SHA-256 of the file</label><input class="mono" data-p="${p}" data-f="sha256" value="${esc(r[p]?.sha256 || "")}"></div>` : ""}
    <div class="field"><label>Release notes</label><input data-p="${p}" data-f="notes" value="${esc(r[p]?.notes || "")}"></div></div>`;
  $("#view").innerHTML = `<p class="muted small">Apps check this on start and every 30 minutes. Below <b>Minimum allowed</b> the app shows a full-screen "Update required" page. The Windows app downloads the installer, checks its SHA-256 and installs it; the phone apps also get JavaScript updates through Expo (EAS Update) and UI updates from each website deploy.</p>
    <div class="card" style="margin-bottom:16px"><h3 class="row" style="gap:8px">${icon("megaphone", 16)}In-app notice</h3><div class="row" style="flex-wrap:nowrap"><input id="nt" value="${esc(r.notice?.text || "")}" placeholder="Shown at the top of every app — leave empty for none"><select id="nl" style="width:auto"><option value="info">Info</option><option value="warn" ${r.notice?.level === "warn" ? "selected" : ""}>Warning</option><option value="bad" ${r.notice?.level === "bad" ? "selected" : ""}>Urgent</option></select></div></div>
    <div class="grid g2">${blk("desktop", "Windows app", "BerryTwin-Setup-x.y.z.exe")}${blk("mac", "Mac app", "BerryTwin-x.y.z.dmg")}${blk("android", "Owner app · Android", "APK for direct install (Play Store builds update through the store)")}${blk("ios", "Owner app · iPhone", "Home Screen web app — normally /iphone/")}${blk("driver_android", "Driver app · Android", "BerryTwin Driver APK")}${blk("driver_ios", "Driver app · iPhone", "Home Screen web app — normally /iphone/driver/")}${blk("web", "Web app", "Updates with every deploy; raise the minimum to force a reload")}</div>
    <button class="btn lg" id="sv" style="margin-top:16px">Save releases</button>`;
  $("#sv").onclick = async e => { const body = { notice: { text: $("#nt").value, level: $("#nl").value } };
    document.querySelectorAll("[data-p]").forEach(i => { (body[i.dataset.p] ||= {})[i.dataset.f] = i.value.trim(); });
    busy(e.target, true); try { await api("/admin/releases", body); toast("Saved — apps will see it within 30 minutes"); } catch (x) { toast(x.message); } busy(e.target, false); };
}

async function email() {
  shell("Email", `<div class="grid g2" style="align-items:start">
    <div class="card"><h3>Mail check</h3><p class="muted small">Asks Brevo whether the key works and the sender is verified. "Send test" emails you.</p>
      <div class="row"><button class="btn ghost" id="mc">Check</button><button class="btn" id="mt">Check + send test</button></div><div id="mo" class="small" style="margin-top:12px"></div>
      <details class="small muted" style="margin-top:14px"><summary>Codes not arriving?</summary><ol><li>Brevo → Senders: the sender address must be verified (green).</li><li>Brevo → Security → Authorised IPs: turn the restriction off — Netlify has no fixed IP, so Brevo silently blocks it.</li><li>New Brevo accounts must be activated for transactional email (Brevo support).</li><li>Check spam; add the sender to contacts.</li></ol></details></div>
    <form class="card" id="bc"><h3>Email all users</h3><p class="muted small">Sends one email per user from the BerryTwin sender. Try "Send to me only" first.</p>
      <div class="field"><label>Subject</label><input name="subject" required></div><div class="field"><label>Message</label><textarea name="text" rows="7" required></textarea></div>
      <div class="row"><button class="btn ghost" name="test" value="1">Send to me only</button><button class="btn" name="all" value="1">Send to everyone</button></div><div id="bo" class="small" style="margin-top:10px"></div></form></div>`);
  const check = async (send, b) => { busy(b, true); try { const r = await api("/admin/mailcheck", { send });
    $("#mo").innerHTML = `<div class="kv"><b>Configured</b><span>${r.configured ? `<span class="pill ok">Yes</span>` : `<span class="pill bad">Set BREVO_API_KEY and BREVO_SENDER_EMAIL</span>`}</span>${r.account ? `<b>Brevo account</b><span>${r.account.ok ? `<span class="pill ok">${esc(r.account.plan || "OK")}</span>` : `<span class="pill bad">${esc(r.account.error)}</span>`}</span>` : ""}
      ${r.sender ? `<b>Sender</b><span>${r.sender.error ? `<span class="pill bad">${esc(r.sender.error)}</span>` : r.sender.found ? (r.sender.active ? `<span class="pill ok">Verified</span>` : `<span class="pill warn">Found but not active/verified</span>`) : `<span class="pill bad">Not found in Brevo senders</span>`}</span>` : ""}
      ${r.test ? `<b>Test email</b><span>${r.test.ok ? `<span class="pill ok">Sent to ${esc(r.test.to)}</span>` : `<span class="pill bad">${esc(r.test.error)}</span>`}</span>` : ""}</div>`; } catch (x) { $("#mo").textContent = "Error: " + x.message; } busy(b, false); };
  $("#mc").onclick = e => check(false, e.target); $("#mt").onclick = e => check(true, e.target);
  $("#bc").onsubmit = async e => { e.preventDefault(); const test = e.submitter?.name === "test"; const fd = new FormData(e.target);
    if (!test && !confirm("Send this email to every BerryTwin user?")) return; busy(e.submitter, true);
    try { const r = await api("/admin/broadcast", { subject: fd.get("subject"), text: fd.get("text"), test }); $("#bo").textContent = `Sent ${r.sent} of ${r.total}.` + (r.failed.length ? " Failed: " + r.failed.join("; ") : ""); } catch (x) { $("#bo").textContent = "Error: " + x.message; } busy(e.submitter, false); };
}


async function invite() {
  shell("Invite", spin);
  const j = await api("/admin/invites");
  $("#view").innerHTML = `<div class="grid g2" style="align-items:start">
    <form class="card" id="inv"><h3>Invite someone</h3><p class="muted small">They get an email with the right links. App users sign in with their email in the BerryTwin app; admins sign in at the admin portal.</p>
      <div class="grid g2" style="gap:10px"><div class="field"><label>Email</label><input name="email" type="email" required placeholder="name@example.com"></div><div class="field"><label>Name (optional)</label><input name="name"></div></div>
      <div class="field"><label>Invite to</label><select name="kind" id="kind"><option value="app">Use the BerryTwin app</option>${j.owner ? `<option value="admin">Help run the admin portal</option><option value="both">The app and the admin portal</option>` : ""}</select>
        ${j.owner ? "" : `<div class="tiny muted" style="margin-top:4px">Only the owner can invite administrators.</div>`}</div>
      <div id="kitrow"><label class="row" style="font-weight:500"><input type="checkbox" name="kit" style="width:auto"> Include a new kit activation code</label>
        <div class="field" style="margin-top:8px"><label>Berries on that kit</label><input name="slots" type="number" value="2" min="1" max="20" style="max-width:120px"></div></div>
      <div class="field"><label>Personal message (optional)</label><textarea name="message" rows="3" placeholder="e.g. Here's the app for our strawberry transport trial."></textarea></div>
      <button class="btn">Send invite</button><div id="io" class="small" style="margin-top:10px"></div></form>
    <div class="card" style="padding:0;overflow-x:auto"><h3 style="padding:16px 16px 0">Sent invites</h3><table class="t"><tr><th>Who</th><th>For</th><th>Sent</th><th></th></tr>
      ${j.invites.map(x => `<tr><td><b>${esc(x.name || "–")}</b><div class="tiny muted">${esc(x.email)}</div></td><td><span class="pill ${x.kind === "app" ? "" : "ok"}">${x.kind === "app" ? "app" : x.kind === "admin" ? "admin portal" : "app + admin"}</span>${x.kit ? `<div class="tiny muted mono">${esc(x.kit)}</div>` : ""}</td>
        <td class="small">${fmt(x.last || x.t)}${x.sends > 1 ? ` · ${x.sends}×` : ""}<div class="tiny muted">by ${esc(x.by)}</div></td>
        <td style="text-align:right;white-space:nowrap"><button class="btn ghost sm" data-rs="${x.id}">Resend</button> <button class="btn danger sm icon" data-dl="${x.id}" title="Remove" aria-label="Remove">${icon("x", 14)}</button></td></tr>`).join("") || `<tr><td colspan="4" class="muted small">No invites yet.</td></tr>`}</table></div></div>`;
  const kind = $("#kind"), kr = $("#kitrow"); kind.onchange = () => kr.classList.toggle("hide", kind.value === "admin");
  $("#inv").onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.kit = !!f.kit; const b = $("#inv button"); busy(b, true, "Sending…");
    try { const r = await api("/admin/invites", f);
      $("#io").innerHTML = `<span class="ok-t">${icon("check-circle", 15)}</span> Invite sent to <b>${esc(r.invite.email)}</b>.` + (r.kit_code ? ` Kit code (also in the email): <b class="mono">${esc(r.kit_code)}</b>` : "");
      toast("Invite sent"); setTimeout(invite, r.kit_code ? 6000 : 1200); } catch (x) { $("#io").textContent = "Error: " + x.message; } busy(b, false); };
  $("#view").addEventListener("click", async e => {
    const rs = e.target.closest("[data-rs]"), dl = e.target.closest("[data-dl]");
    if (rs) { busy(rs, true); try { await api("/admin/invites/resend", { id: rs.dataset.rs }); toast("Reminder sent"); invite(); } catch (x) { toast(x.message); busy(rs, false); } }
    if (dl && confirm("Remove this invite from the list? (Admin access, if any, stays — remove it under Admins.)")) { await api("/admin/invites/delete", { id: dl.dataset.dl }); invite(); }
  });
}

async function tickets() {
  shell("Support", spin);
  const j = await api("/admin/tickets");
  $("#view").innerHTML = j.tickets.map(t => `<div class="card" style="margin-bottom:12px"><div class="row"><b>${t.id}</b><span class="pill ${t.status === "open" ? "warn" : "ok"}">${t.status}</span><span class="grow small">${esc(t.topic)} · ${esc(t.name)} &lt;${esc(t.email)}&gt;</span><span class="small muted">${fmt(t.t)}</span></div>
    <div style="white-space:pre-wrap;margin:10px 0" class="small">${esc(t.message)}</div>${t.replies.map(r => `<div class="notice ok small" style="margin-bottom:6px"><b>${esc(r.by)}</b> · ${fmt(r.t)}<br>${esc(r.text)}</div>`).join("")}
    <div class="row" style="flex-wrap:nowrap"><textarea rows="2" data-id="${t.id}" placeholder="Reply by email…"></textarea><div class="grid" style="gap:6px"><button class="btn sm" data-send="${t.id}">Send</button><button class="btn ghost sm" data-close="${t.id}" data-s="${t.status === "open" ? "closed" : "open"}">${t.status === "open" ? "Close" : "Reopen"}</button></div></div></div>`).join("") || `<div class="card empty"><div class="big">${icon("inbox")}</div>No support messages yet.</div>`;
  $("#view").onclick = async e => { const s = e.target.closest("[data-send]"), c = e.target.closest("[data-close]");
    if (s) { const text = document.querySelector(`textarea[data-id="${s.dataset.send}"]`).value; if (!text.trim()) return; busy(s, true); try { await api("/admin/tickets/reply", { id: s.dataset.send, text, status: "closed" }); toast("Reply sent"); tickets(); } catch (x) { toast(x.message); busy(s, false); } }
    if (c) { await api("/admin/tickets/reply", { id: c.dataset.close, status: c.dataset.s }); tickets(); } };
}

async function audit() {
  shell("Audit log", spin);
  const j = await api("/admin/audit");
  $("#view").innerHTML = `<div class="card" style="padding:0;overflow-x:auto"><table class="t"><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr>${j.audit.map(a => `<tr><td class="small">${fmt(a.t)}</td><td class="small">${esc(a.who)}</td><td class="small"><b>${esc(a.action)}</b></td><td class="tiny muted mono">${esc(a.detail)}</td></tr>`).join("")}</table></div>`;
}

async function admins() {
  shell("Admins", spin);
  const j = await api("/admin/admins");
  $("#view").innerHTML = `<div class="card" style="max-width:640px"><p class="muted small">The owner (the support inbox set on the server) is always an admin and is the only one who can add or remove others.</p>
    ${j.admins.map(a => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line-2)"><span class="grow">${esc(a.email)}</span><span class="tiny muted">added ${fmt(a.added)}</span>${j.owner_is_you ? `<button class="btn danger sm" data-rm="${esc(a.email)}">Remove</button>` : ""}</div>`).join("") || `<p class="small muted">No other admins.</p>`}
    ${j.owner_is_you ? `<form id="add" class="row" style="margin-top:14px;flex-wrap:nowrap"><input name="email" type="email" placeholder="teammate@email.com" required><button class="btn">Add admin</button></form>` : ""}</div>`;
  const f = $("#add"); if (f) f.onsubmit = async e => { e.preventDefault(); await api("/admin/admins", { email: new FormData(f).get("email") }); admins(); };
  $("#view").onclick = async e => { const b = e.target.closest("[data-rm]"); if (b && confirm("Remove " + b.dataset.rm + "?")) { await api("/admin/admins", { email: b.dataset.rm, remove: true }); admins(); } };
}

const ROUTES = { "#/": overview, "#/users": users, "#/berries": berries, "#/kits": kits, "#/firmware": firmware, "#/releases": releases, "#/email": email, "#/invite": invite, "#/tickets": tickets, "#/audit": audit, "#/admins": admins };
async function render() {
  if (!session) return signIn();
  try { if (!whoami) whoami = await api("/admin/whoami"); await (ROUTES[location.hash || "#/"] || overview)(); }
  catch (e) { if (session) { const v = $("#view"); if (v) v.innerHTML = `<div class="notice">${icon("alert-triangle", 15)}${esc(e.message)}</div>`; } }
}
window.addEventListener("hashchange", render);
render();
