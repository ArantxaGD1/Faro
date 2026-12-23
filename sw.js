/* Faro · sw.js — permite abrir la app sin conexión.
   Primero intenta la red (para tener siempre la última versión) y, si falla, usa la copia guardada. */
const CACHE = "faro-v2";
const ARCHIVOS = ["./", "index.html", "estilos.css", "plan.js", "app.js", "manifest.json", "fuentes/overpass.woff2", "img/icono-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
