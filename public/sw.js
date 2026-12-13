self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Do not cache customer card pages: they contain private bearer-link data.
self.addEventListener("fetch", () => {});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = typeof payload.title === "string" ? payload.title : "Fidigo";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "",
    icon: typeof payload.icon === "string" ? payload.icon : "/logo-symbole-only.svg",
    badge: typeof payload.icon === "string" ? payload.icon : "/logo-symbole-only.svg",
    data: { url: typeof payload.url === "string" && payload.url.trim() ? payload.url : null },
    tag: typeof payload.tag === "string" ? payload.tag : "fidigo-campaign",
    renotify: false,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url;
  if (typeof targetUrl !== "string" || !targetUrl.trim()) return;

  let destination;
  try {
    destination = new URL(targetUrl, self.location.origin);
  } catch {
    return;
  }

  // Notification destinations must stay on Fidigo's own origin.
  if (destination.protocol !== "https:" || destination.origin !== self.location.origin) return;

  event.waitUntil((async () => {
    try {
      // Prefer focusing an already-open copy of this exact destination. This
      // avoids creating duplicate tabs when Android has the page in the task
      // switcher, while never hijacking a merchant dashboard or customer card.
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((client) => {
        try {
          const current = new URL(client.url);
          return current.origin === destination.origin && current.pathname === destination.pathname;
        } catch {
          return false;
        }
      });

      if (existing) {
        await existing.focus();
        return;
      }

      await self.clients.openWindow(destination.href);
    } catch (error) {
      // Keep the rejection visible to the browser's event lifecycle rather
      // than silently pretending that navigation succeeded.
      throw error;
    }
  })());
});
