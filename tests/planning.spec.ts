import { expect, test, type Page } from "@playwright/test";
import { installOnline, seedWardrobe, trackErrors, skipWelcome } from "./helpers";

/** Phase 5 (1re partie) — tenues, collections, historique, calendrier, statistiques. En mode avion. */

const WARDROBE = [
  { id: "top-blanc", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise", price: 40 },
  { id: "top-rouge", name: "Pull rouge", categoryId: "cat-hauts", primaryColor: "rouge", subcategory: "Pull" },
  { id: "bas-jean", name: "Jean droit", categoryId: "cat-bas", primaryColor: "jean", subcategory: "Jean", price: 80 },
  { id: "bas-noir", name: "Pantalon noir", categoryId: "cat-bas", primaryColor: "noir", subcategory: "Pantalon" },
  { id: "sh-baskets", name: "Baskets blanches", categoryId: "cat-chaussures", primaryColor: "blanc", subcategory: "Baskets" },
  { id: "sh-bottines", name: "Bottines marron", categoryId: "cat-chaussures", primaryColor: "marron", subcategory: "Bottines" },
  { id: "manteau", name: "Manteau camel", categoryId: "cat-vestes", primaryColor: "camel", subcategory: "Manteau" },
  { id: "sac", name: "Sac noir", categoryId: "cat-sacs", primaryColor: "noir" },
];

const iso = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function saveGeneratedOutfit(page: Page, name: string) {
  await page.goto("/generateur/");
  await expect(page.getByTestId("look-board")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByLabel("Nom de la tenue").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Tenue enregistrée dans « Tenues ».")).toBeVisible();
}

test("tenues : collections, modification, planification, historique", async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);
  await saveGeneratedOutfit(page, "Look test");

  // Collections par défaut.
  await page.goto("/tenues/");
  const chips = page.getByLabel("Collections", { exact: true });
  await expect(chips.getByRole("button", { name: /Travail/ })).toBeVisible();
  await expect(chips.getByRole("button", { name: /Looks préférés/ })).toBeVisible();

  // Fiche → modifier nom + collection.
  await page.getByRole("link", { name: "Ouvrir Look test" }).click();
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Look bureau");
  await page.getByRole("group", { name: "Collections de la tenue" }).getByRole("button", { name: "Travail" }).click();
  await page.getByLabel("Notes").fill("Avec le foulard bleu");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByTestId("outfit-name")).toHaveText("Look bureau");
  await expect(page.getByTestId("outfit-collections")).toContainText("Travail");
  await expect(page.locator("main").getByText("Avec le foulard bleu")).toBeVisible();

  // Filtre par collection.
  await page.goto("/tenues/");
  await chips.getByRole("button", { name: /^Travail/ }).click();
  await expect(page.getByTestId("outfit-card")).toHaveCount(1);
  await chips.getByRole("button", { name: /^Soirée/ }).click();
  await expect(page.getByTestId("outfit-card")).toHaveCount(0);
  await expect(page.getByText("Aucune tenue dans cette collection.")).toBeVisible();

  // Gérer les collections : en créer une.
  await page.getByRole("button", { name: "Gérer les collections" }).click();
  await page.getByLabel("Nouvelle collection").fill("Week-end");
  await page.getByRole("button", { name: "Créer la collection" }).click();
  await page.keyboard.press("Escape");
  await expect(chips.getByRole("button", { name: /Week-end/ })).toBeVisible();

  // Planifier pour demain + porter aujourd'hui.
  await chips.getByRole("button", { name: /^Toutes/ }).click();
  await page.getByRole("link", { name: "Ouvrir Look bureau" }).click();
  await page.getByRole("button", { name: "Planifier" }).click();
  await page.getByLabel("Date").fill(iso(1));
  await page.getByLabel("Événement (facultatif)").fill("Réunion");
  await page.getByRole("dialog").getByRole("button", { name: "Planifier" }).click();
  await expect(page.getByTestId("outfit-planned")).not.toHaveText("Pas de date prévue");
  await page.getByRole("button", { name: "Je la porte" }).click();
  await expect(page.getByTestId("outfit-worn")).toContainText("1 fois");

  // Changer les pièces depuis le générateur, puis mise à jour.
  await page.getByRole("link", { name: "Changer les pièces" }).click();
  await page.getByRole("button", { name: "Changer chaussures" }).click();
  await page.getByRole("button", { name: /Mettre à jour « Look bureau »/ }).click();
  await expect(page).toHaveURL(/\/tenues\/detail\/\?id=/);
  await expect(page.getByTestId("outfit-name")).toHaveText("Look bureau");

  // Historique : l'entrée apparaît, puis la retirer recalcule les compteurs.
  await page.goto("/tenues/historique/");
  await expect(page.getByTestId("history-entry")).toHaveCount(1);
  await page.getByRole("button", { name: "Retirer de l'historique" }).click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.getByText("Aucune tenue portée")).toBeVisible();
  await page.goto("/statistiques/");
  await expect(page.getByTestId("stat-never-worn")).toContainText("Jamais portées (8)");

  expect(errors, errors.join("\n")).toEqual([]);
});

test("calendrier : planifier, éviter les répétitions, préparer la semaine, marquer portée", async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);
  await saveGeneratedOutfit(page, "Look A");

  // Demain : tenue enregistrée + événement.
  await page.goto(`/calendrier/?jour=${iso(1)}`);
  const panel = page.getByTestId("day-panel");
  await panel.getByLabel("Événement").fill("Dîner");
  await panel.getByRole("button", { name: "Mes tenues" }).click();
  await page.getByRole("button", { name: "Planifier Look A" }).click();
  await expect(panel.getByTestId("planned-entry")).toHaveCount(1);
  await expect(panel.getByTestId("planned-entry")).toContainText("Dîner");

  // Même tenue après-demain : avertissement de répétition.
  await page.goto(`/calendrier/?jour=${iso(2)}`);
  await panel.getByRole("button", { name: "Mes tenues" }).click();
  await page.getByRole("button", { name: "Planifier Look A" }).click();
  await expect(panel.getByTestId("repeat-warning")).toContainText("aussi prévue le");

  // Aujourd'hui : proposition automatique, puis « Portée ».
  await page.goto(`/calendrier/?jour=${iso(0)}`);
  await panel.getByRole("button", { name: "Proposer" }).click();
  await expect(panel.getByTestId("planned-entry")).toHaveCount(1);
  await panel.getByRole("button", { name: "Portée" }).click();
  await expect(panel.getByText("Porté ce jour-là")).toBeVisible();
  await expect(panel.getByTestId("planned-entry")).toContainText("Portée");

  // Ma semaine : remplit les jours restants sans tenue.
  await page.getByRole("button", { name: "Ma semaine" }).click();
  await page.getByRole("button", { name: "Préparer", exact: true }).click();
  await expect(page.getByText(/préparée|Rien à préparer/)).toBeVisible();

  // Composer depuis le calendrier : le générateur planifie la date.
  await page.goto(`/calendrier/?jour=${iso(9)}`);
  await panel.getByRole("link", { name: "Composer" }).click();
  await page.getByRole("button", { name: /Planifier pour le/ }).click();
  await expect(page).toHaveURL(new RegExp(`jour=${iso(9)}`));
  await expect(panel.getByTestId("planned-entry")).toHaveCount(1);

  // Accueil : les prochaines tenues planifiées.
  await page.goto("/");
  await expect(page.getByText("Dîner")).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});

test("statistiques calculées localement", async ({ page, context }) => {
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true);
  await seedWardrobe(page, WARDROBE);
  await page.goto("/dressing/article/?id=bas-jean");
  await page.getByRole("button", { name: "Porté aujourd'hui" }).click();
  await expect(page.getByText("1 fois")).toBeVisible();

  await page.getByRole("link", { name: "Accueil" }).click();
  await page.getByRole("link", { name: /Statistiques/ }).first().click();
  await expect(page.getByTestId("stat-tiles")).toContainText("8");
  await expect(page.getByTestId("stat-tiles")).toContainText("120");
  await expect(page.getByTestId("stat-categories")).toContainText("Hauts");
  await expect(page.getByTestId("stat-colors")).toContainText("Blanc");
  await expect(page.getByTestId("stat-most-worn")).toContainText("Jean droit");
  await expect(page.getByTestId("stat-cpw")).toContainText("80");
  await expect(page.getByTestId("stat-growth")).toContainText("8 pièces");
});
