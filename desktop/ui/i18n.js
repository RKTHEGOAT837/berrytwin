/* BerryTwin languages: a small runtime translator for the web apps (owner app, admin portal,
   desktop screens). The apps write their screens in English; this file swaps visible English
   text for the chosen language by exact match against a dictionary, and keeps doing so as the
   apps re-render (MutationObserver).

   - Dictionaries: /assets/i18n/<lang>.json — flat {"English": "translation"}. Keys may hold
     placeholders: {n0}, {n1}… match numbers, {x0}, {x1}… match any text (translated again on
     its own). Sentences with markup are keyed with numbered tags: "Hold <1>BOOT</1> for 2 s".
   - Never touched: <script>, <style>, <textarea>, <code>, <pre>, .mono, [data-no-tr] and
     everything inside them, and the values of inputs. Mark user content with data-no-tr.
   - Choice: localStorage "bt-lang", or ?lang=xx in the URL; default = browser language if
     supported, else English. Urdu sets dir="rtl" on <html>. <html lang> is always set.
   - API: window.btI18n = {lang, locale, langs, set(lang), t(str), name(code), ready}.
   - Pickers: any [data-lang-picker] element is painted — a <select> gets the 13 languages,
     anything else becomes a compact globe button that opens a menu. */
(function () {
  "use strict";
  var VERSION = "2.3.0-1";          // bump when the dictionaries change (cache key)
  var LANGS = [
    ["en", "English", "en-IN"], ["hi", "हिन्दी", "hi-IN"], ["bn", "বাংলা", "bn-IN"], ["mr", "मराठी", "mr-IN"],
    ["te", "తెలుగు", "te-IN"], ["ta", "தமிழ்", "ta-IN"], ["gu", "ગુજરાતી", "gu-IN"], ["ur", "اردو", "ur-IN"],
    ["kn", "ಕನ್ನಡ", "kn-IN"], ["or", "ଓଡ଼ିଆ", "or-IN"], ["ml", "മലയാളം", "ml-IN"], ["pa", "ਪੰਜਾਬੀ", "pa-IN"], ["as", "অসমীয়া", "as-IN"]
  ];
  var CODES = LANGS.map(function (l) { return l[0]; });
  var KEY = "bt-lang", root = document.documentElement;
  var FILE = location.protocol === "file:";
  // Desktop screens load from local files: newest dictionaries from the website, bundled copy as fallback.
  var REMOTE = "https://berrytwin.netlify.app/assets/i18n/";
  var BASE = FILE ? REMOTE : "/assets/i18n/";

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function pick() {
    var q = null; try { q = new URLSearchParams(location.search).get("lang"); } catch (e) {}
    if (q && CODES.indexOf(q) >= 0) { ls(KEY, q); return q; }
    var s = ls(KEY); if (s) s = String(s).replace(/^"+|"+$/g, "");   // plain code ("hi"); an old JSON-quoted value is tolerated
    if (s && CODES.indexOf(s) >= 0) { ls(KEY, s); return s; }
    var nav = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"]);
    for (var i = 0; i < nav.length; i++) { var p = String(nav[i] || "").toLowerCase().split("-")[0]; if (CODES.indexOf(p) >= 0) return p; }
    return "en";
  }
  var lang = pick();
  var info = LANGS[CODES.indexOf(lang)];
  root.setAttribute("lang", lang);
  if (lang === "ur") root.setAttribute("dir", "rtl"); else root.removeAttribute("dir");

  /* ---------- dictionary ---------- */
  var dict = null, pats = [];
  var COLLECT = !!window.__btI18nCollect, seen = COLLECT ? new Set() : null;
  var norm = function (s) { return String(s).replace(/\s+/g, " ").trim(); };
  var reEsc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  function build(d) {
    dict = d || {}; pats = [];
    for (var k in dict) {
      if (k.indexOf("{") < 0 || !/\{[nx]\d*\}/.test(k)) continue;
      var names = [], lit = 0;
      var src = k.split(/(\{[nx]\d*\})/).map(function (part) {
        var m = /^\{([nx])\d*\}$/.exec(part);
        if (m) { names.push(part); return m[1] === "n" ? "(-?\\d[\\d.,:]*)" : "(.+?)"; }
        lit += part.length; return reEsc(part);
      }).join("");
      pats.push({ re: new RegExp("^" + src + "$"), names: names, out: dict[k], lit: lit });
    }
    pats.sort(function (a, b) { return b.lit - a.lit; });
  }
  function t(s, depth) {
    if (s == null) return s;
    var k = norm(s);
    if (!k || !/\p{L}/u.test(k)) return s;
    if (seen) seen.add(k);
    if (!dict || lang === "en") return s;
    if (Object.prototype.hasOwnProperty.call(dict, k)) return dict[k];
    if ((depth || 0) > 2) return s;
    for (var i = 0; i < pats.length; i++) {
      var m = pats[i].re.exec(k); if (!m) continue;
      var out = pats[i].out;
      for (var j = 0; j < pats[i].names.length; j++) {
        var nm = pats[i].names[j], v = m[j + 1];
        if (nm.charAt(1) === "x") v = t(v, (depth || 0) + 1);
        out = out.split(nm).join(v);
      }
      return out;
    }
    return s;
  }
  function has(k) { return !!dict && (Object.prototype.hasOwnProperty.call(dict, k) || pats.some(function (p) { return p.re.test(k); })); }

  /* ---------- DOM ---------- */
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1, KBD: 1, SAMP: 1, svg: 1, SVG: 1, TEMPLATE: 1, CANVAS: 1, VIDEO: 1, WEBVIEW: 1, IFRAME: 1 };
  var INLINE = { B: 1, STRONG: 1, I: 1, EM: 1, A: 1, SPAN: 1, SMALL: 1, CODE: 1, KBD: 1, U: 1, MARK: 1, SUB: 1, SUP: 1, BR: 1, IMG: 1, svg: 1, SVG: 1, S: 1, ABBR: 1, INPUT: 1 };
  var ATTRS = ["placeholder", "title", "aria-label"];
  var outText = new WeakMap(), outAttr = new WeakMap();
  function skipEl(el) {
    if (SKIP[el.nodeName] || SKIP[el.tagName]) return true;
    if (el.hasAttribute("data-no-tr") || el.isContentEditable) return true;
    var c = el.classList; return !!(c && (c.contains("mono") || c.contains("leaflet-control-attribution")));
  }
  function letters(s) { return /\p{L}/u.test(s); }
  function doText(n) {
    var v = n.nodeValue; if (!v || !letters(v)) return;
    if (outText.get(n) === v) return;
    var r = t(v); if (r === v || r == null) return;
    var lead = /^\s*/.exec(v)[0], trail = /\s*$/.exec(v)[0];
    var nv = lead + r + trail; n.nodeValue = nv; outText.set(n, nv);
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a); if (!v || !letters(v)) continue;
      var o = outAttr.get(el); if (o && o[a] === v) continue;
      var r = t(v); if (r !== v) { el.setAttribute(a, r); (o || (outAttr.set(el, o = {}), o))[a] = r; }
    }
  }
  // An element whose content is a sentence with inline markup ("Hold <b>BOOT</b> for 2 s") is
  // translated as a whole, so word order can change. Icons at the start/end stay where they are.
  function meaningful(n) {
    if (n.nodeType === 3) return letters(n.nodeValue);
    if (n.nodeType !== 1) return false;
    if (n.hasAttribute("data-no-tr") || n.nodeName === "CODE" || n.nodeName === "KBD" || (n.classList && n.classList.contains("mono"))) return true;
    return letters(n.textContent || "");
  }
  function simple(el) { for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType !== 3) return false; return true; }
  function tryRich(el) {
    var kids = el.childNodes, n = kids.length; if (n < 2) return false;
    var hasText = 0, hasEl = false, i;
    for (i = 0; i < n; i++) {
      var c = kids[i];
      if (c.nodeType === 3) { if (letters(c.nodeValue)) hasText++; continue; }
      if (c.nodeType !== 1) continue;
      if (!INLINE[c.nodeName]) return false;
      if (meaningful(c)) hasEl = true;
    }
    if (!hasText || (!hasEl && hasText < 2)) return false;   // a sentence split by markup
    var a = 0, b = n - 1;
    while (a < n && !meaningful(kids[a])) a++;
    while (b > a && !meaningful(kids[b])) b--;
    var parts = [], els = [], key;
    for (i = a; i <= b; i++) {
      var k = kids[i];
      if (k.nodeType === 3) { parts.push(k.nodeValue); continue; }
      if (k.nodeType !== 1) continue;
      els.push(k); var id = els.length;
      if (meaningful(k) && simple(k) && !k.hasAttribute("data-no-tr") && !(k.classList && k.classList.contains("mono")) && k.nodeName !== "CODE" && k.nodeName !== "KBD") parts.push("<" + id + ">" + norm(k.textContent) + "</" + id + ">");
      else parts.push("<" + id + "/>");
    }
    key = norm(parts.join(""));
    if (seen) {       // harvesting: the sentence is the key, its pieces are not
      seen.add(key);
      els.forEach(function (e) { if (!e.hasAttribute("data-no-tr") && !simple(e)) walk(e); else doAttrs(e); });
      return true;
    }
    if (!dict || lang === "en" || !has(key)) return false;
    var tr = t(key); if (tr === key) return false;
    // rebuild: [leading kept nodes] translated parts [trailing kept nodes]
    var before = [], after = [];
    for (i = 0; i < a; i++) before.push(kids[i]);
    for (i = b + 1; i < n; i++) after.push(kids[i]);
    var frag = document.createDocumentFragment(), used = {}, re = /<(\d+)>([\s\S]*?)<\/\1>|<(\d+)\/>/g, last = 0, m;
    before.forEach(function (x) { frag.appendChild(x); });
    var lead = /^\s*/.exec(parts[0] || "")[0];
    if (before.length && lead) frag.appendChild(document.createTextNode(" "));
    while ((m = re.exec(tr))) {
      if (m.index > last) frag.appendChild(document.createTextNode(tr.slice(last, m.index)));
      var idx = +(m[1] || m[3]) - 1, e = els[idx];
      if (e && !used[idx]) { used[idx] = 1; if (m[1] && simple(e)) { e.textContent = m[2]; outText.set(e.firstChild, m[2]); } frag.appendChild(e); }
      last = re.lastIndex;
    }
    if (last < tr.length) frag.appendChild(document.createTextNode(tr.slice(last)));
    els.forEach(function (e, j) { if (!used[j]) frag.appendChild(e); });
    if (after.length) frag.appendChild(document.createTextNode(" "));
    after.forEach(function (x) { frag.appendChild(x); });
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(frag);
    for (var q = el.firstChild; q; q = q.nextSibling) if (q.nodeType === 3) outText.set(q, q.nodeValue);
    els.forEach(function (e) { if (!e.hasAttribute("data-no-tr") && !simple(e)) walk(e); else if (e.nodeType === 1) doAttrs(e); });
    return true;
  }
  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { var p = node.parentNode; if (p && p.nodeType === 1 && inSkip(p)) return; doText(node); return; }
    if (node.nodeType !== 1 || skipEl(node)) return;
    doAttrs(node);
    if (tryRich(node)) return;
    var c = node.firstChild;
    while (c) { var nx = c.nextSibling; walk(c); c = nx; }
  }
  function inSkip(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) if (skipEl(e)) return true;
    return false;
  }
  function translateTitle() { if (document.title) { var r = t(document.title); if (r !== document.title) document.title = r; } }
  var obs = null;
  function startObserver() {
    if (obs || !window.MutationObserver) return;
    obs = new MutationObserver(function (ms) {
      if ((!dict || lang === "en") && !seen) { paintPickers(); return; }
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === "childList") {
          var tg = m.target; if (tg.nodeType === 1 && inSkip(tg)) continue;
          // the app replaced the content of a sentence ("<b>name</b> reads in Hindi"): translate it as a whole
          if (tg.nodeType === 1 && tg !== document.body && tryRich(tg)) continue;
          // a new piece of a sentence: translate the sentence again as a whole if it now qualifies
          for (var j = 0; j < m.addedNodes.length; j++) { var a = m.addedNodes[j]; if (a.isConnected) walk(a); }
        } else if (m.type === "characterData") { var p = m.target.parentNode; if (p && !inSkip(p)) doText(m.target); }
        else if (m.type === "attributes") { if (m.target.isConnected && !inSkip(m.target)) doAttrs(m.target); }
      }
      obs.takeRecords();     // drop the records of our own changes
      paintPickers();
    });
    obs.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function applyAll() {
    if (!document.body) return;
    walk(document.body); translateTitle();
    if (obs) obs.takeRecords();
  }

  /* ---------- loading ---------- */
  var readyRes, ready = new Promise(function (r) { readyRes = r; });
  var hid = false;
  function hide() { if (lang === "en" || hid) return; hid = true; var s = document.createElement("style"); s.id = "bt-i18n-wait"; s.textContent = "body{visibility:hidden}"; (document.head || root).appendChild(s); setTimeout(show, 1500); }
  function show() { var s = document.getElementById("bt-i18n-wait"); if (s) s.remove(); }
  function got(d) {
    if (dict) return;
    build(d); readyRes();
    if (document.body) applyAll(); else document.addEventListener("DOMContentLoaded", applyAll);
    show();
  }
  function cacheKey(l) { return "bt-i18n:" + l; }
  function fetchJson(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); });
  }
  function load() {
    if (lang === "en") { build({}); readyRes(); return; }
    var c = null; try { c = JSON.parse(ls(cacheKey(lang)) || "null"); } catch (e) {}
    if (c && c.v === VERSION && c.d) got(c.d); else hide();
    var save = function (txt) {
      try { var d = JSON.parse(txt); ls(cacheKey(lang), JSON.stringify({ v: VERSION, d: d })); got(d); } catch (e) {}
    };
    var local = function () {
      // desktop: the copy bundled with the app (i18n/<lang>.js sets window.__btI18nBundled[lang])
      if (!FILE) { got(c && c.d || {}); return; }
      var s = document.createElement("script"); s.src = "i18n/" + lang + ".js";
      s.onload = function () { var b = window.__btI18nBundled && window.__btI18nBundled[lang]; if (b) got(b); else got({}); };
      s.onerror = function () { got(c && c.d || {}); };
      (document.head || root).appendChild(s);
    };
    var url = BASE + lang + ".json?v=" + VERSION;
    // bundled copy first on the desktop when nothing is cached, so the first paint is quick
    if (FILE && !(c && c.d)) { local(); fetchJson(url).then(save, function () {}); return; }
    fetchJson(url).then(save, local);
  }

  /* ---------- pickers ---------- */
  var GLOBE = '<svg class="i" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  function paintPickers() {
    var els = document.querySelectorAll("[data-lang-picker]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (el.getAttribute("data-painted") === lang) continue;
      el.setAttribute("data-painted", lang); el.setAttribute("data-no-tr", "");
      if (el.tagName === "SELECT") {
        el.innerHTML = LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === lang ? " selected" : "") + ' lang="' + l[0] + '">' + l[1] + (l[0] === "en" ? "" : "") + "</option>"; }).join("");
        el.value = lang;
        if (!el.__bt) { el.__bt = 1; el.addEventListener("change", function (e) { set(e.target.value); }); }
      } else {
        el.classList.add("lang-btn"); el.setAttribute("type", "button");
        el.setAttribute("aria-haspopup", "true"); el.setAttribute("title", "Language · " + info[1]);
        el.setAttribute("aria-label", "Language: " + info[1]);
        el.innerHTML = GLOBE + '<span class="lang-nm">' + info[1] + "</span>";
      }
    }
  }
  function closeMenu() { var m = document.getElementById("bt-lang-menu"); if (m) m.remove(); }
  function openMenu(btn) {
    closeMenu();
    var m = document.createElement("div"); m.id = "bt-lang-menu"; m.className = "lang-menu"; m.setAttribute("role", "menu"); m.setAttribute("data-no-tr", "");
    m.innerHTML = LANGS.map(function (l) { return '<button type="button" role="menuitemradio" aria-checked="' + (l[0] === lang) + '" data-l="' + l[0] + '" lang="' + l[0] + '"' + (l[0] === lang ? ' class="on"' : "") + ">" + l[1] + "</button>"; }).join("");
    document.body.appendChild(m);
    var r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    var left = Math.min(Math.max(8, r.right - w), innerWidth - w - 8), top = r.bottom + 6;
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    m.style.left = left + "px"; m.style.top = top + "px";
    var on = m.querySelector(".on"); if (on) on.focus();
  }
  document.addEventListener("click", function (e) {
    var it = e.target.closest && e.target.closest("#bt-lang-menu [data-l]");
    if (it) { e.preventDefault(); closeMenu(); set(it.getAttribute("data-l")); return; }
    var b = e.target.closest && e.target.closest("[data-lang-picker]");
    if (b && b.tagName !== "SELECT") { e.preventDefault(); e.stopPropagation(); if (document.getElementById("bt-lang-menu")) closeMenu(); else openMenu(b); return; }
    if (!(e.target.closest && e.target.closest("#bt-lang-menu"))) closeMenu();
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
  window.addEventListener("resize", closeMenu);

  function set(l, opts) {
    if (CODES.indexOf(l) < 0) return;
    ls(KEY, l);
    // tell the desktop shell (it listens to the dashboard's console) and its dashboard
    try { console.debug("[bt-lang] " + l); } catch (e) {}
    try { var wvs = document.querySelectorAll("webview"); for (var i = 0; i < wvs.length; i++) wvs[i].executeJavaScript("window.btI18n&&btI18n.lang!=='" + l + "'&&btI18n.set('" + l + "',{quiet:1})").catch(function () {}); } catch (e) {}
    if (l === lang) return;
    try { window.dispatchEvent(new CustomEvent("bt-lang", { detail: { lang: l } })); } catch (e) {}
    // a fresh load is the simplest way to show every screen in the new language
    var u = new URL(location.href); if (u.searchParams.has("lang")) { u.searchParams.delete("lang"); history.replaceState(null, "", u.toString()); }
    location.reload();
  }
  // desktop shell: follow the dashboard when the language is changed inside it
  if (FILE && window.MutationObserver) {
    var hook = function (w) {
      if (w.__btLang) return; w.__btLang = 1;
      w.addEventListener("console-message", function (e) { var m = /^\[bt-lang\] (\w+)$/.exec(e.message || ""); if (m && m[1] !== lang) set(m[1]); });
      w.addEventListener("dom-ready", function () { try { w.executeJavaScript("window.btI18n&&btI18n.lang!=='" + lang + "'&&btI18n.set('" + lang + "')").catch(function () {}); } catch (e) {} });
    };
    new MutationObserver(function () { var ws = document.querySelectorAll("webview"); for (var i = 0; i < ws.length; i++) hook(ws[i]); }).observe(root, { childList: true, subtree: true });
  }

  window.btI18n = {
    lang: lang, locale: info[2], langs: LANGS.map(function (l) { return { code: l[0], name: l[1], locale: l[2] }; }),
    rtl: lang === "ur", version: VERSION, ready: ready,
    set: set, t: function (s) { return t(s); }, name: function (c) { var i = CODES.indexOf(c); return i >= 0 ? LANGS[i][1] : c; },
    apply: applyAll, seen: function () { return seen ? Array.from(seen) : []; }
  };
  startObserver();
  load();
  document.addEventListener("DOMContentLoaded", function () { paintPickers(); if ((dict && lang !== "en") || seen) applyAll(); });
})();
