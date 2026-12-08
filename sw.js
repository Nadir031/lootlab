// ZPoint service worker: lets the app open offline with the last data it saw.
// Pages and code: network first (the shop changes every day), cached copy when offline.
// Pictures: cached after the first view. Accounts and live APIs are never cached.
const CACHE = "zpoint-v1";
const SHELL = ["./", "index.html", "app.js", "i18n.js", "styles.css", "config.js", "vbuck.js", "free.js", "mapdata.js", "logo.svg", "manifest.webmanifest", "icons/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.hostname.endsWith("supabase.co") || u.hostname.includes("googlesyndication")) return;
  const isImg = r.destination === "image" || /\.(png|webp|jpg|svg)$/.test(u.pathname);
  if (isImg) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok || res.type === "opaque") { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })));
    return;
  }
  e.respondWith(fetch(r).then(res => { if (res.ok && (u.origin === location.origin || u.hostname === "fortnite-api.com")) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: u.origin === location.origin }).then(hit => hit || caches.match("index.html"))));
});
