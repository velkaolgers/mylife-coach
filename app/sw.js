/* Deep Rest service worker: makes the app open and play without internet.
   - App files: cached on install, served cache-first, refreshed in the background.
   - Audio: served from the 'deeprest-audio' cache when saved on the phone (with Range
     support, which iPhone Safari needs to play and seek), otherwise from the network.
   Live note: signed R2 URLs carry a changing ?token=, so audio is matched ignoring the query. */
const SHELL = 'deeprest-shell-v27';
const AUDIO = 'deeprest-audio';
const FONTS = 'deeprest-fonts';
const SHELL_FILES = [
  './', 'index.html', 'app.css', 'live.js', 'app.js', 'manifest.webmanifest',
  'img/logo.png', 'img/sleep-deep-rest.jpg', 'img/sleep-white-pillows.jpg', 'img/sleep-woman-white-curly-2.jpg', 'img/sleep-man-white-3.jpg', 'img/sleep-man-blue.jpg', 'img/icon-180.png', 'img/icon-192.png', 'img/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('deeprest-shell-') && k !== SHELL).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

async function audioResponse(req) {
  const cache = await caches.open(AUDIO);
  const u = new URL(req.url);
  const hit = await cache.match(u.origin + u.pathname, { ignoreSearch: true });
  if (!hit) return fetch(req);
  const range = req.headers.get('range');
  if (!range) return hit;
  const buf = await hit.arrayBuffer();
  const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : size - 1;
  if (!m[1] && m[2]) { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  const isAudio = (url.origin === location.origin && url.pathname.includes('/audio/'))
    || (url.hostname === 'deep-rest-audio.velkaolgers.workers.dev' && /\.(m4a|mp3)$/.test(url.pathname));
  if (isAudio) {
    e.respondWith(audioResponse(req));
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  if (url.origin === location.origin) {
    // cache first, refresh in the background so the next open has the newest version
    e.respondWith(caches.open(SHELL).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
      const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
