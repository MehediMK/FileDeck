/* FilePolish service worker — hand-written, no third-party runtime. */
/* eslint-disable no-undef */

const VERSION = 'v1';
const SHELL_CACHE = `filepolish-shell-${VERSION}`;
const ASSET_CACHE = `filepolish-assets-${VERSION}`;

const OFFLINE_PAGES = {
  en: '/en/offline',
  bn: '/bn/offline',
};

const PRECACHE = [
  '/en',
  '/bn',
  '/en/tools',
  '/bn/tools',
  OFFLINE_PAGES.en,
  OFFLINE_PAGES.bn,
  '/manifest.webmanifest',
  '/favicon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

const ASSET_PREFIXES = [
  '/_next/static/',
  '/pdfjs/',
  '/ocr/',
  '/fonts/',
  '/icons/',
  '/og-',
  '/favicon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // A single flaky asset must not block the worker from installing.
      await Promise.allSettled(PRECACHE.map((path) => cache.add(path)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function shouldCacheAsset(url) {
  // Turbopack worker entry points live under /_next/static/media/ and carry
  // their own immutable caching; the Cache API must not shadow them.
  if (url.pathname.startsWith('/_next/static/media/')) return false;
  return ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

function offlinePathFor(url) {
  return url.pathname.startsWith('/bn/') || url.pathname === '/bn'
    ? OFFLINE_PAGES.bn
    : OFFLINE_PAGES.en;
}

function canStore(response) {
  return response && response.ok && response.type === 'basic';
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (canStore(response)) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const fallback = await cache.match(offlinePathFor(new URL(request.url)));
    if (fallback) return fallback;
    return new Response('Offline', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (canStore(response)) void cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);

  return cached ?? (await network) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API calls are never cached: AI consent, contact mail and health checks.
  if (url.pathname.startsWith('/api/')) return;
  // Byte-range reads (PDF.js) must reach the real file or fail honestly.
  if (request.headers.has('range')) return;
  // Module workers have their own immutable cache; routing the worker script
  // (and its module graph) through the Cache API breaks Turbopack's worker
  // bootstrap after another worker has already run in the same tab.
  if (request.destination === 'worker' || request.destination === 'sharedworker') return;
  // React Server Component navigations are live data, not static HTML.
  if (url.searchParams.has('_rsc')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (shouldCacheAsset(url)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
