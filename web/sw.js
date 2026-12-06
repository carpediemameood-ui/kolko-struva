// Офлайн кеш: страницата и данните работят и без интернет след първото отваряне.
// Всичко се взима първо от мрежата, като винаги се пита сървъра дали има по-нов файл (cache: 'no-cache' –
// при непроменен файл отговорът е кратък „304“), за да се виждат новите цени веднага след нощното обновяване.
// Без интернет – последното запазено копие.
const CACHE = 'koshnica-v3';
const CORE = ['./', './index.html', './data.js', './promos.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = e.request.mode === 'navigate' ? fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(fresh.then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
