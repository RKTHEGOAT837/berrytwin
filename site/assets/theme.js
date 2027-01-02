/* BerryTwin theme: "auto" (follow the device), "light" or "dark".
   Loaded in <head> before the CSS paints, so pages never flash the wrong colours.
   Any element with [data-theme-toggle] becomes a switch that cycles Auto → Light → Dark. */
(function () {
  // The website is hosted on GitHub Pages behind berrytwin.netlify.app; send visitors of the raw copy to the real address.
  if (/\.github\.io$/.test(location.hostname)) { location.replace("https://berrytwin.netlify.app" + location.pathname.replace(/^\/berrytwin/, "") + location.search + location.hash); return; }
  document.documentElement.setAttribute("data-brand", "berrytwin");
  var KEY = "bt-theme", root = document.documentElement;
  var mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function mode() { try { var m = localStorage.getItem(KEY); return m === "light" || m === "dark" ? m : "auto"; } catch (e) { return "auto"; } }
  function resolved(m) { return m === "auto" ? (mq && mq.matches ? "dark" : "light") : m; }
  var ICON = {
    auto: '<path d="M12 3a9 9 0 1 0 0 18z" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="9"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    dark: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
  };
  var LABEL = { auto: "Theme: auto", light: "Theme: light", dark: "Theme: dark" };
  function paintToggles() {
    var m = mode(), els = document.querySelectorAll("[data-theme-toggle]");
    for (var i = 0; i < els.length; i++) {
      var b = els[i];
      b.setAttribute("aria-label", LABEL[m] + " (click to change)"); b.title = LABEL[m];
      var txt = b.hasAttribute("data-theme-label") ? '<span>' + LABEL[m].replace("Theme: ", "").replace(/^./, function (c) { return c.toUpperCase(); }) + '</span>' : "";
      b.innerHTML = '<svg class="i" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[m] + '</svg>' + txt;
    }
  }
  function apply() {
    var m = mode(), r = resolved(m);
    root.setAttribute("data-theme", r);
    root.style.colorScheme = r;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", r === "dark" ? "#0b1220" : "#ffffff");
    paintToggles();
    try { window.dispatchEvent(new CustomEvent("bt-theme", { detail: { mode: m, theme: r } })); } catch (e) {}
  }
  function set(m) {
    try { if (m === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, m); } catch (e) {}
    // In the desktop app, the choice is shared with the app's own screens and the dashboard.
    try { if (window.btDesktop && window.btDesktop.setTheme) window.btDesktop.setTheme(m); } catch (e) {}
    apply();
  }
  function cycle() { var m = mode(); set(m === "auto" ? "light" : m === "light" ? "dark" : "auto"); }
  window.btTheme = { mode: mode, theme: function () { return resolved(mode()); }, set: set, cycle: cycle, paint: paintToggles };
  if (mq) { var on = function () { if (mode() === "auto") apply(); }; mq.addEventListener ? mq.addEventListener("change", on) : mq.addListener(on); }
  window.addEventListener("storage", function (e) { if (e.key === KEY) apply(); });
  document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-theme-toggle]"); if (t) { e.preventDefault(); cycle(); } });
  apply();
  // Desktop app: its own screens (file://) restore the saved choice for the whole app at start-up.
  try { if (location.protocol === "file:" && window.btDesktop && window.btDesktop.setTheme) window.btDesktop.setTheme(mode()); } catch (e) {}
  document.addEventListener("DOMContentLoaded", paintToggles);
  // Toggles rendered later by the app (sidebar re-renders) get painted too.
  if (window.MutationObserver) new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
      var n = ms[i].addedNodes[j]; if (n.nodeType === 1 && (n.matches("[data-theme-toggle]") || n.querySelector("[data-theme-toggle]:empty"))) { paintToggles(); return; }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
