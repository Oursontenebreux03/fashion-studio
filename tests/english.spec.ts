import { expect, test, type Page } from "@playwright/test";
import { zoneOf } from "../src/features/fitting/placement";
import { effectiveSeasons } from "../src/features/generator/rules";
import { COLOR_PAIRINGS } from "../src/features/inspirations/catalog";
import { parseRequest, SUGGESTED_REQUESTS } from "../src/features/style/intents";
import { setLanguage, tr } from "../src/lib/i18n";
import { seedWardrobe, trackErrors } from "./helpers";

/** Version anglaise : langue du téléphone, réglage du Profil, textes, styliste. */

test.describe.configure({ mode: "parallel" });

const ITEMS = [
  { id: "shirt", name: "White shirt", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise", styles: ["Travail"] },
  { id: "top", name: "Silk top", categoryId: "cat-hauts", primaryColor: "rose-poudre", subcategory: "Top", styles: ["Chic"] },
  { id: "jeans", name: "Blue jeans", categoryId: "cat-bas", primaryColor: "jean", subcategory: "Jean", styles: ["Décontracté"] },
  { id: "trousers", name: "Black trousers", categoryId: "cat-bas", primaryColor: "noir", subcategory: "Pantalon", styles: ["Travail"] },
  { id: "sneakers", name: "White sneakers", categoryId: "cat-chaussures", primaryColor: "blanc", subcategory: "Baskets", styles: ["Décontracté"] },
  { id: "heels", name: "Black heels", categoryId: "cat-chaussures", primaryColor: "noir", subcategory: "Escarpins", styles: ["Élégant"] },
  { id: "jacket", name: "Leather jacket", categoryId: "cat-vestes", primaryColor: "noir", subcategory: "Veste", styles: ["Rock"] },
];

const PAGES = [
  "/", "/dressing/", "/dressing/nouveau/", "/dressing/article/?id=shirt", "/dressing/modifier/?id=shirt", "/dressing/categories/", "/tenues/", "/tenues/historique/",
  "/generateur/", "/calendrier/", "/cabine/", "/styliste/", "/style-dna/", "/inspirations/", "/statistiques/", "/valise/", "/wishlist/", "/meteo/",
  "/recherche/", "/profil/", "/profil/sauvegarde/", "/404.html",
];

/** Lignes visibles ou lues par le lecteur d'écran qui ressemblent encore à du français. */
const frenchLeftovers = (page: Page) =>
  page.evaluate(() => {
    const texts = document.body.innerText.split("\n");
    for (const el of document.querySelectorAll("[aria-label],[placeholder],[title],[alt]"))
      for (const a of ["aria-label", "placeholder", "title", "alt"]) texts.push(el.getAttribute(a) ?? "");
    const french = /[àâçèêëîïôùûœ«»]|é(?!cru)|(^|[\s'’(])(de|la|le|les|un|une|et|pour|votre|vos|du|des|sur|avec|sans|dans|est|pas|tenue|tenues|pièce|pièces|haut|bas|noir|blanc|hiver|ajouter|voir)(?=$|[\s,.:)])/i;
    return [...new Set(texts.map((t) => t.trim()).filter((t) => t && t !== "Français" && french.test(t)))];
  });

test.describe("téléphone en anglais", () => {
  test.use({ locale: "en-US" });

  for (const filled of [false, true])
    test(`toutes les pages s'affichent en anglais (dressing ${filled ? "rempli" : "vide"})`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator("html")).not.toHaveAttribute("data-lang-pending");
      await expect(page.getByRole("dialog", { name: "Welcome to your studio" })).toBeVisible();
      await page.getByRole("button", { name: "Skip" }).click();
      if (filled) await seedWardrobe(page, ITEMS);
      const found: string[] = [];
      for (const url of PAGES) {
        await page.goto(url);
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await page.waitForTimeout(500);
        for (const t of await frenchLeftovers(page)) found.push(`${url} : ${t}`);
      }
      expect(found).toEqual([]);
      expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
    });

  test("le styliste comprend une demande en anglais", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Skip" }).click();
    await seedWardrobe(page, ITEMS);
    await page.goto("/styliste/");
    await page.getByRole("button", { name: "Suggest three outfits with my white sneakers" }).click();
    await expect(page.getByTestId("understood")).toContainText("With: White sneakers");
    await expect(page.getByTestId("proposal-card")).toHaveCount(3);
    await page.getByRole("textbox", { name: "Your request" }).fill("an outfit for the office in black");
    await page.getByRole("button", { name: "Suggest", exact: true }).click();
    await expect(page.getByTestId("understood")).toContainText("Work");
    await expect(page.getByTestId("understood")).toContainText("Colour: black");
    expect(await frenchLeftovers(page)).toEqual([]);
  });
});

test("le réglage Langue change l'interface et reste mémorisé", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/profil/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profil");
  await page.getByRole("radio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");
  await page.getByRole("radio", { name: "Français" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profil");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  expect(errors).toEqual([]);
});

test("les règles lisent l'anglais comme le français", () => {
  const scope = globalThis as { document?: unknown };
  scope.document = { documentElement: {} };
  try {
    const items = [
      { id: "b", name: "Baskets blanches", subcategory: "Baskets", primaryColor: "blanc" },
      { id: "s", name: "White sneakers", subcategory: "Baskets", primaryColor: "blanc" },
    ];
    for (const [i, request] of [...SUGGESTED_REQUESTS, ...COLOR_PAIRINGS.map((p) => p.request)].entries()) {
      setLanguage("fr");
      const french = parseRequest(request, [items[0]]);
      setLanguage("en");
      const english = tr(request);
      expect(english, request).not.toBe(request);
      const parsed = parseRequest(english, [items[1]]);
      expect({ ...parsed, itemId: Boolean(parsed.itemId), count: 0, colors: [...parsed.colors].sort() }, english).toEqual({
        ...french,
        itemId: Boolean(french.itemId),
        count: 0,
        colors: [...french.colors].sort(),
      });
      if (i < 8 && french.count !== 3) expect(parsed.count, english).toBe(french.count);
    }
  } finally {
    setLanguage("fr");
    delete scope.document;
  }
  const piece = (name: string) => ({ name, seasons: [] });
  expect(effectiveSeasons(piece("Wool coat"))).toEqual(["automne", "hiver"]);
  expect(effectiveSeasons(piece("Linen dress"))).toEqual(["printemps", "ete"]);
  expect(zoneOf({ slot: "bottom", name: "Short skirt" })).toBe("skirt");
  expect(zoneOf({ slot: "bottom", name: "Denim shorts" })).toBe("shorts");
  expect(zoneOf({ slot: "accessory", name: "Straw hat" })).toBe("hat");
  expect(zoneOf({ slot: "accessory", name: "Gold hoops" })).toBe("earring");
  expect(zoneOf({ slot: "bag", name: "Crossbody bag" })).toBe("bag-shoulder");
});
