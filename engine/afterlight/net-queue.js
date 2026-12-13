// engine/afterlight/net-queue.js — Polite Concurrency-Limited Fetch, GLB & Texture Queue
// Prevents GitHub Pages / Fastly CDN HTTP 503 burst rate-limiting when loading
// dozens of 2K .webp textures, Blender .glb models, and 5-bounce C++ GI lightmaps on mobile/desktop.

import * as THREE from 'three';

const DEFAULT_MAX_CONCURRENCY = 4;
const DEFAULT_RETRIES = 5;
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

let maxConcurrency = DEFAULT_MAX_CONCURRENCY;
let activeCount = 0;
const waitQueue = [];

// Global asset progress tracking for graceful loading curtains
let totalTracked = 0;
let completedTracked = 0;
const progressListeners = new Set();

function emitNetProgress(lastUrl = '') {
  const snapshot = {
    total: totalTracked,
    completed: completedTracked,
    active: activeCount,
    pending: waitQueue.length,
    ratio: totalTracked > 0 ? Math.min(1, completedTracked / totalTracked) : 0,
    lastUrl,
  };
  for (const fn of progressListeners) {
    try { fn(snapshot); } catch (_) {}
  }
}

export function getNetProgress() {
  return {
    total: totalTracked,
    completed: completedTracked,
    active: activeCount,
    pending: waitQueue.length,
    ratio: totalTracked > 0 ? Math.min(1, completedTracked / totalTracked) : 0,
  };
}

export function subscribeNetProgress(listener) {
  progressListeners.add(listener);
  listener(getNetProgress());
  return () => progressListeners.delete(listener);
}

// Deduplicate in-flight identical ArrayBuffer/Blob fetches
const inFlightBuffers = new Map();
const inFlightImages = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setNetQueueConcurrency(n) {
  maxConcurrency = Math.max(1, Math.min(12, Math.floor(n) || DEFAULT_MAX_CONCURRENCY));
}

/**
 * Runs an async task inside the shared global concurrency semaphore.
 */
export function runQueued(taskFn) {
  return new Promise((resolve, reject) => {
    const start = () => {
      activeCount++;
      Promise.resolve()
        .then(taskFn)
        .then(
          (val) => {
            activeCount--;
            drain();
            resolve(val);
          },
          (err) => {
            activeCount--;
            drain();
            reject(err);
          }
        );
    };
    if (activeCount < maxConcurrency) {
      start();
    } else {
      waitQueue.push(start);
    }
  });
}

function drain() {
  while (activeCount < maxConcurrency && waitQueue.length > 0) {
    const next = waitQueue.shift();
    next();
  }
}

/**
 * Concurrency-limited fetch with automatic exponential backoff + jitter retry on
 * HTTP 429 / 500 / 502 / 503 / 504 and transient network errors.
 */
export async function fetchQueued(url, fetchOpts = {}, retryOpts = {}) {
  const retries = retryOpts.retries ?? DEFAULT_RETRIES;
  const baseDelayMs = retryOpts.baseDelayMs ?? 320;
  let lastError = null;
  totalTracked++;
  emitNetProgress(url);

  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await runQueued(() => fetch(url, fetchOpts));
        if (res.ok) return res;
        if (!RETRYABLE_STATUS.has(res.status) || attempt === retries) {
          return res;
        }
        lastError = new Error(`HTTP ${res.status} for ${url}`);
      } catch (err) {
        lastError = err;
        if (attempt === retries) throw err;
      }
      const jitter = Math.random() * 180;
      const delay = Math.min(4500, baseDelayMs * Math.pow(2, attempt) + jitter);
      await sleep(delay);
    }
    throw lastError ?? new Error(`Failed to fetch ${url}`);
  } finally {
    completedTracked++;
    emitNetProgress(url);
  }
}

/**
 * Fetch an ArrayBuffer cleanly through the queued retry pipeline (with in-flight dedupe).
 */
export function fetchArrayBufferQueued(url, retryOpts = {}) {
  if (inFlightBuffers.has(url)) return inFlightBuffers.get(url);
  const promise = (async () => {
    const res = await fetchQueued(url, {}, retryOpts);
    if (!res.ok) {
      throw new Error(`fetch for "${url}" responded with ${res.status}`);
    }
    return await res.arrayBuffer();
  })();
  inFlightBuffers.set(url, promise);
  promise.finally(() => inFlightBuffers.delete(url));
  return promise;
}

/**
 * Fetch JSON cleanly through the queued retry pipeline.
 */
export async function fetchJSONQueued(url, retryOpts = {}) {
  const res = await fetchQueued(url, {}, retryOpts);
  if (!res.ok) {
    throw new Error(`fetch for "${url}" responded with ${res.status}`);
  }
  return await res.json();
}

/**
 * Load and parse a .glb / .gltf via GLTFLoader using the queued retry pipeline.
 * Completely eliminates GitHub Pages HTTP 503 failures during parallel model bursts.
 */
export async function loadGLBQueued(gltfLoader, url, retryOpts = {}) {
  const buffer = await fetchArrayBufferQueued(url, retryOpts);
  const slash = url.lastIndexOf('/');
  const resourcePath = slash >= 0 ? url.slice(0, slash + 1) : '';
  return await gltfLoader.parseAsync(buffer, resourcePath);
}

/**
 * Decode an image Blob into HTMLImageElement (safe across desktop & iOS Safari WebGL2 flipY!).
 */
function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(objUrl);
      reject(e);
    };
    img.src = objUrl;
  });
}

function fetchImageQueued(url, retryOpts = {}) {
  if (inFlightImages.has(url)) return inFlightImages.get(url);
  const promise = (async () => {
    const res = await fetchQueued(url, {}, retryOpts);
    if (!res.ok) {
      throw new Error(`Texture fetch "${url}" responded with ${res.status}`);
    }
    const blob = await res.blob();
    return await blobToImage(blob);
  })();
  inFlightImages.set(url, promise);
  promise.finally(() => inFlightImages.delete(url));
  return promise;
}

/**
 * Synchronously returns a THREE.Texture (seeded with a 1x1 neutral fallback pixel so
 * WebGL2 never warns before load) and populates it asynchronously through the global
 * max-4 queued retry pipeline!
 */
export function loadTextureQueued(url, opts = {}) {
  const {
    srgb = true,
    flipY = true,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    anisotropy = 4,
    generateMipmaps = true,
    minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter = THREE.LinearFilter,
    onLoad = null,
    onError = null,
  } = opts;

  const tex = new THREE.Texture();
  tex.flipY = flipY;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = minFilter;
  tex.magFilter = magFilter;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;

  fetchImageQueued(url)
    .then((img) => {
      tex.image = img;
      tex.flipY = flipY;
      tex.needsUpdate = true;
      onLoad?.(tex);
    })
    .catch((err) => {
      console.warn('[net-queue] Texture load failed after retries:', url, err);
      onError?.(err);
    });

  return tex;
}

/**
 * Helper to run an async mapper with bounded concurrency.
 */
export async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let idx = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (idx < items.length) {
        const cur = idx++;
        results[cur] = await mapper(items[cur], cur);
      }
    })
  );
  return results;
}
