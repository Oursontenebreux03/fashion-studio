import { expect, test, type Page } from "@playwright/test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { readFile } from "node:fs/promises";
import { garmentPhoto, installOnline, trackErrors, skipWelcome } from "./helpers";

/**
 * Phase 2 — dressing complet, joué intégralement EN MODE AVION :
 * ajout avec photo, détourage, couleurs, filtres, fiche, modification,
 * thème sombre, sauvegarde ZIP, suppression, restauration, retour arrière.
 */

async function addItem(page: Page, name: string) {
  await page.goto("/dressing/nouveau/");
  await page.getByTestId("input-file").setInputFiles({ name: "pull.jpg", mimeType: "image/jpeg", buffer: await garmentPhoto() });
  // Couleur détectée automatiquement sur la photo.
  const primary = page.getByRole("group", { name: "Couleur principale" });
  await expect(primary.getByRole("button", { name: "Rouge", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Détourage : le fond uni est retiré automatiquement.
  await page.getByRole("button", { name: "Détourer" }).click();
  await page.getByRole("button", { name: "Fond uni automatique, puis retouches" }).click();
  await expect(page.getByTestId("cutout-canvas")).toBeVisible();
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByText("Détouré", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Pull", exact: true }).click();
  await page.getByRole("button", { name: "Hiver" }).click();
  await page.getByRole("button", { name: "Chic", exact: true }).click();
  await page.getByLabel("Nom").fill(name);
  await page.getByLabel("Marque").fill("Maison Test");
  await page.getByLabel("Prix d'achat (€)").fill("49,90");
  await page.getByRole("button", { name: "Ajouter à mon dressing" }).click();
  await expect(page.getByTestId("item-name")).toHaveText(name);
}

test("dressing complet hors connexion : ajout, détourage, filtres, sauvegarde, restauration", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);

  await context.setOffline(true); // ✈️

  // --- Ajout ---
  await addItem(page, "Pull rouge test");
  await expect(page.getByText("Rouge").first()).toBeVisible();
  await expect(page.getByText("Hiver")).toBeVisible();

  // La photo détourée s'affiche réellement.
  const photo = page.locator("main img").first();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // Porté aujourd'hui + coût par utilisation.
  await page.getByRole("button", { name: "Porté aujourd'hui" }).click();
  await expect(page.getByText("1 fois")).toBeVisible();
  await expect(page.getByText("Coût par utilisation")).toBeVisible();

  // --- Galerie et filtres ---
  await page.goto("/dressing/");
  await expect(page.getByTestId("item-card")).toHaveCount(1);
  await page.getByLabel("Rechercher").fill("introuvable");
  await expect(page.getByText("Aucun résultat")).toBeVisible();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await expect(page.getByTestId("item-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByRole("group", { name: "Filtrer par couleur" }).getByRole("button", { name: "Bleu", exact: true }).click();
  await page.getByRole("button", { name: /^Voir 0 pièce/ }).click();
  await expect(page.getByText("Aucun résultat")).toBeVisible();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();

  // Persistance après rechargement hors ligne (photo comprise).
  await page.reload();
  await expect(page.getByTestId("item-card")).toHaveCount(1);
  const thumb = page.getByTestId("item-card").locator("img");
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // --- Modification ---
  await page.getByTestId("item-card").click();
  await page.getByRole("link", { name: "Modifier" }).click();
  await page.getByLabel("Nom").fill("Pull rouge préféré");
  await page.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(page.getByTestId("item-name")).toHaveText("Pull rouge préféré");

  // --- Catégorie personnalisée ---
  await page.goto("/dressing/categories/");
  await page.getByRole("button", { name: "Nouvelle catégorie" }).first().click();
  await page.getByLabel("Nom").fill("Maillots de bain");
  await page.getByLabel("Nouveau type").fill("Bikini");
  await page.getByRole("button", { name: "Ajouter le type" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Maillots de bain")).toBeVisible();

  // --- Mode sombre (persiste au redémarrage) ---
  await page.goto("/profil/");
  await page.getByRole("radio", { name: "Sombre" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // --- Sauvegarde ZIP ---
  await page.getByTestId("link-backup").click();
  await page.getByRole("button", { name: "Sauvegarder mon dressing" }).click();
  await expect(page.getByTestId("backup-ready")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Enregistrer le fichier" }).click();
  const download = await downloadPromise;
  const zipPath = await download.path();
  expect(download.suggestedFilename()).toMatch(/^fashion-studio-\d{4}-\d{2}-\d{2}\.zip$/);
  await expect(page.getByTestId("last-backup")).toContainText("Dernière sauvegarde");

  // Contenu de l'archive : manifest, données et 3 images (originale, détourée, miniature).
  const zip = unzipSync(new Uint8Array(await readFile(zipPath)));
  const manifest = JSON.parse(strFromU8(zip["manifest.json"]));
  expect(manifest.counts.items).toBe(1);
  expect(manifest.counts.images).toBe(3);
  expect(manifest.counts.categories).toBe(8);
  expect(Object.keys(zip).filter((f) => f.startsWith("images/"))).toHaveLength(3);

  // --- Suppression ---
  await page.goto("/dressing/");
  await page.getByTestId("item-card").click();
  await page.getByRole("button", { name: "Supprimer ce vêtement" }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(page.getByText("Commencez votre dressing")).toBeVisible();

  // --- Restauration ---
  await page.goto("/profil/sauvegarde/");
  await page.getByTestId("input-restore").setInputFiles(zipPath);
  await expect(page.getByTestId("restore-summary")).toContainText("1 vêtement");
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(page).toHaveURL(/\/dressing\/$/);
  await expect(page.getByTestId("item-card")).toHaveCount(1);
  await expect(page.getByText("Pull rouge préféré")).toBeVisible();
  await expect(page.getByText("Maillots de bain")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // Copie de sécurité disponible (état d'avant restauration = dressing vide).
  await page.goto("/profil/sauvegarde/");
  await page.getByRole("button", { name: /Revenir à l'état d'avant/ }).click();
  await page.getByRole("button", { name: "Rétablir" }).click();
  await expect(page.getByText("Actuellement : 0 vêtement")).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});

test("une sauvegarde corrompue ou étrangère est refusée sans rien modifier", async ({ page, context }) => {
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true);
  await addItem(page, "Pièce à protéger");

  await page.goto("/profil/sauvegarde/");
  await page.getByRole("button", { name: "Sauvegarder mon dressing" }).click();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Enregistrer le fichier" }).click();
  const zipPath = await (await dl).path();

  // 1. Fichier qui n'est pas un ZIP.
  await page.getByTestId("input-restore").setInputFiles({ name: "photo.zip", mimeType: "application/zip", buffer: Buffer.from("pas un zip") });
  await expect(page.locator("main [role=alert]")).toContainText("n'est pas une archive ZIP valide");

  // 2. Données modifiées après coup : l'empreinte ne correspond plus.
  const files = unzipSync(new Uint8Array(await readFile(zipPath)));
  const data = JSON.parse(strFromU8(files["data.json"]));
  data.tables.items[0].name = "Falsifié";
  files["data.json"] = strToU8(JSON.stringify(data));
  await page.getByTestId("input-restore").setInputFiles({ name: "modifie.zip", mimeType: "application/zip", buffer: Buffer.from(zipSync(files)) });
  await expect(page.locator("main [role=alert]")).toContainText("endommagé");

  // 3. Archive ZIP quelconque.
  await page
    .getByTestId("input-restore")
    .setInputFiles({ name: "autre.zip", mimeType: "application/zip", buffer: Buffer.from(zipSync({ "notes.txt": strToU8("bonjour") })) });
  await expect(page.locator("main [role=alert]")).toContainText("manifest.json");

  // Rien n'a bougé.
  await page.goto("/dressing/");
  await expect(page.getByText("Pièce à protéger")).toBeVisible();
});
