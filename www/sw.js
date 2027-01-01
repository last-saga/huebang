// Offline cache for the web version. On every release change the version here AND in the five ?v= script links in index.html (npm run build checks that they match).
const VERSION = 'huebang-1.9.3';
const FILES = ['./', './index.html', './lastsaga.js', './music.js?v=1.9.3', './share.js?v=1.9.3', './trial.js?v=1.9.3', './game.js?v=1.9.3', './lang.js?v=1.9.3', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/icon-180.png', './fonts/nunito-latin-wght-normal.woff2', './fonts/nunito-latin-ext-wght-normal.woff2', './fonts/nunito-cyrillic-wght-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {                       // the page itself: newest version first, the saved copy when offline
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => { if (res.ok && new URL(e.request.url).pathname === '/') { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); } return res; }).catch(() => caches.match(e.request).then(h => h || caches.match('./index.html')))); return; }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return res; }).catch(() => caches.match('./index.html'))));
});
