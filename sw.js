// Keeps a full copy on the phone, so the map opens inside the mosque with no signal.
// Makkah and Madinah each have their own copy, so saving one never throws away the other.
const NAME = 'haram-map-v4-', box = (req) => NAME + (/madinah/.test(req.url || req) || /madinah/.test(req.referrer || '') ? 'madinah' : 'makkah');
const put = async (req, res, where = box(req)) => { if (res.ok && res.type === 'basic' && !res.redirected) (await caches.open(where)).put(req, res.clone()); return res; };
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('haram-map-') && !k.startsWith(NAME)) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data?.keep) e.waitUntil((async () => {
  const where = NAME + (e.data.city ?? 'makkah'), c = await caches.open(where), want = new Set(e.data.keep.map((u) => new URL(u, location.href).href));
  const ok = await Promise.all([...want].map(async (u) => (await c.match(u, { ignoreVary: true })) || fetch(u).then((r) => put(u, r, where)).then((r) => r.ok).catch(() => false)));
  if (!ok.every(Boolean)) return; // a weak signal cut it short: keep the old copy and finish next time
  for (const r of await c.keys()) if (!want.has(r.url)) await c.delete(r, { ignoreVary: true });
  e.source?.postMessage({ saved: true });
})()); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // ignoreVary: some hosts mark files as differing per site; ours never do
  const fixed = /\/assets\//.test(u.pathname) || u.searchParams.has('v'); // the name changes when the content does
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: page, ignoreVary: true });
    if (fixed && hit) return hit;
    const net = fetch(e.request).then((r) => put(page ? u.origin + u.pathname : e.request, r));
    if (!hit) return net.catch(async (err) => (await caches.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? Promise.reject(err));
    e.waitUntil(net.catch(() => {}));
    if (page) return Promise.race([net.catch(() => hit), new Promise((ok) => setTimeout(() => ok(hit), 2500))]);
    return hit;
  })());
});
