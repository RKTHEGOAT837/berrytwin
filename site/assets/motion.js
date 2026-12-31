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

    // the hero map's route drawing restarts its truck in step with the page
    if (still) document.querySelectorAll(".hero-map animateMotion").forEach(function (a) { a.remove(); });
  });
})();
