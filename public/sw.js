// Allelon service worker: lets the app open and show saved content without a connection.
// Bump VERSION on any change to this file so old caches are cleaned up.
const VERSION = "allelon-v1";
const SHELL = ["/", "/manifest.json", "/icon.png"];

// Third-party files the page needs to boot (Supabase library, fonts) and Bible text.
const ASSET_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];
const BIBLE_HOSTS = ["bible.helloao.org", "bible-api.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheable(res) {
  return res && (res.ok || res.type === "opaque");
}

async function networkFirst(request, { timeoutMs = 0, fallbackUrl = null } = {}) {
  const cache = await caches.open(VERSION);
  try {
    let res;
    if (timeoutMs) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try { res = await fetch(request, { signal: ctrl.signal }); } finally { clearTimeout(timer); }
    } else {
      res = await fetch(request);
    }
    if (cacheable(res)) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(request)) || (fallbackUrl && (await cache.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  const refresh = fetch(request)
    .then((res) => { if (cacheable(res)) cache.put(request, res.clone()); return res; })
    .catch(() => null);
  return hit || (await refresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname === "/sw.js") return; // always let the browser check for a new worker
    if (url.pathname.startsWith("/api/esv")) {
      event.respondWith(networkFirst(request));
    } else if (request.mode === "navigate") {
      event.respondWith(networkFirst(request, { timeoutMs: 4000, fallbackUrl: "/" }));
    } else {
      event.respondWith(staleWhileRevalidate(request));
    }
    return;
  }

  if (ASSET_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request));
  } else if (BIBLE_HOSTS.includes(url.hostname)) {
    event.respondWith(networkFirst(request));
  }
  // Everything else (Supabase data, voice memos) goes straight to the network.
});
