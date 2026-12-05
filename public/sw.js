self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Deliberately do not cache customer card pages: they contain live loyalty
// balances and private bearer-link data that must not be stored offline.
self.addEventListener("fetch", () => {});
