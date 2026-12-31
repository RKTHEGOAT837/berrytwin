// Local test server: static site + /api via the bundled function, fake Blobs + fake Brevo.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
const SITE = new URL("../site/", import.meta.url).pathname;
const blobs = new BlobsServer({ directory: "/tmp/bt-blobs", port: 9871, token: "tok" });
await blobs.start();
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: "http://localhost:9871", token: "tok", siteID: "site1", uncachedEdgeURL: "http://localhost:9871" })).toString("base64");
Object.assign(process.env, { BREVO_API_KEY: "test", BREVO_SENDER_EMAIL: "noreply@berrytwin.test", BERRYTWIN_SUPPORT_EMAIL: "owner@test.in" });
globalThis.MAIL = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  const s = String(u);
  if (s.startsWith("https://api.brevo.com")) {
    if (s.endsWith("/smtp/email")) { const b = JSON.parse(o.body); MAIL.push(b); fs.writeFileSync("/tmp/bt-mail.json", JSON.stringify(MAIL.slice(-20))); return new Response(JSON.stringify({ messageId: "m" + MAIL.length }), { status: 201 }); }
    if (s.endsWith("/account")) return new Response(JSON.stringify({ plan: [{ type: "free", credits: 300 }] }));
    if (s.endsWith("/senders")) return new Response(JSON.stringify({ senders: [{ email: "noreply@berrytwin.test", active: true }] }));
  }
  return realFetch(u, o);
};
const { default: handler } = await import("../netlify/functions/api.mjs");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".mjs": "text/javascript", ".bin": "application/octet-stream", ".webmanifest": "application/manifest+json" };
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://localhost:8888");
  if (u.pathname.startsWith("/api/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await handler(new Request(u, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks), redirect: "manual" }), { ip: "127.0.0.1" });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  let p = path.join(SITE, decodeURIComponent(u.pathname)); if (p.endsWith("/")) p += "index.html";
  if (!fs.existsSync(p)) { res.writeHead(404); res.end("nf"); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
}).listen(8888, () => console.log("ready"));
