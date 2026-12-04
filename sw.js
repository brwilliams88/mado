// Mado service worker: keeps Mado itself available offline. App previews always load from the network.
const VERSION = 'mado-1.5.0';
const SHELL = ['./', 'index.html', 'measure.html', 'measure-black.html', 'measure-translucent.html', 'css/app.css', 'js/app.js', 'js/state.js', 'js/devices.js', 'js/apps.js', 'js/editor.js',
  'manifest.webmanifest', 'favicon.ico', 'favicon.svg', 'icons/mark.svg', 'fonts/shippori-mincho-600-mado.woff2', 'textures/tatami-weave.webp', 'textures/wood-grain.webp', 'textures/washi-fiber.webp', 'ink/room.webp', 'ink/shoji.webp', 'icons/icon-mac-192.png', 'icons/icon-full-180.png',
  'icons/app-kaimon.png', 'icons/app-okane.png', 'icons/app-storytime.png', 'icons/app-breakout.png', 'icons/app-jobhunter.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first for Mado's own files so a new deploy shows up on the next open; cache when offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
