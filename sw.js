const CACHE = "hunter-notes-v30";
const STATIC_ASSETS = [
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(STATIC_ASSETS))
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    Promise.all([
      caches.keys().then(keys =>
        Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
      ),
      self.clients.claim()
    ])
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isHtml =
    request.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith("/");

  // HTML must always prefer the network. This prevents an old scan.html
  // from sticking around after an update on iPhone/PWA.
  if (isHtml) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .catch(() => caches.match(request))
        .then(response =>
          response || new Response("オフラインです。", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          })
        )
    );
    return;
  }

  // Icons/manifest can stay cache-first.
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response && response.ok && url.origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

// v26: Web Push. The Edge Function (send-push) sends a JSON payload
// { title, body, url, tag } when hunter_history gets a new row.
self.addEventListener("push", event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "ハンターノート更新入ったよ！⭐️";
  const options = {
    body: data.body || "新しい変更があります",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: data.tag || "hunter-notes-update",
    data: { url: data.url || "./index.html?v=30#historyPanel" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  // v30: data.url points at the changed hunter (?focus=<id>) or, for
  // photo changes, straight at that hunter's image page.
  const target = new URL(
    (event.notification.data && event.notification.data.url) || "./index.html?v=30#historyPanel",
    self.location.href
  ).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clients => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          if ("navigate" in client) {
            return client.navigate(target)
              .then(c => (c || client).focus())
              .catch(() => client.focus());
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});

// If the browser rotates the subscription, re-subscribe with the same
// options and let the page re-save it on next visit.
self.addEventListener("pushsubscriptionchange", event => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (!options) return;
  event.waitUntil(
    self.registration.pushManager.subscribe(options).catch(() => {})
  );
});
