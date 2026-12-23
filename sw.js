// Lets the teacher site open without a signal, for marking attendance. Only the site's own files are kept: never a reply of the server.
// shortcut: files of older versions stay in the cache, delete them here if the site is updated so often that it matters.
const CACHE = 'class-records', PAGE = new URL('./', self.registration.scope).href, WAIT = 5000;

/** Keeps the page only once all its files are kept too, or it would open broken. */
async function keep(page) {
  const cache = await caches.open(CACHE), text = await page.clone().text();
  const files = [...text.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], PAGE).href);
  await Promise.all(files.map(async (f) => { if (!(await cache.match(f))) await cache.add(f); }));
  await cache.put(PAGE, page);
}
const kept = async (url) => (await caches.open(CACHE)).match(url);

self.addEventListener('install', (e) => e.waitUntil(fetch(PAGE, { cache: 'no-cache' }).then((page) => { if (!page.ok) throw new Error('no page'); return keep(page); }).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(PAGE)) return;
  if (url.startsWith(PAGE + 'assets/')) { // the name of these files changes with their content
    e.respondWith(kept(url).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(url, copy)).catch(() => {})); }
      return r;
    })));
  } else if (e.request.mode === 'navigate' && (url === PAGE || url === PAGE + 'index.html')) { // the newest page, unless the signal is too weak
    const online = fetch(e.request).then((r) => {
      if (r.ok) e.waitUntil(keep(r.clone()).catch(() => {}));
      return r;
    });
    const late = new Promise((done) => setTimeout(done, WAIT)).then(() => kept(PAGE)).then((hit) => hit || online);
    e.respondWith(Promise.race([online, late]).catch(async (x) => { const hit = await kept(PAGE); if (hit) return hit; throw x; }));
  }
});
