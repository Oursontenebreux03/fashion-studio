import { defineConfig, devices } from "@playwright/test";

/** Vérifie l'app servie dans un sous-dossier, comme sur GitHub Pages. */
export default defineConfig({
  testDir: "./tests-subpath",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4174/fashion-studio/", locale: "fr-FR" },
  projects: [{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npx serve .subpath-preview -l 4174 --no-clipboard",
    url: "http://localhost:4174/fashion-studio/",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
