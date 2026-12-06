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
  // A notification without an explicit destination is informational only.
  if (typeof targetUrl !== "string" || !targetUrl.trim()) return;

  let destination;
  try {
    destination = new URL(targetUrl, self.location.origin);
  } catch {
    return;
  }
  if (destination.protocol !== "https:") return;

  event.waitUntil((async () => {
    if (destination.origin === self.location.origin) {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.navigate(destination.href);
          return client.focus();
        }
      }
    }
    return self.clients.openWindow(destination.href);
  })());
});
