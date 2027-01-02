/* Offline shell for the web app. Network first, so a deploy reaches people on their
   next load (this is how the web and phone apps get UI updates over the air); the
   cached copy is used only when there is no connection. API calls are never cached. */
const CACHE = "bt-shell-v9";
const SHELL = ["/app/", "/app/app.js", "/app/ble.js", "/assets/bt.css", "/assets/bt-theme.css", "/assets/theme.js", "/assets/i18n.js", "/assets/icons.js", "/assets/logo.svg", "/vendor/leaflet/leaflet.js", "/vendor/leaflet/leaflet.css"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("/app/"))));
});
