const CACHE_NAME = 'yepper-pwa-v2';
const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('yepper-pwa-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#111111"><title>Offline · Yepper</title>'
    + '<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#111 radial-gradient(rgba(255,255,255,.07) 1px,transparent 1px) 0 0/22px 22px;color:#fff;font:15px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center}'
    + 'main{max-width:420px}.art{position:relative;display:inline-flex;margin-bottom:32px}.big{display:flex;align-items:center;justify-content:center;width:132px;height:104px;border-radius:30px 30px 30px 8px;background:#1090C8;animation:bob 5s ease-in-out infinite}'
    + '.small{position:absolute;right:-28px;bottom:-16px;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:14px 14px 4px 14px;background:#1F1F1F;box-shadow:0 0 0 4px #111}.small i{width:10px;height:10px;border-radius:50%;background:#F59E0B}'
    + '.eye{margin:0 0 12px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#999}h1{margin:0;font-size:40px;line-height:1.02;letter-spacing:-.04em}p.b{margin:16px auto 0;max-width:340px;color:#999}'
    + 'button{margin-top:32px;height:42px;padding:0 18px;border:0;border-radius:10px 10px 10px 3px;background:#E8472B;color:#fff;font:700 14px system-ui,sans-serif;cursor:pointer}'
    + '@keyframes bob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-6px) rotate(1deg)}}@media (prefers-reduced-motion:reduce){.big{animation:none}}</style>'
    + '<main><div class="art" aria-hidden="true"><div class="big"><svg width="46" height="46" viewBox="0 0 256 256" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"><line x1="48" y1="40" x2="208" y2="216"/><path d="M25 98a151 151 0 0 1 61-30"/><path d="M231 98a152 152 0 0 0-110-34"/><path d="M59 133a103 103 0 0 1 43-23"/><path d="M197 133a103 103 0 0 0-37-21"/><circle cx="128" cy="196" r="12" fill="#fff" stroke="none"/></svg></div><span class="small"><i></i></span></div>'
    + '<p class="eye">No connection</p><h1>You’re offline.</h1><p class="b">Yepper couldn’t reach the network. Check your Wi-Fi or mobile data and try again.</p><button onclick="location.reload()">Try again</button></main></html>',
    {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    },
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Page and API requests always go to the network. Authenticated pages and
  // private API data are intentionally never stored in the service-worker cache.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => offlinePage()));
    return;
  }

  if (!url.pathname.startsWith('/icons/')) return;
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }),
  );
});
