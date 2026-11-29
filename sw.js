/* Agar aplikasi bisa dibuka tanpa internet.
   Berkas aplikasi: ambil dari jaringan dulu (supaya pembaruan langsung terpakai), cadangan dari cache.
   Data keluarga yang dipublikasikan dan permintaan ke Google/GitHub tidak pernah disimpan di cache. */
const CACHE = 'family-tree-v3';
const MODELS = 'ft-models-v1';   // komponen AI disimpan terpisah agar tidak diunduh ulang saat aplikasi diperbarui
const SHELL = ['./', 'index.html', 'extra.css', 'cloud.js', 'studio.js', 'bg.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', event => {
  // satu berkas yang hilang tidak boleh menggagalkan seluruh mode offline
  event.waitUntil(caches.open(CACHE).then(cache => Promise.allSettled(SHELL.map(url => cache.add(url)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('family-tree-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request.mode === 'navigate' ? './' : request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true }) || (request.mode === 'navigate' && await cache.match('./'));
    if (cached) return cached;
    throw error;
  }
}
async function cacheFirst(request, name = CACHE) {
  const cache = await caches.open(name);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return event.respondWith(cacheFirst(request));
  const aiLibrary = url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@mediapipe/tasks-vision@');
  const aiModel = url.hostname === 'huggingface.co' && url.pathname.startsWith('/litert-community/MediaPipe-ImageSegmenter-');
  if (aiLibrary || aiModel) return event.respondWith(cacheFirst(request, MODELS));
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/keluarga/') || url.pathname.endsWith('/data.json') || url.pathname.includes('/apps-script/')) return;
  event.respondWith(networkFirst(request));
});
