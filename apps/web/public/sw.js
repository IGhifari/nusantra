const CACHE_VERSION = 'v3';
const STATIC_CACHE = `tc-static-${CACHE_VERSION}`;
const STOPS_CACHE = `tc-stops-${CACHE_VERSION}`;
const ACTIVE_CACHES = [STATIC_CACHE, STOPS_CACHE];

const MAX_STATIC_ENTRIES = 60;
const MAX_STOPS_ENTRIES = 20;

const APP_SHELL_ASSETS = ['/', '/manifest.json', '/icon.svg'];

function isHashedImmutableAsset(url) {
  // Next.js production bundles include content hashes (e.g. page-3a9f1c2b8d.js);
  // unhashed dev chunks (/chunks/app/page.js) must stay network-first so edits reflect immediately.
  return /[-.][0-9a-f]{8,}\.(?:js|css)$/i.test(url.pathname);
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
}

function isStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/_next/static/')) return true;
  if (url.pathname === '/manifest.json' || url.pathname === '/icon.svg') return true;
  return /\.(?:css|js|svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname);
}

function isAppShellNavigation(request, url) {
  if (url.origin !== self.location.origin) return false;
  if (request.mode !== 'navigate') return false;
  // Never cache admin or individual stop detail pages (they contain live reports)
  return url.pathname === '/';
}

function isBasicStopsListApi(url) {
  // Exact /api/stops list only (never /api/stops/:id, never /api/reports, never ?has_reports=true)
  if (url.pathname !== '/api/stops') return false;
  if (url.searchParams.has('has_reports')) return false;
  return true;
}

function isNeverCacheApi(url) {
  return (
    url.pathname.startsWith('/api/reports') ||
    url.pathname.startsWith('/api/routes') ||
    url.pathname.startsWith('/api/health') ||
    /^\/api\/stops\/\d+/.test(url.pathname) ||
    url.pathname === '/api/stops/nearby'
  );
}

async function sanitizeStopsResponseForCache(response) {
  const data = await response.clone().json();
  const sanitizedStops = Array.isArray(data.stops)
    ? data.stops.map((stop) => ({ ...stop, live_status: null }))
    : [];
  const body = JSON.stringify({
    ...data,
    stops: sanitizedStops,
    cached: true,
  });
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Transit-Cache': 'stale',
    },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !ACTIVE_CACHES.includes(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache or serve cached responses for reports, live stop detail, or dynamic routing
  if (isNeverCacheApi(url)) {
    return;
  }

  // 1. Static assets: cache-first only for hashed immutable assets & icons; network-first for unhashed dev chunks
  if (isStaticAsset(url)) {
    const useCacheFirst =
      isHashedImmutableAsset(url) ||
      url.pathname === '/manifest.json' ||
      url.pathname === '/icon.svg' ||
      /\.(?:svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname);

    if (useCacheFirst) {
      event.respondWith(
        caches.open(STATIC_CACHE).then(async (cache) => {
          const cached = await cache.match(request);
          if (cached) return cached;

          const res = await fetch(request);
          if (res.ok && res.type !== 'opaque') {
            await cache.put(request, res.clone());
            await trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES);
          }
          return res;
        })
      );
      return;
    }

    event.respondWith(
      fetch(request)
        .then(async (res) => {
          if (res.ok && res.type !== 'opaque') {
            const cache = await caches.open(STATIC_CACHE);
            await cache.put(request, res.clone());
            await trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES);
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // 2. App shell (/): network-first with cache fallback
  if (isAppShellNavigation(request, url)) {
    event.respondWith(
      fetch(request)
        .then(async (res) => {
          if (res.ok) {
            const cache = await caches.open(STATIC_CACHE);
            await cache.put(request, res.clone());
            await trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES);
          }
          return res;
        })
        .catch(() => caches.match(request).then((m) => m || caches.match('/')))
    );
    return;
  }

  // 3. Basic stops list (/api/stops): network-first, cache sanitized copy (live_status stripped)
  if (isBasicStopsListApi(url)) {
    event.respondWith(
      fetch(request)
        .then(async (res) => {
          if (res.ok) {
            try {
              const sanitized = await sanitizeStopsResponseForCache(res);
              const cache = await caches.open(STOPS_CACHE);
              await cache.put(request, sanitized);
              await trimCache(STOPS_CACHE, MAX_STOPS_ENTRIES);
            } catch {
              // Ignore non-JSON or cache write failures
            }
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(STOPS_CACHE);
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ error: 'Offline dan data halte belum tersimpan di cache.' }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            }
          );
        })
    );
  }
});
