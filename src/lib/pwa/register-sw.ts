/**
 * Enregistrement du service worker (généré au build par scripts/build-sw.mjs).
 *
 * Stratégie de mise à jour : une nouvelle version s'installe en arrière-plan
 * mais n'est activée QUE si l'utilisatrice accepte (« Mettre à jour »).
 * Les données IndexedDB ne sont jamais touchées par une mise à jour.
 */

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function registerServiceWorker(onUpdateReady: (apply: () => void) => void): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  // En développement : pas de cache, on retire un éventuel ancien service worker.
  if (process.env.NODE_ENV !== "production") {
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
    return;
  }

  // Recharger uniquement après une mise à jour demandée (pas lors de la toute
  // première installation, où le service worker prend simplement le contrôle).
  let updateRequested = false;
  const notify = (worker: ServiceWorker) => {
    onUpdateReady(() => {
      updateRequested = true;
      worker.postMessage({ type: "SKIP_WAITING" });
    });
  };

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !updateRequested) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
    .then((reg) => {
      // Une version attend déjà (ex. téléchargée lors d'une visite précédente).
      if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);

      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          // "installed" + page déjà contrôlée = mise à jour (et non première installation).
          if (installing.state === "installed" && navigator.serviceWorker.controller) notify(installing);
        });
      });

      // Vérifie les mises à jour au retour sur l'app, si une connexion existe.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && navigator.onLine) reg.update().catch(() => {});
      });
    })
    .catch(() => {
      // Hors ligne ou navigateur non compatible : l'app continue de fonctionner.
    });
}
