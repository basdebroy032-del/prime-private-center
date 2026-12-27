const CACHE_NAME = 'ppc-static-v2';

const PRECACHE_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/apple-touch-icon.png',
  '/favicon-32x32.png',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/icon-maskable-512x512.png',
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'firebaseio.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebasestorage.googleapis.com',
  'googleapis.com',
  'firebaseapp.com',
];

function shouldBypassRequest(url) {
  if (url.pathname.startsWith('/api/')) {
    return true;
  }
  return BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host));
}

function isStaticAssetRequest(request, url) {
  if (url.origin !== self.location.origin) {
    return false;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    return true;
  }
  return (
    request.destination === 'style' ||
    request.destination === 'script' ||
    request.destination === 'image' ||
    request.destination === 'font' ||
    /\.(?:css|js|png|jpg|jpeg|svg|webp|woff2?|ico|webmanifest)$/i.test(url.pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('ppc-static-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never cache non-GET requests (writes, login, PIN updates, etc.)
  if (request.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle http(s) requests
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Always bypass Firebase, Auth, student data APIs, and /api/*
  if (shouldBypassRequest(url)) {
    return;
  }

  // Navigation requests: network-first, fall back to offline.html when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const offlinePage = await cache.match('/offline.html');
        return offlinePage || new Response('Offline', { status: 503, statusText: 'Offline' });
      }),
    );
    return;
  }

  // Same-origin static assets only: cache-first with safe response check
  if (isStaticAssetRequest(request, url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request)
          .then((response) => {
            if (!response || response.status !== 200 || response.type !== 'basic') {
              return response;
            }
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone).catch(() => {});
            });
            return response;
          })
          .catch(() => new Response('', { status: 504, statusText: 'Offline' }));
      }),
    );
  }
});
