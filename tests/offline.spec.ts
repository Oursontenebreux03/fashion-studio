import { skipWelcome } from "./helpers";
import { expect, test, type Page } from "@playwright/test";

/**
 * Vérifie que l'application fonctionne réellement en mode avion :
 * ouverture, navigation dans toutes les rubriques, lecture/écriture des données,
 * persistance après rechargement — sans aucune erreur JavaScript.
 */

const ROUTES = [
  { path: "/", nav: "Accueil", heading: /Bonjour|Bonsoir/ },
  { path: "/dressing/", nav: "Dressing", heading: "Mon dressing" },
  { path: "/tenues/", nav: "Tenues", heading: "Tenues" },
  { path: "/generateur/", nav: "Créer", heading: "Générateur" },
  { path: "/calendrier/", nav: "Agenda", heading: "Calendrier" },
  { path: "/cabine/", nav: "Cabine", heading: "Cabine" },
];

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Première visite en ligne : attend que le service worker ait tout mis en cache et contrôle la page. */
async function installOnline(page: Page) {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }),
      );
    }
  });
}

test("l'application fonctionne entièrement hors connexion", async ({ page, context }) => {
  const errors = trackErrors(page);
  await installOnline(page);

  // Premier lancement : saisie du prénom (écriture dans IndexedDB).
  await page.getByLabel("Comment vous appelez-vous ?").fill("Camille");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Camille");

  // ✈️ Mode avion.
  await context.setOffline(true);

  // Rechargement complet hors ligne : l'app s'ouvre et les données sont toujours là.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Camille");
  await expect(page.getByText("Hors ligne").first()).toBeVisible();

  // Navigation dans chaque rubrique via la barre du bas (navigation côté client).
  for (const r of ROUTES) {
    await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: r.nav }).click();
    await expect(page).toHaveURL(new RegExp(`${r.path.replace(/\//g, "\\/")}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(r.heading);
  }

  // Ouverture directe de chaque page (comme depuis l'icône ou un lien) hors ligne.
  for (const r of ROUTES) {
    await page.goto(r.path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(r.heading);
  }

  // Les catégories par défaut sont lues depuis la base locale.
  await page.goto("/dressing/categories/");
  await expect(page.getByText("Vestes & manteaux")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Monter / })).toHaveCount(7);

  // Écriture hors ligne puis persistance.
  await page.goto("/profil/");
  await page.getByRole("button", { name: "Modifier le prénom" }).click();
  await page.getByRole("textbox", { name: "Prénom", exact: true }).fill("Camille B.");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByTestId("profile-name")).toHaveText("Camille B.");
  await page.reload();
  await expect(page.getByTestId("profile-name")).toHaveText("Camille B.");

  // Page inconnue hors ligne : page de l'app, pas l'erreur du navigateur.
  await page.goto("/page-inexistante/");
  await expect(page.getByRole("heading", { name: "Cette page n'existe pas" })).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});

test("les données persistent après fermeture et réouverture de l'app", async ({ page, context }) => {
  await installOnline(page);
  await page.getByLabel("Comment vous appelez-vous ?").fill("Léa");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Léa");

  // « Fermer » l'app : on ferme l'onglet, puis on rouvre une page neuve, hors ligne.
  await context.setOffline(true);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.getByRole("heading", { level: 1 })).toContainText("Léa");
  await expect(reopened.getByTestId("stat-Catégories")).toHaveText("7");
});

test("le manifest permet l'installation", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBeTruthy();
  for (const icon of manifest.icons) {
    expect((await request.get(`/${icon.src}`)).ok(), icon.src).toBeTruthy();
  }
});

test("aucune erreur en ligne (pas de fichier manquant)", async ({ page }) => {
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  for (const r of ROUTES) {
    await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: r.nav }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(r.heading);
  }
  await page.waitForTimeout(500);
  expect(errors, errors.join("\n")).toEqual([]);
});
