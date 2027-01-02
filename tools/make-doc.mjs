/* Turns a Markdown file into a BerryTwin (red and white) or FeedGuard (green and white) PDF (docs/template/brand-doc.css).
   node tools/make-doc.mjs <file.md> [--brand berrytwin|feedguard] [--title "..."] [--kicker "..."] [--out file.pdf]
   Needs: python3 with the "markdown" package, and Playwright's Chromium.
   The first "# Heading" becomes the cover title; every page gets the company footer and page numbers. */
import fs from "fs"; import path from "path"; import { execFileSync } from "child_process"; import { fileURLToPath } from "url";
const args = process.argv.slice(2), opt = k => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : null; };
const src = args.find(a => a.endsWith(".md")); if (!src) { console.error("usage: make-doc.mjs file.md [--brand b] [--out f.pdf]"); process.exit(1); }
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const brand = opt("brand") || "berrytwin", out = opt("out") || src.replace(/\.md$/, ".pdf");
const LOGO = { berrytwin: "site/assets/logo-horizontal.svg", feedguard: "docs/template/feedguard-wordmark.svg" }[brand];
const logo = opt("logo") || (LOGO && path.join(root, LOGO));
let md = fs.readFileSync(src, "utf8"), title = opt("title");
const m = md.match(/^# (.+)\n/m); if (m) { title = title || m[1]; md = md.replace(m[0], ""); }
const body = execFileSync("python3", ["-c", "import markdown,sys;print(markdown.markdown(sys.stdin.read(),extensions=['tables','sane_lists','md_in_html']))"], { input: md }).toString();
const css = fs.readFileSync(path.join(root, "docs/template/brand-doc.css"), "utf8");
const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const img = logo && fs.existsSync(logo) ? `<img src="data:image/${logo.endsWith(".svg") ? "svg+xml" : "png"};base64,${fs.readFileSync(logo).toString("base64")}" alt="">` : "";
const html = `<!doctype html><html data-brand="${brand}"><head><meta charset="utf-8"><style>${css}</style></head><body>
<header class="cover">${img}<p class="kicker">${esc(opt("kicker") || (brand === "feedguard" ? "FeedGuard" : "BerryTwin"))}</p><h1>${esc(title || path.basename(src, ".md"))}</h1>
<p class="meta">KhetLabs · Anand Niketan Satellite, Ahmedabad · ${date}</p></header>${body}</body></html>`;
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const pg = await br.newPage();
await pg.setContent(html, { waitUntil: "load" });
const foot = `<div style="width:100%;font:7.5pt Inter,Arial,sans-serif;color:${brand === "feedguard" ? "#56675d" : "#6b5a5e"};padding:0 18mm;display:flex;justify-content:space-between"><span>${esc(title || "")} · KhetLabs</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
await pg.pdf({ path: out, format: "A4", printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: foot, margin: { top: "18mm", bottom: "18mm", left: "18mm", right: "18mm" } });
await br.close(); console.log("wrote", out);
