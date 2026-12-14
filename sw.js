const CACHE = "lovemail-postcards-v8";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./style.css",
  "./assets/supabase.js",
  "./supabase-config.js",
  "./cards.js",
  "./app.js",
  "./privacy.js",
  "./photos.js",
  "./premium.js",
  "./premium/gold-cats.webp",
  "./premium/gold-polar.webp",
  "./premium/gold-rose.webp",
  "./premium/gold-sails.webp",
  "./premium/gold-sakura.webp",
  "./assets/grain.svg",
  "./assets/lora-cyrillic-600-normal.woff2",
  "./assets/lora-latin-600-normal.woff2",
  "./assets/manrope-cyrillic-wght-normal.woff2",
  "./assets/manrope-latin-wght-normal.woff2",
  "./assets/marck-script-cyrillic-400-normal.woff2",
  "./assets/marck-script-latin-400-normal.woff2",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("lovemail-") && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    fetch(request, { cache: "no-store" }).catch(async () => {
      const cache = await caches.open(CACHE);
      return (
        (await cache.match(request)) ||
        (request.mode === "navigate" ? await cache.match("./index.html") : Response.error())
      );
    }),
  );
});
