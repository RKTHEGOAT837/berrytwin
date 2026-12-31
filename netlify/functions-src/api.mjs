/* BerryTwin API loader — the only file that needs a Netlify deploy.

   The server code itself (core.mjs) is published with the website on GitHub Pages
   (site/server/, built by .github/workflows/pages.yml on every push). This loader
   fetches the newest published copy, checks it against its manifest, and runs it, so
   server changes go live with a git push and cost no Netlify credits.

   Safety nets, in order:
   1. the newest copy from GitHub Pages (checked at most once a minute per instance);
   2. the last good copy, kept in Netlify Blobs (sys/code), if GitHub Pages is unreachable;
   3. the copy built into this deploy (./core.mjs).
   Set the environment variable BT_REMOTE_CODE=off in Netlify to always use 3. */
import * as blobs from "@netlify/blobs";
import * as builtIn from "./core.mjs";

globalThis.__btBlobs = blobs;
const env = k => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k];
const BASE = env("BT_CODE_URL") || "https://rkthegoat837.github.io/berrytwin/server/";
const CHECK_MS = 60_000;
let cur = { id: "built-in", mod: builtIn }, checked = 0, loading = null;

const sha256 = async t => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))).toString("hex");
async function compile(code, id) {
  const mod = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
  if (typeof mod.default !== "function" || mod.LOADER_COMPAT !== 1) throw new Error("not a compatible server bundle");
  return { id, mod };
}
async function getText(url, ms) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal, cache: "no-store" }); if (!r.ok) throw new Error(url + " " + r.status); return await r.text(); }
  finally { clearTimeout(tm); }
}
async function refresh() {
  if (env("BT_REMOTE_CODE") === "off") return;
  const store = blobs.getStore({ name: "berrytwin", consistency: "strong" });
  try {
    const man = JSON.parse(await getText(BASE + "manifest.json?t=" + Date.now(), 2500));
    if (!man.sha256 || man.sha256 === cur.id) return;
    const code = await getText(BASE + man.file, 6000);
    if (await sha256(code) !== man.sha256) throw new Error("server bundle checksum mismatch");
    cur = await compile(code, man.sha256);
    globalThis.__btCode = (man.commit || man.sha256.slice(0, 7)) + " from GitHub";
    try { const saved = await store.get("sys/code", { type: "json" }); if (saved?.sha256 !== man.sha256) await store.setJSON("sys/code", { sha256: man.sha256, commit: man.commit, code, at: Date.now() }); } catch {}
  } catch (e) {
    console.log("code refresh:", e.message);
    if (cur.mod === builtIn) {           // cold start and GitHub unreachable: use the last good copy
      try {
        const saved = await store.get("sys/code", { type: "json" });
        if (saved?.code && await sha256(saved.code) === saved.sha256) { cur = await compile(saved.code, saved.sha256); globalThis.__btCode = (saved.commit || saved.sha256.slice(0, 7)) + " (saved copy)"; }
      } catch (e2) { console.log("saved code:", e2.message); }
    }
  }
}
export default async (req, context) => {
  if (Date.now() - checked > CHECK_MS) { checked = Date.now(); loading = refresh().finally(() => { loading = null; }); }
  if (loading && cur.mod === builtIn) await loading;     // first request of a cold instance waits for the fresh code
  return cur.mod.default(req, context);
};
export const config = { path: "/api/*" };
