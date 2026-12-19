// Offline copy of the show: after one full load the deck keeps running if the internet drops mid-show.
// One file for every scope: /sw.js runs the public show at /, /show/sw.js the presenter deck at /show/, and locally
// present.py's /sw.js runs site/ at /. build.py stamps the build version and the page's asset list into the two placeholders below.
const BASE = self.registration.scope;                 // e.g. https://host/show/
const BASE_PATH = new URL(BASE).pathname;
const PREFIX = `cg-${BASE}-`, CACHE = PREFIX + '1797653877';
const SHELL = ["./", "app.js?v=1797653877", "assets/alf-peek.webp", "assets/alf-smug.webp", "assets/aurora-blue.webp", "assets/aurora-pink.webp", "assets/branch.webp", "assets/card-lilac.webp", "assets/chip.webp", "assets/flake-a.webp", "assets/glow-floor.webp", "assets/glow-gold.webp", "assets/grain.webp", "assets/icicle-cap.webp", "assets/icicle-wide.webp", "assets/key-arrival.webp", "assets/key-cabin.webp", "assets/key-city.webp", "assets/key-finale.webp", "assets/key-games.webp", "assets/key-lake.webp", "assets/key-town.webp", "assets/key-village.webp", "assets/lead-academia.webp", "assets/lead-bernabe.webp", "assets/lead-celindro.webp", "assets/lead-deguzman.webp", "assets/lead-delacruz.webp", "assets/lead-gemoya.webp", "assets/lead-herrero.webp", "assets/lead-manalo.webp", "assets/lead-manimtim.webp", "assets/lead-mutas.webp", "assets/lead-rivas.webp", "assets/lead-vinasoy.webp", "assets/logo-aws.webp", "assets/logo-elevate.webp", "assets/logo-orunavi.webp", "assets/logo-td.webp", "assets/logo-verve-word.webp", "assets/pines.webp", "assets/pt-banana.webp", "assets/pt-math.webp", "assets/pt-ouses.webp", "assets/pt-sets.webp", "assets/qr-fahad-facebook.webp", "assets/qr-fahad-github.webp", "assets/qr-fahad-linkedin.webp", "assets/qr-slido.webp", "assets/range.webp", "assets/santa-hat.webp", "assets/seal.webp", "assets/snow-hills.webp", "assets/sp-anton.webp", "assets/sp-asi.webp", "assets/sp-carl.webp", "assets/sp-dustin.webp", "assets/sp-fahad.webp", "assets/sp-rheg.webp", "assets/stars.webp", "chapters.css?v=1797653877", "chapters.js?v=1797653877", "deck.css?v=1797653877", "egress.js?v=1797653877", "fonts.css?v=1797653877", "fonts/IntraNet-Regular.woff2", "fonts/Montserratwght.woff2", "fonts/RobotoMonowght.woff2", "live.js?v=1797653877", "opening.js?v=1797653877", "pledge.js?v=1797653877", "program.json", "ribbons.js?v=1797653877", "site.css?v=1797653877", "sky.js?v=1797653877", "vendor/gsap.min.js?v=1797653877", "vendor/three-lite.js?v=1797653877", "version.json", "wheel.js?v=1797653877"];
// The worker marks /show/ responses no-store, and present.py marks everything no-store. For the presenter deck we still
// keep an offline copy in this browser. Trade-off: a browser that loaded /show/ once can open the cached presenter deck
// (notes and Mad Gab answers) offline even after signing out. Mitigation: the first online load after signing out is redirected to /login, and that wipes this cache.
const KEEP_NO_STORE = BASE_PATH.startsWith('/show/') || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

const cacheable = res => res && res.ok && res.type === 'basic' && !res.redirected &&
  (KEEP_NO_STORE || !/no-store/i.test(res.headers.get('Cache-Control') || ''));

async function put(key, res) {
  if (cacheable(res)) await (await caches.open(CACHE)).put(key, res.clone());
  return res;
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const get = async url => (url = new URL(url, BASE).href, put(url, await fetch(new Request(url, { cache: 'reload' }))));
    const res = await get(SHELL[0]);                  // the page itself is required
    if (!cacheable(res)) throw new Error(`shell not cacheable: ${res.status}`);
    await Promise.allSettled(SHELL.slice(1).map(get)); // one missing asset must not block the rest
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(req, key) {
  const net = fetch(req).then(res => {
    if (res.type === 'opaqueredirect') caches.delete(CACHE); // signed out (sent to /login): drop the saved presenter deck
    return put(key, res);
  });
  net.catch(() => {});
  try {
    return await Promise.race([net, new Promise((_, no) => setTimeout(no, 2500))]);
  } catch {
    return (await caches.match(key, { cacheName: CACHE })) || net; // slow or offline: the saved copy, else keep waiting
  }
}

async function cacheFirst(req) {
  return (await caches.match(req, { cacheName: CACHE })) || put(req, await fetch(req));
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(BASE)) return;
  if (/^\/(admin|login|logout)(\/|$)/.test(url.pathname)) return;
  const rel = url.pathname.slice(BASE_PATH.length);
  if (/^show(\/|$)/.test(rel)) return;               // the presenter deck's own scope, never the public one's
  if (req.mode === 'navigate') {
    // the deck page only; a redirect to /login (signed out) comes back as-is and is never cached
    if (rel === '' || rel === 'index.html') e.respondWith(networkFirst(req, BASE));
  } else if (rel === 'program.json') {
    e.respondWith(networkFirst(req, url.href));
  } else if ((url.searchParams.has('v') || /^(fonts|assets)\//.test(rel)) && !rel.endsWith('.mp4')) { // the cover reel streams in ranges: leave it to the network
    e.respondWith(cacheFirst(req));
  }
});
