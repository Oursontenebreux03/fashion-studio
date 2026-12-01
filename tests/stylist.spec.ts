import { expect, test } from "@playwright/test";
import { installOnline, seedWardrobe, trackErrors, skipWelcome } from "./helpers";

/** Phase 4 — Styliste et Style DNA, joués en mode avion. */

const WARDROBE = [
  { id: "chemise", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise", styles: ["Travail", "Classique"] },
  { id: "sweat", name: "Sweat gris", categoryId: "cat-hauts", primaryColor: "gris", subcategory: "Pull", styles: ["Sport"] },
  { id: "top-soie", name: "Top en soie", categoryId: "cat-hauts", primaryColor: "rose-poudre", subcategory: "Top", styles: ["Romantique", "Chic"] },
  { id: "tailleur", name: "Pantalon tailleur", categoryId: "cat-bas", primaryColor: "noir", subcategory: "Pantalon", styles: ["Travail"] },
  { id: "jogging", name: "Jogging", categoryId: "cat-bas", primaryColor: "gris", subcategory: "Jogging", styles: ["Sport"] },
  { id: "jean", name: "Jean bleu", categoryId: "cat-bas", primaryColor: "jean", subcategory: "Jean", styles: ["Décontracté"] },
  { id: "robe", name: "Robe longue", categoryId: "cat-robes", primaryColor: "bordeaux", subcategory: "Robe", styles: ["Soirée", "Élégant"] },
  { id: "baskets", name: "Baskets blanches", categoryId: "cat-chaussures", primaryColor: "blanc", subcategory: "Baskets", styles: ["Décontracté"] },
  { id: "running", name: "Running", categoryId: "cat-chaussures", primaryColor: "gris", subcategory: "Baskets", styles: ["Sport"] },
  { id: "escarpins", name: "Escarpins noirs", categoryId: "cat-chaussures", primaryColor: "noir", subcategory: "Escarpins", styles: ["Élégant"] },
  { id: "veste-jean", name: "Veste en jean", categoryId: "cat-vestes", primaryColor: "jean", subcategory: "Veste" },
  { id: "veste-cuir", name: "Veste en cuir", categoryId: "cat-vestes", primaryColor: "noir", subcategory: "Veste", styles: ["Rock"] },
];

test("styliste hors connexion : occasions, pièce nommée, conseils, apprentissage", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);

  // Accès depuis l'accueil.
  await page.getByRole("link", { name: /Styliste/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Styliste");

  // « Propose-moi une tenue pour le travail » : rien de sportif.
  await page.getByRole("button", { name: "Propose-moi une tenue pour le travail" }).click();
  await expect(page.getByTestId("understood")).toContainText("Travail");
  const cards = page.getByTestId("proposal-card");
  await expect(cards).toHaveCount(1);
  for (const sport of ["Sweat gris", "Jogging", "Running"]) await expect(cards.first()).not.toContainText(sport);

  // Soirée élégante.
  await page.getByRole("button", { name: "Je veux une tenue élégante pour une soirée" }).click();
  await expect(page.getByTestId("understood")).toContainText("Soirée élégante");
  await expect(cards.first()).not.toContainText("Running");

  // Pièce nommée : « trois tenues avec mes baskets blanches ».
  await page.getByRole("button", { name: "Propose-moi trois tenues avec mes baskets blanches" }).click();
  await expect(page.getByTestId("understood")).toContainText("Avec : Baskets blanches");
  await expect(cards).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(cards.nth(i)).toContainText("Baskets blanches");

  // « Comment porter cette veste ? » : deux vestes → on demande laquelle.
  await page.getByRole("button", { name: "Comment porter cette veste ?" }).click();
  await expect(page.getByRole("dialog", { name: "Choisir une pièce" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choisir Veste en cuir" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choisir Jean bleu" })).toHaveCount(0);
  await page.getByRole("button", { name: "Choisir Veste en cuir" }).click();
  await expect(page.getByTestId("tips")).toContainText("Comment porter « Veste en cuir »");
  await expect(cards.first()).toContainText("Veste en cuir");

  // Demande libre avec couleur.
  await page.getByLabel("Votre demande").fill("une idée en rose pour l'hiver");
  await page.getByRole("button", { name: "Proposer" }).click();
  await expect(page.getByTestId("understood")).toContainText("Couleur : rose");
  await expect(page.getByTestId("understood")).toContainText("Saison : hiver");

  // Demande incomprise : on le dit honnêtement.
  await page.getByLabel("Votre demande").fill("blablabla");
  await page.getByRole("button", { name: "Proposer" }).click();
  await expect(page.getByText("Je n'ai pas reconnu cette demande.")).toBeVisible();

  // Apprentissage : un « J'aime » et un enregistrement apparaissent dans le Style DNA.
  await page.getByRole("button", { name: "Je veux un look décontracté" }).click();
  await cards.first().getByRole("button", { name: "J'aime cette tenue" }).click();
  await expect(cards.first().getByRole("button", { name: "J'aime cette tenue" })).toHaveAttribute("aria-pressed", "true");
  await cards.first().getByRole("button", { name: "Enregistrer cette tenue" }).click();
  await expect(page.getByText("Tenue enregistrée dans « Tenues ».")).toBeVisible();

  await page.goto("/style-dna/");
  const summary = page.getByTestId("dna-summary");
  await expect(summary).toContainText("1J'aime");
  await expect(summary).toContainText("1Gardées");
  await expect(page.getByTestId("dna-learned")).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});

test("Style DNA : préférences enregistrées et prises en compte", async ({ page, context }) => {
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true);
  await seedWardrobe(page, WARDROBE);

  await page.goto("/style-dna/");
  await page.getByRole("group", { name: "Couleurs à éviter" }).getByRole("button", { name: "Gris", exact: true }).click();
  await page.getByRole("group", { name: "Styles préférés" }).getByRole("button", { name: "Chic" }).click();
  await page.getByRole("switch", { name: "Le confort d'abord" }).click();
  await page.reload();
  await expect(page.getByRole("group", { name: "Couleurs à éviter" }).getByRole("button", { name: "Gris", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("switch", { name: "Le confort d'abord" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("dna-summary")).toContainText("Chic");

  // Le générateur respecte les préférences : ni gris, ni escarpins.
  await page.goto("/generateur/");
  for (let i = 0; i < 6; i++) {
    const board = page.getByTestId("look-board");
    await expect(board).toBeVisible();
    for (const banned of ["Sweat gris", "Jogging", "Running", "Escarpins noirs"]) await expect(board).not.toContainText(banned);
    await page.getByRole("button", { name: /Nouvelle proposition/ }).click();
  }

  // Réinitialiser l'apprentissage conserve les préférences.
  await page.goto("/style-dna/");
  await page.getByRole("button", { name: "Réinitialiser l'apprentissage" }).click();
  await page.getByRole("button", { name: "Réinitialiser", exact: true }).click();
  await expect(page.getByRole("switch", { name: "Le confort d'abord" })).toHaveAttribute("aria-checked", "true");
});
