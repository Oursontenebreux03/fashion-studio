/**
 * Complément du service worker (chargé via importScripts par sw.js).
 *
 * Next.js envoie des requêtes HEAD vers les pages (vérification de connexion,
 * pré-chargement des routes). Workbox ne gère que GET : hors ligne, ces HEAD
 * échouaient. On y répond depuis le cache de l'application si la page y est.
 */
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "HEAD") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      url.search = "";
      const target = url.pathname.endsWith("/") ? `${url.href}index.html` : url.href;
      const cached = await caches.match(target, { ignoreSearch: true });
      if (cached) return new Response(null, { status: 200, headers: cached.headers });
      return fetch(req);
    })(),
  );
});
