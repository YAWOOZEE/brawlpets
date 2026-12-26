// Brawl Pets as an installed app. Pages, code and game data always come fresh from the network when there is one (the saved
// copy is only for when there's no signal), so an update never gets stuck. Pet art and code libraries come from the saved copy
// first, which is what costs mobile data. The database, map tiles and music are never touched.
const V = 'bp-1', ART = 'bp-art-1', MAX_ART = 500;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bp-') && k !== V && k !== ART).map(k => caches.delete(k)))).then(() => self.clients.claim())));
async function trim(c) { const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - MAX_ART))) await c.delete(k); }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const mine = u.origin === location.origin, lib = u.hostname === 'cdn.jsdelivr.net' && /@\d/.test(u.pathname), art = mine && /\/art\/.*\.png$/.test(u.pathname);
  if (lib || art) {
    e.respondWith((async () => {
      const c = await caches.open(ART), hit = await c.match(r);
      const get = () => fetch(r).then(res => { if (res.ok) { const copy = res.clone(); e.waitUntil(c.put(r, copy).then(() => trim(c)).catch(() => { })); } return res; });
      if (!hit) return get();
      if (art && !u.search) e.waitUntil(get().catch(() => { }));   // no version in its address: refresh it for next time
      return hit;
    })());
  } else if (mine && !/\.(glb|mp3)$/.test(u.pathname)) {
    const key = u.origin + u.pathname;
    const ask = u.searchParams.has('v') ? fetch(r) : fetch(r, { cache: 'no-cache' });   // GitHub lets phones reuse a page for 10 minutes: always ask if it changed
    e.respondWith(ask.then(res => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(V).then(c => c.put(key, copy)).catch(() => { })); } return res; })
      .catch(async err => (await caches.match(key)) || Promise.reject(err)));
  }
});
