const CACHE_NAME = 'paris-cafe-v3';
const STATIC_ASSETS = [
  '/icon.svg',
  '/Aurex%202.png',
  '/Logo/icon-512.png',
  '/Logo/logo-mark-light.svg',
  '/Logo/logo-mark-dark.svg',
  '/images/paris-cafe-interior.png',
  '/images/coorg-cappuccino.jpg',
  '/images/coorg-biriyani.jpg',
  '/images/artisan-burger.jpg',
  '/images/croissant-toast.jpg',
  '/images/espresso-tiramisu.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never cache API calls, navigation HTML, or cross-origin Firebase traffic
  if (
    request.method !== 'GET' ||
    request.mode === 'navigate' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Only cache static images/logos/icons with network-first fallback
  if (
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/Logo/') ||
    url.pathname === '/icon.svg'
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
  }
});
