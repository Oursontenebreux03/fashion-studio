import { expect, test } from "@playwright/test";
import { generateOutfits, seededRng, type EngineItem } from "../src/features/generator/engine";
import { applySignal, emptyDNA, pairKey, toPreferences } from "../src/features/style/dna";
import { parseRequest, SUGGESTED_REQUESTS } from "../src/features/style/intents";
import { OCCASIONS } from "../src/features/style/occasions";

/** Phase 4 — Style DNA, occasions et compréhension des demandes (Node, sans navigateur). */

let n = 0;
function item(p: Partial<EngineItem> & Pick<EngineItem, "slot">): EngineItem {
  n++;
  return { id: p.id ?? `x-${n}`, name: p.name ?? `Pièce ${n}`, primaryColor: "noir", secondaryColors: [], seasons: [], styles: [], favorite: false, excluded: false, wearCount: 0, ...p };
}

const wardrobe = () => [
  item({ id: "chemise", name: "Chemise blanche", slot: "top", primaryColor: "blanc", subcategory: "Chemise", styles: ["Travail", "Classique"] }),
  item({ id: "sweat", name: "Sweat gris", slot: "top", primaryColor: "gris", subcategory: "Pull", styles: ["Sport"] }),
  item({ id: "top-soie", name: "Top en soie", slot: "top", primaryColor: "rose-poudre", subcategory: "Top", styles: ["Romantique", "Chic"] }),
  item({ id: "tailleur", name: "Pantalon tailleur", slot: "bottom", primaryColor: "noir", subcategory: "Pantalon", styles: ["Travail"] }),
  item({ id: "jogging", name: "Jogging", slot: "bottom", primaryColor: "gris", subcategory: "Jogging", styles: ["Sport"] }),
  item({ id: "jean", name: "Jean bleu", slot: "bottom", primaryColor: "jean", subcategory: "Jean", styles: ["Décontracté"] }),
  item({ id: "robe-soir", name: "Robe longue", slot: "onepiece", primaryColor: "bordeaux", subcategory: "Robe", styles: ["Soirée", "Élégant"] }),
  item({ id: "baskets", name: "Baskets blanches", slot: "shoes", primaryColor: "blanc", subcategory: "Baskets", styles: ["Décontracté"] }),
  item({ id: "running", name: "Running", slot: "shoes", primaryColor: "gris", subcategory: "Baskets", styles: ["Sport"] }),
  item({ id: "escarpins", name: "Escarpins noirs", slot: "shoes", primaryColor: "noir", subcategory: "Escarpins", styles: ["Élégant"] }),
  item({ id: "mocassins", name: "Mocassins", slot: "shoes", primaryColor: "marron", subcategory: "Mocassins", styles: ["Classique"] }),
  item({ id: "veste-jean", name: "Veste en jean", slot: "outerwear", primaryColor: "jean", subcategory: "Veste" }),
  item({ id: "blazer", name: "Blazer noir", slot: "outerwear", primaryColor: "noir", subcategory: "Blazer", styles: ["Travail"] }),
];

const runs = (fn: (seed: number) => EngineItem[], times = 30) => Array.from({ length: times }, (_, i) => fn(i + 1));

test("occasion travail : pas de pièces de sport, tenue structurée", () => {
  const items = wardrobe();
  for (const look of runs((seed) => Object.values(generateOutfits({ items, season: "automne", occasion: OCCASIONS.work, rng: seededRng(seed) })[0].look) as EngineItem[])) {
    for (const it of look) expect(it.styles).not.toContain("Sport");
    expect(look.map((i) => i.id)).not.toContain("robe-soir");
  }
});

test("occasion soirée : robe du soir et escarpins privilégiés", () => {
  const items = wardrobe();
  let dress = 0;
  for (const look of runs((seed) => Object.values(generateOutfits({ items, season: "automne", occasion: OCCASIONS.evening, rng: seededRng(seed) })[0].look) as EngineItem[])) {
    if (look.some((i) => i.id === "robe-soir")) dress++;
    expect(look.map((i) => i.id)).not.toContain("running");
    expect(look.map((i) => i.id)).not.toContain("jogging");
  }
  expect(dress).toBeGreaterThan(20);
});

test("chic & confortable : jamais d'escarpins", () => {
  const items = wardrobe();
  for (const look of runs((seed) => Object.values(generateOutfits({ items, season: "automne", occasion: OCCASIONS["chic-comfort"], rng: seededRng(seed) })[0].look) as EngineItem[])) {
    expect(look.map((i) => i.id)).not.toContain("escarpins");
  }
});

test("Style DNA : couleur évitée écartée, couleur préférée favorisée", () => {
  const items = wardrobe();
  const dna = { ...emptyDNA(), avoidedColors: ["jean"], favoriteColors: ["rose-poudre"] };
  const prefs = toPreferences(dna);
  let pink = 0;
  for (const look of runs((seed) => Object.values(generateOutfits({ items, season: "automne", preferences: prefs, rng: seededRng(seed) })[0].look) as EngineItem[], 60)) {
    expect(look.some((i) => i.primaryColor === "jean")).toBe(false);
    if (look.some((i) => i.id === "top-soie")) pink++;
  }
  // Même dressing (sans jean), sans préférence de couleur : le top rose sort bien moins souvent.
  const neutralPrefs = toPreferences({ ...emptyDNA(), avoidedColors: ["jean"] });
  const baseline = runs(
    (seed) => Object.values(generateOutfits({ items, season: "automne", preferences: neutralPrefs, rng: seededRng(seed) })[0].look) as EngineItem[],
    60,
  ).filter((look) => look.some((i) => i.id === "top-soie")).length;
  expect(pink).toBeGreaterThanOrEqual(baseline + 10);
});

test("Style DNA : le confort d'abord écarte les talons", () => {
  const items = wardrobe();
  const prefs = toPreferences({ ...emptyDNA(), comfortFirst: true });
  for (const look of runs((seed) => Object.values(generateOutfits({ items, season: "automne", preferences: prefs, rng: seededRng(seed) })[0].look) as EngineItem[])) {
    expect(look.map((i) => i.id)).not.toContain("escarpins");
  }
});

test("apprentissage : une association aimée revient plus souvent", () => {
  const items = wardrobe();
  const loved = ["chemise", "jean", "mocassins"].map((id) => items.find((i) => i.id === id)!);
  let dna = emptyDNA();
  for (let i = 0; i < 4; i++) dna = applySignal(dna, loved, "like");
  expect(dna.learned.pairs[pairKey("chemise", "jean")]).toBeGreaterThan(4);
  expect(dna.feedback.likes).toBe(4);

  const count = (prefs?: ReturnType<typeof toPreferences>) =>
    runs((seed) => Object.values(generateOutfits({ items, season: "automne", preferences: prefs, rng: seededRng(seed) })[0].look) as EngineItem[], 40).filter(
      (look) => look.some((i) => i.id === "chemise") && look.some((i) => i.id === "jean"),
    ).length;
  expect(count(toPreferences(dna))).toBeGreaterThan(count());

  // Un refus fait l'inverse.
  let disliked = emptyDNA();
  for (let i = 0; i < 3; i++) disliked = applySignal(disliked, loved, "dislike");
  expect(disliked.learned.items["chemise"]).toBeLessThan(0);
});

test("comprend les huit demandes proposées", () => {
  const items = wardrobe();
  const parsed = SUGGESTED_REQUESTS.map((r) => parseRequest(r, items));
  expect(parsed[0]).toMatchObject({ kind: "occasion", occasionId: "date", count: 1 });
  expect(parsed[1]).toMatchObject({ kind: "occasion", occasionId: "chic-comfort" });
  expect(parsed[2]).toMatchObject({ kind: "with-item", itemId: "baskets", count: 3 });
  // Une seule veste dans le dressing : elle est reconnue directement.
  expect(parsed[3]).toMatchObject({ kind: "how-to-wear", itemId: "veste-jean" });
  expect(parsed[4]).toMatchObject({ kind: "today" });
  expect(parsed[5]).toMatchObject({ kind: "occasion", occasionId: "work", count: 1 });
  expect(parsed[6]).toMatchObject({ kind: "occasion", occasionId: "casual" });
  expect(parsed[7]).toMatchObject({ kind: "occasion", occasionId: "evening" });
});

test("comprend des formulations libres", () => {
  const items = wardrobe();
  expect(parseRequest("Comment porter mon blazer noir ?", items)).toMatchObject({ kind: "how-to-wear", itemId: "blazer" });
  expect(parseRequest("une idée en rouge pour l'hiver", items)).toMatchObject({ kind: "today", colors: ["rouge"], season: "hiver" });
  expect(parseRequest("tenue pour un entretien d'embauche", items)).toMatchObject({ occasionId: "work" });
  expect(parseRequest("un mariage cet été", items)).toMatchObject({ occasionId: "evening", season: "ete" });
  expect(parseRequest("blablabla", items).kind).toBe("unknown");

  // Deux vestes : la demande est ambiguë, on demandera laquelle.
  const twoJackets = [...items, item({ id: "veste-cuir", name: "Veste en cuir", slot: "outerwear", subcategory: "Veste" })];
  const ambiguous = parseRequest("Comment porter cette veste ?", twoJackets);
  expect(ambiguous).toMatchObject({ kind: "how-to-wear", itemHint: "veste" });
  expect(ambiguous.itemId).toBeUndefined();
  expect(parseRequest("Comment porter ma veste en cuir ?", twoJackets)).toMatchObject({ itemId: "veste-cuir" });
});
