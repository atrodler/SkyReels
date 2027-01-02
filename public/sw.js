const CACHE_NAME = 'skyreels-20261221';
// The text-post fonts kept on the device (utils/textFonts.ts): the app manages it, a new version keeps it.
const TEXT_FONT_CACHE = 'skyreels-text-fonts';
// The detector of "Check for AI" (services/aiGuess.ts), kept by the app itself too.
const AI_LOOK_CACHE = 'skyreels-ai-look';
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
      Promise.all(keys.filter((k) => ![CACHE_NAME, TEXT_FONT_CACHE, AI_LOOK_CACHE].includes(k)).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// A notice of the system (services/systemNotices.ts, only where the page itself can't show them): a tap brings the app back.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('/'))));
});

// No connection: the app, if everything its page asks for at start is kept too; if not it would be an empty black page
// (owner 2027-01-01), so the one that says there is no connection.
const offlinePage = async () => {
  const page = await caches.match('/index.html');
  if (page) {
    const parts = [...(await page.clone().text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
    if ((await Promise.all(parts.map((part) => caches.match(part, { ignoreVary: true })))).every(Boolean)) return page;
  }
  return (await caches.match('/offline.html')) || Response.error();
};

// Fetch: network-first with cache fallback for navigation requests
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET or cross-origin API requests (Bluesky ATP)
  if (request.method !== 'GET') return;
  if (url.hostname.includes('bsky.') || url.hostname.includes('atproto.')) return;
  if (url.pathname.startsWith('/models/')) return;
  // The Android app's own look for news (alerts.html): never kept as the app's page.
  if (url.pathname === '/alerts.html') return;
  // Google Fonts: only the chosen text-post fonts are kept, by the app itself (utils/textFonts.ts).
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return;

  // For navigation requests: network → cached index.html → offline page
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        // The page that goes with the parts being kept: the one from the install may ask for an old version's.
        // (Every address of the app, /profile/…, is answered with it too.)
        if (response.ok && url.origin === self.location.origin && url.pathname !== '/offline.html' && (response.headers.get('content-type') || '').includes('text/html')) {
          const cloned = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', cloned)).catch(() => {}));
        }
        return response;
      }).catch(offlinePage)
    );
    return;
  }

  // A built file has its version in its name (/assets/name-hash.js): it never changes, so the kept copy is used.
  // Every other file keeps its name across versions (fonts/fonts.css, the icons, the manifest): the server is asked
  // first and the kept copy is only for offline use (owner 2026-12-21: the old fonts.css stayed forever, so the new
  // flags font never showed until the app's data was deleted).
  const keep = (response) => {
    if (!response || response.status !== 200 || response.type === 'opaque') return response;
    // A file that is gone (an old version's part) comes back as the app's page: never keep that in its place
    // (owner 2026-12-17, "Failed to fetch dynamically imported module").
    if ((response.headers.get('content-type') || '').includes('text/html')) return response;
    const cloned = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
    return response;
  };
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then(keep)));
    return;
  }
  event.respondWith(
    fetch(request).then(keep).catch(() => caches.match(request).then((cached) => cached || Promise.reject(new Error('offline'))))
  );
});
