// sw.js - Service Worker para Conga Uruguaya Offline PWA

const CACHE_NAME = 'conga-uruguaya-v15';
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
  if (e.request.url.includes('firebaseio.com') || e.request.url.includes('googleapis.com')) return;
  e.respondWith(caches.match(e.request).then(cached => cached || fetch(e.request).catch(() =>
    e.request.mode === 'navigate' ? caches.match('./index.html') : undefined
  )));
});
