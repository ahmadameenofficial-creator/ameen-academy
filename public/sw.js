// Cache anonymous offline fallback and immutable/static public assets only.
const CACHE = "ameen-v2";
const OFFLINE_URL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      const request = new Request(new URL(OFFLINE_URL, self.location.origin), {
        credentials: "omit",
        cache: "reload",
      });
      const response = await fetch(request);
      if (response.ok && !response.redirected) await cache.put(OFFLINE_URL, response);
    } catch {
      // An offline first install must not prevent push from becoming available later.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => /^ameen-v\d+$/.test(key) && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Never store account pages, forms, private conversations or personalized HTML.
    event.respondWith(fetch(request).catch(async () =>
      (await (await caches.open(CACHE)).match(OFFLINE_URL)) || Response.error()
    ));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || /^\/images\/icon-(?:192|512)\.png$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && !response.redirected) await cache.put(request, response.clone()).catch(() => {});
      return response;
    })());
  }
});

function safeNotificationTarget(link) {
  if (typeof link !== "string" || !link.startsWith("/") || link.startsWith("//") || link.includes("\\")) {
    return new URL("/", self.location.origin).href;
  }
  const target = new URL(link, self.location.origin);
  return target.origin === self.location.origin ? target.href : new URL("/", self.location.origin).href;
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    const decoded = event.data?.json();
    if (decoded && typeof decoded === "object") data = decoded;
  } catch {
    // A malformed payload falls back to a generic notification.
  }

  const title = typeof data.title === "string" && data.title ? data.title : "أكاديمية أمين";
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/images/icon-192.png",
    badge: "/images/icon-192.png",
    dir: "rtl",
    lang: "ar",
    data: { link: typeof data.link === "string" ? data.link : "/" },
  };
  if (typeof data.tag === "string") options.tag = data.tag;
  if (options.tag && data.urgent === true) options.renotify = true;
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = safeNotificationTarget(event.notification.data?.link);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const sameOrigin = windows.filter((win) => new URL(win.url).origin === self.location.origin);
    const exact = sameOrigin.find((win) => win.url === target);
    if (exact) {
      try { return await exact.focus(); } catch { /* try opening instead */ }
    } else if (sameOrigin[0]) {
      try {
        const moved = await sameOrigin[0].navigate(target);
        if (moved) return await moved.focus();
      } catch { /* try opening instead */ }
    }
    return self.clients.openWindow(target);
  })());
});
