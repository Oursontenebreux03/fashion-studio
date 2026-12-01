import type { NextConfig } from "next";
import pkg from "./package.json";

/**
 * Export 100 % statique : l'application n'a besoin d'aucun serveur.
 * Le dossier `out/` peut être hébergé gratuitement (GitHub Pages, Cloudflare Pages…)
 * puis tout fonctionne hors connexion grâce au service worker (`scripts/build-sw.mjs`).
 *
 * NEXT_PUBLIC_BASE_PATH permet d'héberger l'app dans un sous-dossier
 * (ex. GitHub Pages : "/fashion-studio"). Laisser vide en local.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  // Développement : autorise un téléphone du réseau local (Wi-Fi) à charger l'app.
  // Sans cela, Next.js bloque le JavaScript et les pages restent vides sur le téléphone.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version, NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
