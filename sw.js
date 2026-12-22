// Service worker: caches every app file on first visit so the app works with no network.
// precache.json is written by tools/build-precache.mjs (run at deploy). Its version changes whenever a file changes.
// All paths are relative to the worker's own folder, so the app works at a site root or under /Camp/ on GitHub Pages.
const CACHE = 'camp-';
// Stamped by tools/build-precache.mjs. A changed file changes this line, which is what makes installed phones update.
const VERSION = 'bdff7274ab';
const at = (p) => new URL(p, self.registration.scope).href;
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const list = await fetch(at('precache.json'), { cache: 'no-store' });
    const { files } = await list.clone().json();
    const cache = await caches.open(CACHE + VERSION);
    await cache.put(at('precache.json'), list); // so "saved for no signal" can be checked with no signal
    // File by file, so a download cut off by a weak connection carries on from where it stopped next time.
    // The install still only succeeds once every file is in.
    const queue = files.map((f) => at(f));
    const fetchOne = async () => {
      for (let u = queue.shift(); u; u = queue.shift()) {
        if (await cache.match(u)) continue;
        await cache.add(new Request(u, { cache: 'reload' })); // skip the browser's own HTTP cache
      }
    };
    await Promise.all(Array.from({ length: 6 }, fetchOne));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(CACHE) && k !== CACHE + VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Supabase calls go straight to the network
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); } catch { return (req.mode === 'navigate' && await caches.match(at('./'))) || Response.error(); }
  })());
});
