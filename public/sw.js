const CACHE_NAME = 'skyreels-20261219';
// The text-post fonts kept on the device (utils/textFonts.ts): the app manages it, a new version keeps it.
const TEXT_FONT_CACHE = 'skyreels-text-fonts';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/icon-192.webp',
  '/icon-512.webp',
  '/icon-192.png',
  '/icon-512.png',
  '/favicon.svg',
];

// Install: pre-cache app shell including offline fallback
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== TEXT_FONT_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch: network-first with cache fallback for navigation requests
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET or cross-origin API requests (Bluesky ATP)
  if (request.method !== 'GET') return;
  if (url.hostname.includes('bsky.') || url.hostname.includes('atproto.')) return;
  // Google Fonts: only the chosen text-post fonts are kept, by the app itself (utils/textFonts.ts).
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return;

  // For navigation requests: network → cached index.html → offline page
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .catch(() => caches.match('/index.html'))
        .catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // For static assets: cache-first, fall through to network and update cache
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }
        // A file that is gone (an old version's part) comes back as the app's page: never keep that in its place
        // (owner 2026-12-17, "Failed to fetch dynamically imported module").
        if ((response.headers.get('content-type') || '').includes('text/html')) return response;
        const cloned = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
        return response;
      });
    })
  );
});
