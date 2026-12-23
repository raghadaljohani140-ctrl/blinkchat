// Keeps the app's own files on the phone so it opens at once, and shows notifications. Photos, messages and answers from the server are never kept here.
<<<<<<< HEAD
const CACHE = 'blink-e3a20f2158', SHELL = ["/","/app-PE6N4PDI.js","/app-BJ4YW26Y.css","/fonts/plex-arabic-regular.woff","/fonts/plex-arabic-bold.woff","/brand/wordmark.svg","/brand/wordmark-dark.svg","/brand/icon.svg","/brand/b-mark.svg","/art/cover.jpg"];
=======
const CACHE = 'blink-bfaacdbf5e', SHELL = ["/","/app-DT5ZMJ7A.js","/app-NHX4AFMO.css","/fonts/plex-arabic-regular.woff","/fonts/plex-arabic-bold.woff","/brand/wordmark.svg","/brand/wordmark-dark.svg","/brand/icon.svg","/brand/b-mark.svg","/art/cover.jpg"];
>>>>>>> 30b01c30d404495ce8306efd769f1b8983fe005e
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(api|media|admin|healthz)/.test(u.pathname)) return;
  if (e.request.mode === 'navigate') { const net = fetch(e.request); e.respondWith(Promise.race([net, new Promise((ok, no) => { setTimeout(no, 1200); })]).catch(() => caches.match('/').then((r) => r || net))); return; } // a slow network does not hold the app back
  if (/^\/(fonts|brand|art)\/|-[A-Z0-9]{8}\.(js|css)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((x) => { if (x.ok) { const c = x.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); } return x; })));
});
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch { d = { title: 'BLINKCHAT', body: 'عندك جديد' }; } e.waitUntil(self.registration.showNotification(d.title || 'BLINKCHAT', { body: d.body || '', icon: '/brand/icon-192.png', badge: '/brand/badge.png', tag: d.tag, renotify: !!d.tag, data: { link: d.link || '/' }, dir: 'rtl', lang: 'ar', requireInteraction: /^call/.test(d.tag || '') && !/فائتة/.test(d.body || '') })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const link = e.notification.data?.link || '/'; e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const c = l.find((x) => !/\/admin/.test(x.url)); if (c) { c.postMessage({ link }); return c.focus(); } return self.clients.openWindow(link); })); });
