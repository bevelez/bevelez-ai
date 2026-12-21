// sw.js — Persistent Local Asset Cache for bevelez.ai Homepage
// Bypasses GitHub Pages' 10-minute Cache-Control (max-age=600) so returning visitors
// load the homepage 3D models, textures, Draco WASM, and Three.js modules straight
// from local disk while keeping sub-pages (/start/, /editable-slides/, etc.) untouched.

const CACHE_VER = 'v1';
const ASSET_CACHE = `bevelez-home-assets-${CACHE_VER}`;
const SHELL_CACHE = `bevelez-home-shell-${CACHE_VER}`;

const HOME_SHELL_PATHS = new Set([
  '/',
  '/index.html',
  '/main.js',
  '/audio.js',
  '/radio.js',
  '/style.css',
  '/engine/afterlight/loader-ui.js',
  '/engine/afterlight/wireframe-sweep.js',
  '/engine/afterlight/net-queue.js',
]);

const HOME_ASSET_PATHS = new Set([
  '/assets/models/night-drive-car.glb',
  '/assets/vehicles-v2/models/alpine_spruce_snow.glb',
  '/assets/vehicles-v2/models/jdm_tuner_coupe.glb',
  '/assets/komorebi-v2/models/japanese_maple_tree.glb',
  '/assets/komorebi-v2/models/stone_lantern_kasuga.glb',
  '/assets/temple-v2/models/climbing_ivy_cluster.glb',
  '/assets/temple-v2/models/courtyard_tree.glb',
  '/assets/classics-v2/tex/solstice_moss_pavers.webp',
  '/assets/classics-v2/tex/solstice_moss_pavers-n.webp',
  '/assets/classics-v2/tex/solstice_moss_pavers-r.webp',
  '/assets/komorebi-v2/tex/bamboo_moss_atlas.webp',
  '/assets/komorebi-v2/tex/granite_moss_lantern.webp',
  '/assets/komorebi-v2/tex/granite_moss_lantern-n.webp',
  '/assets/komorebi-v2/tex/maple_leaf_atlas.webp',
  '/assets/komorebi-v2/tex/maple_leaf_atlas-n.webp',
  '/assets/temple-v2/tex/courtyard_tree_foliage.webp',
  '/assets/temple-v2/tex/courtyard_tree_foliage-n.webp',
  '/assets/temple-v2/tex/ivy_foliage_atlas.webp',
  '/assets/temple-v2/tex/ivy_foliage_atlas-n.webp',
  '/assets/temple-v2/tex/mossy_stone_trim.webp',
  '/assets/temple-v2/tex/mossy_stone_trim-n.webp',
  '/assets/temple-v2/tex/mossy_stone_trim-r.webp',
  '/assets/wave1-v2/tex/alpine_spruce_bark.webp',
  '/assets/wave1-v2/tex/alpine_spruce_bark-m.webp',
  '/assets/wave1-v2/tex/alpine_spruce_bark-n.webp',
  '/assets/wave1-v2/tex/spruce_bough_atlas.webp',
  '/assets/wave1-v2/tex/spruce_bough_atlas-m.webp',
  '/assets/wave1-v2/tex/spruce_bough_atlas-n.webp',
]);

function isThreeCdnAsset(url) {
  return (
    url.origin === 'https://cdn.jsdelivr.net' &&
    url.pathname.startsWith('/npm/three@0.170.0/')
  );
}

self.addEventListener('install', (event) => {
  // Activate immediately; homepage assets populate on first fetch without doubling bandwidth
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('bevelez-home-') && k !== ASSET_CACHE && k !== SHELL_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok) {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }
  const fresh = await networkPromise;
  return fresh || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // Never intercept partial Range requests (audio/video streaming)
  if (request.headers.has('range')) return;

  const url = new URL(request.url);

  // 1. Pinned Three.js 0.170.0 modules & Draco WASM decoder -> Cache-First
  if (isThreeCdnAsset(url)) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  // Ignore other third-party origins (Google Fonts, etc.)
  if (url.origin !== self.location.origin) return;

  // 2. Homepage 3D models & PBR textures (8.4 MB total) -> Cache-First
  if (HOME_ASSET_PATHS.has(url.pathname)) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  // 3. Homepage shell (HTML, CSS, JS) -> Stale-While-Revalidate (instant + auto-updates)
  // Sub-pages (/start/, /editable-slides/, /vault.html, etc.) are intentionally bypassed.
  if (HOME_SHELL_PATHS.has(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
  }
});
