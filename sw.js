// sw.js - Service Worker para Conga Uruguaya Offline PWA

const CACHE_NAME = 'conga-uruguaya-v16';
const PRECACHE_ASSETS = [
  './', './index.html', './guia-conga-uruguaya.html', './css/style.css', './manifest.json',
  './js/engine/CongaEngine.js', './js/engine/CongaBot.js',
  './js/soundmanager.js', './js/statsmanager.js', './js/firebasemanager.js', './js/chatmanager.js', './js/app.js',
  './assets/cards_tatu/carta_reverso.png', './assets/cards_tatu/Comodin.png',
  './assets/icons/favicon-64.png', './assets/icons/icon-192.png', './assets/icons/icon-512.png',
  './assets/icons/og-conga-uruguaya.jpg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(PRECACHE_ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;
  if (url.includes('firebaseio.com') || url.includes('googleapis.com') || url.includes('gstatic.com')) return;
  let parsed;
  try { parsed = new URL(url); } catch (_) { return; }
  if (parsed.origin !== self.location.origin) return;

  const isAppShell = req.mode === 'navigate' || /\.(?:html|js|css|json)$/i.test(parsed.pathname);
  if (isAppShell) {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req).then(cached => cached || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => Response.error()))
  );
});
