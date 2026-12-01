import { expect, test, type BrowserContext } from "@playwright/test";
import { installOnline, seedWardrobe, trackErrors, skipWelcome } from "./helpers";

/** Phase 5 (2e partie) — météo, valise, wishlist, inspirations & défis. */

const WARDROBE = [
  { id: "chemise", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise" },
  { id: "pull", name: "Pull camel", categoryId: "cat-hauts", primaryColor: "camel", subcategory: "Pull" },
  { id: "jean", name: "Jean droit", categoryId: "cat-bas", primaryColor: "jean", subcategory: "Jean" },
  { id: "pantalon", name: "Pantalon noir", categoryId: "cat-bas", primaryColor: "noir", subcategory: "Pantalon" },
  { id: "mocassins", name: "Mocassins", categoryId: "cat-chaussures", primaryColor: "marron", subcategory: "Mocassins" },
  { id: "baskets", name: "Baskets blanches", categoryId: "cat-chaussures", primaryColor: "blanc", subcategory: "Baskets" },
  { id: "robe", name: "Robe noire", categoryId: "cat-robes", primaryColor: "noir", subcategory: "Robe", styles: ["Soirée"] },
  { id: "trench", name: "Trench beige", categoryId: "cat-vestes", primaryColor: "beige", subcategory: "Trench" },
  { id: "sac", name: "Sac camel", categoryId: "cat-sacs", primaryColor: "camel" },
];

const iso = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Faux serveur Open-Meteo (aucune requête réelle pendant les tests). */
async function mockOpenMeteo(context: BrowserContext) {
  await context.route("**/geocoding-api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { results: [{ name: "Lyon", latitude: 45.7485, longitude: 4.8467, admin1: "Auvergne-Rhône-Alpes", country: "France" }] } }),
  );
  await context.route("**/api.open-meteo.com/**", (r) => {
    const days = Array.from({ length: 16 }, (_, i) => iso(i));
    r.fulfill({
      json: {
        current: { temperature_2m: 7, weather_code: 61, wind_speed_10m: 12 },
        daily: {
          time: days,
          weather_code: days.map(() => 61),
          temperature_2m_max: days.map(() => 9),
          temperature_2m_min: days.map(() => 3),
          precipitation_probability_max: days.map(() => 85),
          wind_speed_10m_max: days.map(() => 15),
        },
      },
    });
  });
}

test("météo facultative : activation, usage dans les tenues, puis hors connexion", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await mockOpenMeteo(context);
  await installOnline(page);
  await skipWelcome(page);
  await seedWardrobe(page, WARDROBE);

  await page.getByRole("link", { name: "Météo" }).click();
  await page.getByLabel("Ville", { exact: true }).fill("Lyon");
  await page.getByRole("button", { name: "Chercher la ville" }).click();
  await page.getByRole("button", { name: /Lyon, Auvergne/ }).click();
  await expect(page.getByTestId("forecast")).toContainText("9°");

  // Accueil : météo du jour visible ; générateur : option « Météo du jour » + raison affichée.
  await page.goto("/");
  await expect(page.getByTestId("today-weather")).toContainText("3° / 9°");
  await page.goto("/generateur/");
  await expect(page.getByRole("button", { name: /Météo du jour/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("reasons")).toContainText("Pensée pour 3° / 9°");
  // 9° max : une veste est toujours ajoutée.
  await expect(page.getByTestId("piece-outerwear")).toBeVisible();

  // ✈️ Hors connexion : dernière prévision conservée, l'app continue de fonctionner.
  await context.setOffline(true);
  await page.goto("/meteo/");
  await expect(page.getByTestId("forecast")).toContainText("Lyon");
  await expect(page.getByText("Hors connexion : actualisation et recherche indisponibles.")).toBeVisible();
  await page.goto("/generateur/");
  await expect(page.getByTestId("look-board")).toBeVisible();

  // Désactiver la météo : le générateur revient à la saison seule.
  await page.goto("/meteo/");
  await page.getByRole("switch", { name: "Utiliser la météo" }).click();
  await page.goto("/generateur/");
  await expect(page.getByTestId("look-board")).toBeVisible();
  await expect(page.getByRole("button", { name: /Météo du jour/ })).toHaveCount(0);

  expect(errors, errors.join("\n")).toEqual([]);
});

test("valise hors connexion : sélection, tenues, liste à cocher", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);

  await page.getByTestId("explore").getByRole("link", { name: "Valise" }).click();
  await page.getByRole("button", { name: "Nouvelle valise" }).first().click();
  await page.getByLabel("Destination").fill("Lisbonne");
  await page.getByLabel("Durée (jours)").fill("4");
  await page.getByRole("group", { name: "Activités prévues" }).getByRole("button", { name: "Soirée" }).click();
  await page.getByRole("button", { name: "Préparer ma valise" }).click();

  await expect(page.getByTestId("trip-name")).toHaveText("Lisbonne");
  await expect(page.getByTestId("trip-looks").locator("> div")).toHaveCount(4);
  await expect(page.getByTestId("trip-looks")).toContainText("Soirée élégante");
  const summary = page.getByTestId("trip-summary");
  await expect(summary).toContainText("0/");

  // Cocher une pièce et une affaire, en ajouter une.
  await page.getByTestId("packing-list").getByRole("checkbox").first().click();
  await expect(summary).toContainText("1/");
  await page.getByRole("checkbox", { name: "Pyjama" }).click();
  await expect(page.getByRole("checkbox", { name: "Pyjama" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Autre affaire").fill("Parapluie");
  await page.getByRole("button", { name: "Ajouter l'affaire" }).click();
  await expect(page.getByRole("checkbox", { name: "Parapluie" })).toBeVisible();

  // Météo de la destination indisponible hors ligne (bouton désactivé), le reste fonctionne.
  await expect(page.getByRole("button", { name: "Consulter" })).toBeDisabled();

  // Persistance.
  await page.reload();
  await expect(summary).toContainText("1/");
  await page.getByRole("button", { name: "Proposer une autre sélection" }).click();
  await expect(page.getByTestId("trip-looks").locator("> div")).toHaveCount(4);

  await page.goto("/valise/");
  await expect(page.getByTestId("trip-card")).toHaveCount(1);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("wishlist hors connexion : pièces similaires, achat ajouté au dressing", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);

  await page.goto("/wishlist/");
  await page.getByRole("button", { name: "Ajouter une envie" }).first().click();
  await page.getByLabel("Nom").fill("Chemise en lin");
  await page.getByRole("dialog").getByRole("button", { name: "Hauts" }).click();
  await page.getByRole("group", { name: "Couleur de l'envie" }).getByRole("button", { name: "Blanc", exact: true }).click();
  await expect(page.getByTestId("wish-form-similar")).toContainText("Chemise blanche");
  await page.getByLabel("Prix indicatif (€)").fill("59");
  await page.getByLabel("Lien").fill("boutique.example/chemise");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();

  const card = page.getByTestId("wish-card");
  await expect(card).toContainText("Chemise en lin");
  await expect(card.getByTestId("wish-similar")).toContainText("1 pièce similaire");
  await card.getByTestId("wish-similar").click();
  await expect(card).toContainText("même couleur");

  // « Acheté » : la fiche du dressing est pré-remplie.
  await card.getByRole("link", { name: "Acheté : ajouter au dressing" }).click();
  await expect(page.getByLabel("Nom")).toHaveValue("Chemise en lin");
  await expect(page.getByLabel("Prix d'achat (€)")).toHaveValue("59");
  await page.getByRole("button", { name: "Ajouter à mon dressing" }).click();
  await expect(page.getByTestId("item-name")).toHaveText("Chemise en lin");

  await page.goto("/wishlist/");
  await expect(page.getByText("Achetés")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("inspirations hors connexion : looks, couleurs, défi suivi jusqu'au bout", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await context.setOffline(true); // ✈️
  await seedWardrobe(page, WARDROBE);

  await page.goto("/inspirations/");

  // Idée de look reconstituée avec le dressing.
  await page.getByRole("radio", { name: "Looks" }).click();
  const idea = page.getByTestId("look-idea").filter({ hasText: "Chemise blanche & jean" });
  await expect(idea).toContainText("Mocassins");
  await idea.getByRole("link", { name: "Composer ce look" }).click();
  await expect(page.getByTestId("piece-name-top")).toHaveText("Chemise blanche");
  await expect(page.getByTestId("piece-name-bottom")).toHaveText("Jean droit");

  // Association de couleurs → styliste.
  await page.goto("/inspirations/");
  await page.getByTestId("pairings").locator("div").filter({ hasText: "Camel & blanc" }).getByRole("link", { name: "Essayer avec mon dressing" }).first().click();
  await expect(page.getByTestId("understood")).toContainText("Couleur : camel");

  // Défi « La pièce oubliée » : 0/1 → tenue portée → 1/1 → validé.
  await page.goto("/inspirations/");
  await page.getByRole("radio", { name: "Défis" }).click();
  await page.getByRole("button", { name: "Relever : La pièce oubliée" }).click();
  const active = page.getByTestId("active-challenge");
  await expect(active.getByTestId("challenge-progress")).toHaveText("0/1");
  await active.getByRole("link", { name: "Créer une tenue" }).click();
  await expect(page.getByTestId("anchor-name")).toBeVisible();
  await page.getByTestId("idea-card").first().getByRole("button", { name: "Choisir" }).click();
  await page.getByRole("button", { name: "Je la porte" }).click();
  await expect(page.getByText("Belle journée !")).toBeVisible();
  await page.goto("/inspirations/");
  await page.getByRole("radio", { name: "Défis" }).click();
  await expect(active.getByTestId("challenge-progress")).toHaveText("1/1");
  await active.getByRole("button", { name: "Valider le défi" }).click();
  await expect(page.getByText("Défis réussis (1)")).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});
