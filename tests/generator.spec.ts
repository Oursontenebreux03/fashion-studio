import { expect, test } from "@playwright/test";
import { installOnline, seedWardrobe, trackErrors, skipWelcome } from "./helpers";

/** Phase 3 — générateur de tenues, joué en mode avion. */

const WARDROBE = [
  { id: "top-blanc", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise" },
  { id: "top-rouge", name: "Pull rouge", categoryId: "cat-hauts", primaryColor: "rouge", subcategory: "Pull" },
  { id: "bas-jean", name: "Jean droit", categoryId: "cat-bas", primaryColor: "jean", subcategory: "Jean" },
  { id: "bas-noir", name: "Pantalon noir", categoryId: "cat-bas", primaryColor: "noir", subcategory: "Pantalon" },
  { id: "sh-baskets", name: "Baskets blanches", categoryId: "cat-chaussures", primaryColor: "blanc", subcategory: "Baskets" },
  { id: "sh-bottines", name: "Bottines marron", categoryId: "cat-chaussures", primaryColor: "marron", subcategory: "Bottines" },
  { id: "manteau", name: "Manteau camel", categoryId: "cat-vestes", primaryColor: "camel", subcategory: "Manteau" },
  { id: "sac", name: "Sac noir", categoryId: "cat-sacs", primaryColor: "noir" },
];

test("générateur hors connexion : verrous, relance partielle, exclusion, idées, autour d'une pièce", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);

  // Tenue du jour sur l'accueil.
  await expect(page.getByTestId("today-suggestion").getByRole("link", { name: /Ajuster/ })).toBeVisible();

  // --- Une tenue complète ---
  await page.goto("/generateur/");
  const board = page.getByTestId("look-board");
  await expect(board).toBeVisible();
  await expect(page.getByTestId("piece-top")).toBeVisible();
  await expect(page.getByTestId("piece-bottom")).toBeVisible();
  await expect(page.getByTestId("piece-shoes")).toBeVisible();
  await expect(page.getByTestId("reasons")).not.toBeEmpty();

  // Verrouiller le bas : il reste identique après plusieurs relances.
  const bottom = await page.getByTestId("piece-name-bottom").textContent();
  await page.getByRole("button", { name: "Verrouiller bas" }).click();
  for (let i = 0; i < 6; i++) {
    await page.getByRole("button", { name: /Nouvelle proposition \(1 verrouillée\)/ }).click();
    await expect(page.getByTestId("piece-name-bottom")).toHaveText(bottom!);
  }

  // Changer uniquement les chaussures.
  const shoes = await page.getByTestId("piece-name-shoes").textContent();
  await page.getByRole("button", { name: "Changer chaussures" }).click();
  await expect(page.getByTestId("piece-name-shoes")).not.toHaveText(shoes!);
  await expect(page.getByTestId("piece-name-bottom")).toHaveText(bottom!);

  // Exclure le haut actuel : il est remplacé et ne revient plus.
  const top = (await page.getByTestId("piece-name-top").textContent())!;
  await page.getByRole("button", { name: `Exclure ${top}` }).click();
  await expect(page.getByTestId("piece-name-top")).not.toHaveText(top);
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: /Nouvelle proposition/ }).click();
    await expect(page.getByTestId("piece-name-top")).not.toHaveText(top);
  }

  // Enregistrer puis porter la tenue.
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByLabel("Nom de la tenue").fill("Look bureau");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await page.goto("/tenues/");
  await expect(page.getByTestId("outfit-card")).toHaveCount(1);
  await expect(page.getByText("Look bureau")).toBeVisible();
  await page.getByRole("button", { name: "Je la porte" }).click();
  await expect(page.getByText("Tenue notée pour aujourd'hui.")).toBeVisible();

  // Rouvrir la tenue enregistrée (fiche), puis ses pièces dans le générateur.
  await page.getByRole("link", { name: "Ouvrir Look bureau" }).click();
  await expect(page.getByTestId("outfit-name")).toHaveText("Look bureau");
  await page.getByRole("link", { name: "Changer les pièces" }).click();
  await expect(page.getByTestId("piece-name-bottom")).toHaveText(bottom!);
  await expect(page.getByRole("button", { name: /Mettre à jour « Look bureau »/ })).toBeVisible();

  // --- Trois idées ---
  await page.getByRole("radio", { name: "3 idées" }).click();
  await expect(page.getByTestId("idea-card")).toHaveCount(3);

  // --- Autour d'une pièce (depuis la fiche) ---
  await page.goto("/dressing/article/?id=bas-jean");
  await page.getByRole("link", { name: "Créer une tenue avec cette pièce" }).click();
  await expect(page.getByTestId("anchor-name")).toHaveText("Jean droit");
  const cards = page.getByTestId("idea-card");
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  for (let i = 0; i < count; i++) await expect(cards.nth(i)).toContainText("Jean droit");
  await cards.first().getByRole("button", { name: "Choisir" }).click();
  await expect(page.getByTestId("piece-name-bottom")).toHaveText("Jean droit");
  await expect(page.getByRole("button", { name: "Déverrouiller bas" })).toHaveAttribute("aria-pressed", "true");

  expect(errors, errors.join("\n")).toEqual([]);
});

test("explique ce qui manque quand le dressing est incomplet", async ({ page }) => {
  await installOnline(page);
  await skipWelcome(page);
  await seedWardrobe(page, [WARDROBE[0]]);
  await page.goto("/generateur/");
  await expect(page.getByText("Encore quelques pièces")).toBeVisible();
  await expect(page.getByText(/un bas et une paire de chaussures/)).toBeVisible();
});
