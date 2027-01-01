/* Website motion: drifting background light, scroll reveals, cursor glow on cards,
   floating elements and count-ups. Everything is decoration: the page works without it,
   and nothing moves for people who ask their device to reduce motion. */
(function () {
  var root = document.documentElement;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.classList.add("js");

  function ready(fn) { if (document.readyState !== "loading") fn(); else document.addEventListener("DOMContentLoaded", fn); }
  ready(function () {
    // background light + dot grid behind the hero and the top of inner pages
    document.querySelectorAll(".hero, .page-top").forEach(function (s) {
      if (s.querySelector(".bg-fx")) return;
      var fx = document.createElement("div"); fx.className = "bg-fx"; fx.setAttribute("aria-hidden", "true");
      fx.innerHTML = "<i></i><i></i><i></i><b></b>"; s.insertBefore(fx, s.firstChild);
    });

    // floating pieces
    document.querySelectorAll(".hero .device-mock").forEach(function (e) { e.classList.add("float-slow"); });
    document.querySelectorAll('img[src*="berry-3d.webp"]').forEach(function (e) { e.classList.add("berry-spin"); });
    var pilot = document.getElementById("pilotcard"); if (pilot) pilot.classList.add("shine");

    // cards: cursor-following light and a small lift
    document.querySelectorAll("section .card").forEach(function (c) {
      if (c.closest(".device-mock") || c.id === "pilotcard") return;
      c.classList.add("glow");
      c.addEventListener("pointermove", function (e) {
        var r = c.getBoundingClientRect();
        c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    });

    // reveal on scroll, staggered within each group
    var sel = ".hero .chip, .hero h1, .hero .lead, .hero .row, .hero .checks, .hero .device-mock, section.s .eyebrow, section.s h2, .sec-h p, section.s .card, section.s figure, .steps .step, .ticker, footer.site .cols > div";
    var els = [].slice.call(document.querySelectorAll(sel)).filter(function (e) {
      var p = e.parentElement && e.parentElement.closest(".rv"); return !p;
    });
    els.forEach(function (e) {
      e.classList.add("rv");
      var sib = e.parentElement ? [].slice.call(e.parentElement.children).filter(function (x) { return x.matches(sel); }) : [];
      e.style.setProperty("--i", Math.min(sib.indexOf(e), 6));
    });
    document.querySelectorAll(".steps .step").forEach(function (s, i, all) { s.style.setProperty("--i", [].indexOf.call(s.parentElement.children, s)); });
    var watch = els.concat([].slice.call(document.querySelectorAll(".steps")));
    if (still || !("IntersectionObserver" in window)) { watch.forEach(function (e) { e.classList.add("in"); }); }
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (x) { if (x.isIntersecting) { var t = x.target; t.classList.add("in"); io.unobserve(t); setTimeout(function () { t.style.transitionDelay = "0s"; }, 1400); } });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
      watch.forEach(function (e) { io.observe(e); });
    }

    // count up numbers marked data-count="123" (keeps any suffix in data-suffix)
    document.querySelectorAll("[data-count]").forEach(function (e) {
      var to = parseFloat(e.getAttribute("data-count")), suf = e.getAttribute("data-suffix") || "", dec = (String(to).split(".")[1] || "").length;
      function run() {
        if (still) { e.textContent = to.toFixed(dec) + suf; return; }
        var t0 = performance.now();
        (function step(t) { var k = Math.min(1, (t - t0) / 1400), v = to * (1 - Math.pow(1 - k, 3)); e.textContent = v.toFixed(dec) + suf; if (k < 1) requestAnimationFrame(step); })(t0);
      }
      if ("IntersectionObserver" in window) { var o = new IntersectionObserver(function (x) { if (x[0].isIntersecting) { run(); o.disconnect(); } }); o.observe(e); } else run();
    });

    if (!still) pageFx();
    // the hero map's route drawing restarts its truck in step with the page
    if (still) document.querySelectorAll(".hero-map animateMotion").forEach(function (a) { a.remove(); });
  });

  /* ---------- whole-page moving background ----------
     Slowly drifting line icons that belong to BerryTwin's world, drawn on one fixed canvas
     behind the page: strawberries, leaves, trucks, map pins, Wi-Fi, thermometers, crates and
     knock pulses, plus trucks driving along dashed routes. They drift with a little depth as
     you scroll and ease away from the mouse. Paused when the tab is hidden. */
  function pageFx() {
    if (document.getElementById("page-fx") || !window.Path2D) return;
    var cv = document.createElement("canvas"); cv.id = "page-fx"; cv.setAttribute("aria-hidden", "true");
    document.body.insertBefore(cv, document.body.firstChild); document.body.classList.add("has-fx");
    var ctx = cv.getContext("2d"), W = 0, H = 0, dpr = 1, items = [], routes = [], mouse = { x: -9999, y: -9999 }, last = 0, run = true;
    var P = {
      berry: ["M12 21c-4-1.5-7-5.5-7-9.5C5 8 8 7 12 7s7 1 7 4.5C19 15.5 16 19.5 12 21z", "M8 6.5 12 8l4-1.5M12 8V3.5"],
      leaf: ["M5 19C5 10 11 5 20 4c-1 9-6 15-15 15z", "M5 19l8-8"],
      truck: ["M2 7h12v9H2z", "M14 10h4l3 3v3h-7z", "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
      pin: ["M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z", "M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
      wifi: ["M5 12.55a11 11 0 0 1 14 0", "M8.5 16.1a6 6 0 0 1 7 0", "M12 20h.01"],
      temp: ["M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0z", "M12 14v-4"],
      crate: ["M3 8l9-5 9 5v8l-9 5-9-5z", "M3 8l9 5 9-5M12 13v8"],
      pulse: ["M2 12h4l2-6 4 12 2-6h8"],
      bt: ["M7 7l10 10-5 5V2l5 5L7 17"]
    };
    var paths = {}; Object.keys(P).forEach(function (k) { paths[k] = P[k].map(function (d) { return new Path2D(d); }); });
    var KINDS = ["berry", "berry", "berry", "leaf", "leaf", "truck", "pin", "wifi", "temp", "crate", "pulse", "bt"];
    var css = function (v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim() || "#888"; };
    var col = {};
    function colours() {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      col = { acc: css("--acc"), ok: css("--ok"), info: css("--info"), vio: css("--vio"), muted: css("--faint"), a: dark ? 0.3 : 0.24, fill: dark ? 0.1 : 0.08 };
    }
    var rnd = function (a, b) { return a + Math.random() * (b - a); };
    function colourFor(k) { return k === "berry" ? "acc" : k === "leaf" ? "ok" : k === "wifi" || k === "bt" ? "info" : k === "pin" || k === "pulse" ? "acc" : k === "crate" ? "vio" : "muted"; }
    function make(anywhere) {
      var k = KINDS[(Math.random() * KINDS.length) | 0], z = rnd(0.35, 1);
      return { k: k, c: colourFor(k), z: z, s: rnd(22, 46) * (0.6 + z * 0.6), x: rnd(0, W), y: anywhere ? rnd(0, H) : H + 60,
               vx: rnd(-6, 6), vy: -rnd(4, 12) * z, r: rnd(0, 6.28), vr: rnd(-0.15, 0.15), ph: rnd(0, 6.28), ox: 0, oy: 0 };
    }
    function makeRoute() {
      var y0 = rnd(0.1, 0.9) * H, y1 = rnd(0.1, 0.9) * H;
      return { p: [[-80, y0], [rnd(0.2, 0.45) * W, rnd(0, H)], [rnd(0.55, 0.8) * W, rnd(0, H)], [W + 80, y1]], t: 0, v: rnd(0.025, 0.05), life: 1, fade: 0 };
    }
    function bez(p, t) { var u = 1 - t; return [u*u*u*p[0][0] + 3*u*u*t*p[1][0] + 3*u*t*t*p[2][0] + t*t*t*p[3][0], u*u*u*p[0][1] + 3*u*u*t*p[1][1] + 3*u*t*t*p[2][1] + t*t*t*p[3][1]]; }
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.max(10, Math.min(34, Math.round(W * H / 42000)));
      while (items.length < n) items.push(make(true)); items.length = n;
      routes = [makeRoute(), makeRoute()];
    }
    function drawIcon(o, x, y) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(o.k === "truck" ? Math.sin(o.r) * 0.08 : o.r); var sc = o.s / 24; ctx.scale(sc, sc); ctx.translate(-12, -12);
      var c = col[o.c]; ctx.globalAlpha = col.a * (0.45 + o.z * 0.55); ctx.strokeStyle = c; ctx.lineWidth = 1.6 / Math.max(sc, 0.6); ctx.lineCap = "round"; ctx.lineJoin = "round";
      var ps = paths[o.k];
      if (o.k === "berry") { ctx.globalAlpha = col.fill * (0.5 + o.z); ctx.fillStyle = c; ctx.fill(ps[0]); ctx.globalAlpha = col.a * (0.45 + o.z * 0.55); ctx.strokeStyle = col.ok; ctx.stroke(ps[1]); ctx.strokeStyle = c; ctx.stroke(ps[0]); }
      else for (var i = 0; i < ps.length; i++) ctx.stroke(ps[i]);
      ctx.restore();
    }
    function frame(ts) {
      if (!run) return;
      var dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
      ctx.clearRect(0, 0, W, H);
      var sy = window.scrollY || 0;
      // routes: a dashed road and a truck driving along it, fading in and out
      for (var r = 0; r < routes.length; r++) {
        var R = routes[r]; R.t += R.v * dt; R.fade = Math.min(1, R.fade + dt * 0.5);
        if (R.t > 1.15) { routes[r] = makeRoute(); continue; }
        var a = R.fade * Math.min(1, (1.15 - R.t) * 4);
        ctx.save(); ctx.globalAlpha = col.a * 0.7 * a; ctx.strokeStyle = col.muted; ctx.setLineDash([6, 9]); ctx.lineDashOffset = -ts / 60; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(R.p[0][0], R.p[0][1]); ctx.bezierCurveTo(R.p[1][0], R.p[1][1], R.p[2][0], R.p[2][1], R.p[3][0], R.p[3][1]); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = col.a * 1.2 * a; ctx.strokeStyle = col.acc; ctx.lineWidth = 2.2; ctx.beginPath();
        for (var q = 0; q <= 24; q++) { var tt = Math.max(0, R.t - 0.25) + (Math.min(1, R.t) - Math.max(0, R.t - 0.25)) * q / 24, pt = bez(R.p, Math.min(1, tt)); q ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]); }
        ctx.stroke(); ctx.restore();
        if (R.t <= 1) { var h = bez(R.p, R.t), h2 = bez(R.p, Math.min(1, R.t + 0.01)); drawIcon({ k: "truck", c: "acc", z: 1, s: 26, r: Math.atan2(h2[1] - h[1], h2[0] - h[0]) }, h[0], h[1] - 14); }
      }
      // drifting icons, a little depth with scroll, easing away from the mouse
      for (var i = 0; i < items.length; i++) {
        var o = items[i]; o.ph += dt;
        o.x += (o.vx + Math.sin(o.ph * 0.6) * 4) * dt; o.y += o.vy * dt; o.r += o.vr * dt;
        var px = o.x + o.ox, py = ((o.y - sy * o.z * 0.15) % (H + 120) + H + 120) % (H + 120) - 60;
        var dx = px - mouse.x, dy = py - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 14000) { var f = (14000 - d2) / 14000 * 60 * dt; o.ox += dx / Math.sqrt(d2 + 1) * f; o.oy += dy / Math.sqrt(d2 + 1) * f; }
        o.ox *= 0.985; o.oy *= 0.985;
        if (o.x < -60) o.x = W + 60; if (o.x > W + 60) o.x = -60;
        drawIcon(o, px, py + o.oy);
      }
      requestAnimationFrame(frame);
    }
    size(); colours();
    addEventListener("resize", function () { clearTimeout(size.t); size.t = setTimeout(size, 150); });
    addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
    addEventListener("pointerleave", function () { mouse.x = mouse.y = -9999; });
    addEventListener("bt-theme", colours);
    document.addEventListener("visibilitychange", function () { run = !document.hidden; if (run) { last = 0; requestAnimationFrame(frame); } });
    requestAnimationFrame(frame);
  }
})();