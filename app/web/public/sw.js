// The previous app installed a service worker (offline cache) at this address. This one replaces it once: it clears
// every cache, unregisters itself and reloads open pages, so the browser shows the current app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
