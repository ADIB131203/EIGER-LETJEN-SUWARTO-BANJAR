/* Service worker: cache aset statis agar aplikasi bisa dibuka tanpa internet. */
const VER = 'ebj-v6';
const ASSETS = ['./', 'index.html', 'manifest.json', 'css/app.css', 'icons/icon.svg',
  'js/vendor/xlsx.full.min.js', 'js/sites.js', 'js/core.js', 'js/parsers.js', 'js/analytics.js',
  'js/v-home.js', 'js/v-ra.js', 'js/v-sales.js', 'js/v-stock.js', 'js/v-bc.js', 'js/v-promo.js', 'js/v-shift.js', 'js/v-tools.js', 'js/app.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r && r.ok) {
        const copy = r.clone();
        caches.open(VER).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return r;
    }).catch(() => caches.match(e.request).then(m => m || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
