/*
 * Offline gebruik. Met internet komt altijd de nieuwste versie binnen; zonder
 * internet, of als het te lang duurt, komt de app uit de opslag van de telefoon.
 */
const OPSLAG = 'geroezemoes-1';
const WACHT = 2500; // milliseconden
const BESTANDEN = [
  './', 'stijl.css', 'geluiden.js', 'mixen.js', 'speler.js', 'app.js', 'manifest.webmanifest',
  'lettertypen/figtree.woff2', 'lettertypen/grandstander.woff2',
  'iconen/192.png', 'iconen/512.png', 'iconen/maskable.png', 'iconen/apple.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(OPSLAG)
    .then((c) => c.addAll(BESTANDEN.map((b) => new Request(b, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Andere apps op hetzelfde domein delen deze opslag, dus alleen eigen oude versies weg.
  e.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n.startsWith('geroezemoes-') && n !== OPSLAG).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const sleutel = request.mode === 'navigate' ? './' : request;
  const net = fetch(request.url, { cache: 'no-cache' }).then(async (antwoord) => {
    if (antwoord.ok) await (await caches.open(OPSLAG)).put(sleutel, antwoord.clone());
    return antwoord;
  });
  const opslag = () => caches.open(OPSLAG).then((c) => c.match(sleutel, { ignoreSearch: true }));
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const teLaat = new Promise((los) => setTimeout(los, WACHT));
    const eerst = await Promise.race([net.catch(() => null), teLaat]);
    if (eerst?.ok) return eerst;
    return (await opslag()) || net;
  })());
});
