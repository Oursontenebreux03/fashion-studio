import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout sur la version de production (dossier `out/`).
 * Lancer : npm run build && npm run test:offline
 */
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    locale: "fr-FR", // l'interface suit la langue du navigateur
    trace: "retain-on-failure",
  },
  projects: [{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npm run preview",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
