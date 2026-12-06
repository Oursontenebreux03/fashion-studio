/**
 * Génère le service worker APRÈS `next build` (export statique dans `out/`).
 *
 * Toutes les ressources de l'application (pages HTML, données de navigation .txt,
 * JavaScript, CSS, polices, icônes) sont pré-téléchargées à l'installation :
 * l'app entière fonctionne ensuite en mode avion — pas seulement la page d'accueil.
 *
 * Outil : workbox-build (Google, MIT), exécuté localement.
 */
import { generateSW } from "workbox-build";
import { copyFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "out");

/**
 * Correctif export statique Next.js 16 : les données de pré-chargement sont écrites
 * dans `dressing/__next.dressing/__PAGE__.txt` mais le navigateur les demande sous
 * le nom `dressing/__next.dressing.__PAGE__.txt` (404 en ligne, échec hors ligne).
 * On ajoute une copie sous le nom attendu.
 */
async function flattenSegmentFiles(dir) {
  let copies = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("__next.")) {
      for (const file of await readdir(full, { recursive: true, withFileTypes: true })) {
        if (!file.isFile() || !file.name.endsWith(".txt")) continue;
        const rel = path.relative(full, path.join(file.parentPath, file.name)).split(path.sep).join(".");
        await copyFile(path.join(file.parentPath, file.name), path.join(dir, `${entry.name}.${rel}`));
        copies++;
      }
    } else {
      copies += await flattenSegmentFiles(full);
    }
  }
  return copies;
}

const flattened = await flattenSegmentFiles(outDir);
console.log(`✓ ${flattened} fichiers de pré-chargement Next.js ajoutés sous leur nom attendu`);

const { count, size, warnings } = await generateSW({
  globDirectory: outDir,
  globPatterns: ["**/*.{html,txt,js,css,woff,woff2,png,webp,svg,ico,webmanifest,json}"],
  globIgnores: ["sw.js", "sw-head.js", "workbox-*.js", "mediapipe/**", "models/**"],
  // Détourage du visage (MediaPipe, ~15 Mo) : téléchargé à la première utilisation seulement,
  // puis conservé pour fonctionner hors ligne.
  runtimeCaching: [
    {
      urlPattern: /\/(mediapipe|models)\//,
      handler: "CacheFirst",
      options: { cacheName: "detourage-visage", expiration: { maxEntries: 8 }, cacheableResponse: { statuses: [200] } },
    },
  ],
  swDest: path.join(outDir, "sw.js"),
  // Réponses aux requêtes HEAD de Next.js (doit être chargé avant les routes Workbox).
  importScripts: ["sw-head.js"],
  // URL relatives à sw.js : fonctionne aussi dans un sous-dossier (GitHub Pages).
  directoryIndex: "index.html",
  // Paramètres d'URL (?id=…, ?_rsc=…) ignorés pour retrouver la page en cache.
  ignoreURLParametersMatching: [/.*/],
  // Les fichiers /_next/static ont déjà un nom unique : inutile d'ajouter une révision.
  dontCacheBustURLsMatching: /\/_next\/static\//,
  maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
  // Page inconnue hors ligne → page « introuvable » de l'app (jamais l'erreur du navigateur).
  navigateFallback: "404.html",
  cleanupOutdatedCaches: true,
  // La mise à jour n'est activée que sur demande (bouton « Mettre à jour »).
  skipWaiting: false,
  clientsClaim: true,
  inlineWorkboxRuntime: true,
  sourcemap: false,
  mode: "production",
});

for (const w of warnings) console.warn("⚠", w);
console.log(`✓ Service worker généré : ${count} fichiers pré-cachés (${(size / 1024 / 1024).toFixed(2)} Mo)`);
