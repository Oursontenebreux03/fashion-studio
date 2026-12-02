import { expect, test, type BrowserContext } from "@playwright/test";
import { garmentPhoto, installOnline, seedWardrobe, skipWelcome, trackErrors } from "./helpers";

/**
 * Recherche de vêtements sur Internet. Les services externes (Microlink, boutique, Google Lens)
 * sont SIMULÉS : aucune vraie requête n'est envoyée pendant les tests.
 */

const PRODUCT = "https://boutique.example/veste-courte";
const PRODUCT_IMG = "https://boutique.example/veste.jpg";

async function mockWeb(context: BrowserContext, opts: { limit?: boolean } = {}) {
  await context.route("https://api.microlink.io/**", (r) =>
    opts.limit
      ? r.fulfill({ status: 429, json: { status: "fail" } })
      : r.fulfill({
          json: {
            status: "success",
            data: {
              title: "Veste courte en laine",
              description: "Veste courte beige, coupe droite. 89,90 €",
              publisher: "Boutique Test",
              url: PRODUCT,
              image: { url: PRODUCT_IMG },
            },
          },
        }),
  );
  const photo = await garmentPhoto();
  await context.route(PRODUCT_IMG, (r) => r.fulfill({ body: photo, contentType: "image/jpeg", headers: { "access-control-allow-origin": "*" } }));
  await context.route("https://lens.google.com/**", (r) => r.fulfill({ body: "<html><body>Lens (simulé)</body></html>", contentType: "text/html" }));
}

test("recherche par texte : liens vers les boutiques, historique local, hors connexion", async ({ page, context }) => {
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await page.getByTestId("explore").getByRole("link", { name: "Rechercher" }).click();
  await page.getByLabel("Article recherché").fill("Veste courte beige");
  await page.getByRole("button", { name: "Chercher" }).click();

  const links = page.getByTestId("shop-link");
  await expect(links).toHaveCount(6);
  await expect(links.first()).toHaveAttribute("href", "https://www.google.com/search?tbm=shop&hl=fr&q=Veste%20courte%20beige");
  await expect(links.first()).toHaveAttribute("target", "_blank");
  await expect(links.nth(1)).toHaveAttribute("href", /vinted\.fr.*Veste%20courte%20beige/);

  // Hors connexion : message clair, recherches récentes toujours là, liens désactivés.
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId("offline-note")).toBeVisible();
  await page.getByRole("button", { name: "Veste courte beige" }).click();
  await expect(links.first()).toHaveAttribute("aria-disabled", "true");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ajouter un article par son lien : aperçu, wishlist puis dressing", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await mockWeb(context);
  await installOnline(page);
  await skipWelcome(page);

  await page.goto("/recherche/?onglet=lien");
  await page.getByLabel("Lien de l'article").fill(PRODUCT);
  await page.getByRole("button", { name: "Lire la page" }).click();
  const form = page.getByTestId("import-form");
  await expect(form.getByLabel("Nom")).toHaveValue("Veste courte en laine");
  await expect(form.getByLabel("Prix (€)")).toHaveValue("89,9");
  await expect(form.getByText("Boutique Test", { exact: true })).toBeVisible();
  await expect(form.getByRole("img", { name: "Photo de l'article" })).toBeVisible();
  await form.getByLabel("Marque").fill("Maison Test");
  await form.getByRole("button", { name: "Vestes & manteaux" }).click();
  await form.getByRole("button", { name: "Ma wishlist" }).click();
  await expect(page.getByText("Ajouté à votre wishlist.")).toBeVisible();

  await page.goto("/wishlist/");
  const card = page.getByTestId("wish-card");
  await expect(card).toContainText("Veste courte en laine");
  await expect(card).toContainText("Maison Test");
  await expect(card).toContainText("boutique.example");

  // Directement dans le dressing : la fiche est pré-remplie, à vérifier avant d'enregistrer.
  await page.goto("/recherche/?onglet=lien");
  await page.getByLabel("Lien de l'article").fill(PRODUCT);
  await page.getByRole("button", { name: "Lire la page" }).click();
  await page.getByTestId("import-form").getByLabel("Nom").fill("Veste courte (dressing)");
  await page.getByTestId("import-form").getByRole("button", { name: "Mon dressing" }).click();
  await expect(page.getByLabel("Nom")).toHaveValue("Veste courte (dressing)");
  await expect(page.getByLabel("Prix d'achat (€)")).toHaveValue("89,9");
  await page.getByRole("button", { name: "Ajouter à mon dressing" }).click();
  await expect(page.getByTestId("item-name")).toHaveText("Veste courte (dressing)");

  // Liens consultés : gardés sur le téléphone, visibles hors connexion.
  await context.setOffline(true);
  await page.goto("/recherche/?onglet=lien");
  await expect(page.getByText("Liens consultés récemment")).toBeVisible();
  await expect(page.getByRole("link", { name: /Veste courte en laine/ })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("page illisible ou limite atteinte : message honnête et saisie manuelle", async ({ page, context }) => {
  await mockWeb(context, { limit: true });
  await installOnline(page);
  await skipWelcome(page);
  await page.goto("/recherche/?onglet=lien");
  await page.getByLabel("Lien de l'article").fill(PRODUCT);
  await page.getByRole("button", { name: "Lire la page" }).click();
  await expect(page.getByTestId("import-message")).toContainText("Limite gratuite");
  const form = page.getByTestId("import-form");
  await expect(form.getByLabel("Nom")).toHaveValue("");
  await expect(form.getByLabel("Lien")).toHaveValue(PRODUCT);
});

test("partage Android vers l'app : le lien partagé est lu automatiquement", async ({ page, context, request }) => {
  await mockWeb(context);
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.share_target).toMatchObject({ action: "recherche/", method: "GET" });

  await installOnline(page);
  await skipWelcome(page);
  await page.goto(`/recherche/?title=Veste&text=${encodeURIComponent(`Regarde cette veste ${PRODUCT}`)}`);
  await expect(page.getByTestId("import-form").getByLabel("Nom")).toHaveValue("Veste courte en laine");
});

test("recherche par image : pièces semblables du dressing hors ligne, Google Lens seulement après accord", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await mockWeb(context);
  await installOnline(page);
  await skipWelcome(page);
  await seedWardrobe(page, [
    { id: "pull-rouge", name: "Pull rouge", categoryId: "cat-hauts", primaryColor: "rouge" },
    { id: "jean", name: "Jean", categoryId: "cat-bas", primaryColor: "jean" },
  ]);

  // Hors connexion : comparaison locale possible, Lens indisponible.
  await context.setOffline(true);
  await page.goto("/recherche/?onglet=image");
  await page.getByTestId("search-file").setInputFiles({ name: "vu.jpg", mimeType: "image/jpeg", buffer: await garmentPhoto() });
  const local = page.getByTestId("local-similar");
  await expect(local).toContainText("Rouge");
  await expect(local).toContainText("Pull rouge");
  await expect(local).not.toContainText("Jean");
  await expect(page.getByRole("button", { name: "Connexion nécessaire" })).toBeDisabled();

  // En ligne : rien ne part sans accord.
  await context.setOffline(false);
  await page.getByRole("button", { name: "Rechercher avec Google Lens" }).click();
  await expect(page.getByRole("dialog", { name: "Envoyer la photo à Google ?" })).toBeVisible();
  let opened = false;
  context.on("page", () => (opened = true));
  await page.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();
  await page.waitForTimeout(500);
  expect(opened).toBe(false);

  await page.getByRole("button", { name: "Rechercher avec Google Lens" }).click();
  const popup = context.waitForEvent("page");
  await page.getByRole("button", { name: "Oui, envoyer" }).click();
  expect((await popup).url()).toContain("lens.google.com");
  await expect(page.getByTestId("lens-next")).toBeVisible();
  await page.getByRole("button", { name: "J'ai le lien : ajouter l'article" }).click();
  await expect(page.getByLabel("Lien de l'article")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});
