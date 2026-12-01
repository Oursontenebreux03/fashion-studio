import { expect, test } from "@playwright/test";
import { generateOutfits, missingForOutfit, seededRng, type EngineItem } from "../src/features/generator/engine";
import { NEUTRALS } from "../src/features/generator/rules";

/** Tests du moteur de tenues (exécutés dans Node, sans navigateur). */

let n = 0;
function item(p: Partial<EngineItem> & Pick<EngineItem, "slot">): EngineItem {
  n++;
  return {
    id: p.id ?? `it-${n}`,
    name: p.name ?? `Pièce ${n}`,
    primaryColor: "noir",
    secondaryColors: [],
    seasons: [],
    styles: [],
    favorite: false,
    excluded: false,
    wearCount: 0,
    ...p,
  };
}

const wardrobe = () => [
  item({ id: "t-blanc", slot: "top", primaryColor: "blanc", subcategory: "T-shirt" }),
  item({ id: "t-rouge", slot: "top", primaryColor: "rouge" }),
  item({ id: "t-rose", slot: "top", primaryColor: "rose" }),
  item({ id: "b-jean", slot: "bottom", primaryColor: "jean", subcategory: "Jean" }),
  item({ id: "b-vert", slot: "bottom", primaryColor: "vert" }),
  item({ id: "b-short", slot: "bottom", primaryColor: "beige", subcategory: "Short" }),
  item({ id: "s-baskets", slot: "shoes", primaryColor: "blanc", subcategory: "Baskets" }),
  item({ id: "s-bottes", slot: "shoes", primaryColor: "marron", subcategory: "Bottes" }),
  item({ id: "o-manteau", slot: "outerwear", primaryColor: "camel", subcategory: "Manteau" }),
  item({ id: "bag-1", slot: "bag", primaryColor: "noir" }),
  item({ id: "acc-1", slot: "accessory", primaryColor: "dore" }),
];

test("compose une tenue complète uniquement avec les pièces du dressing", () => {
  const items = wardrobe();
  const ids = new Set(items.map((i) => i.id));
  for (let seed = 1; seed <= 30; seed++) {
    const [p] = generateOutfits({ items, season: "automne", rng: seededRng(seed) });
    expect(p).toBeTruthy();
    const look = p.look;
    expect(Boolean(look.onepiece) || Boolean(look.top && look.bottom)).toBe(true);
    expect(look.shoes).toBeTruthy();
    for (const it of Object.values(look)) expect(ids.has(it!.id)).toBe(true);
  }
});

test("les pièces verrouillées sont toujours conservées", () => {
  const items = wardrobe();
  const jean = items.find((i) => i.id === "b-jean")!;
  const bottes = items.find((i) => i.id === "s-bottes")!;
  for (let seed = 1; seed <= 30; seed++) {
    const [p] = generateOutfits({ items, season: "printemps", locked: { bottom: jean, shoes: bottes }, rng: seededRng(seed) });
    expect(p.look.bottom?.id).toBe("b-jean");
    expect(p.look.shoes?.id).toBe("s-bottes");
    expect(p.look.onepiece).toBeUndefined();
  }
});

test("les pièces exclues ne sont jamais proposées", () => {
  const items = wardrobe();
  items.find((i) => i.id === "t-blanc")!.excluded = true;
  for (let seed = 1; seed <= 40; seed++) {
    const [p] = generateOutfits({ items, season: "automne", avoidIds: new Set(["s-baskets"]), rng: seededRng(seed) });
    const ids = Object.values(p.look).map((i) => i!.id);
    expect(ids).not.toContain("t-blanc");
    expect(ids).not.toContain("s-baskets");
  }
});

test("respecte la saison : pas de short en hiver, manteau fréquent", () => {
  const items = wardrobe();
  let coats = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const [p] = generateOutfits({ items, season: "hiver", rng: seededRng(seed) });
    expect(p.look.bottom?.id).not.toBe("b-short");
    if (p.look.outerwear) coats++;
  }
  expect(coats).toBeGreaterThan(30);
});

test("évite les associations de couleurs trop chargées", () => {
  const items = wardrobe();
  for (let seed = 1; seed <= 40; seed++) {
    const [p] = generateOutfits({ items, season: "automne", optional: { bag: "off", accessory: "off" }, rng: seededRng(seed) });
    const accents = new Set(Object.values(p.look).map((i) => i!.primaryColor).filter((c) => !NEUTRALS.has(c)));
    // rouge + rose + vert ne doit jamais sortir quand des basiques existent
    expect(accents.size).toBeLessThanOrEqual(1);
  }
});

test("garde une cohérence de formalité (pas de baskets de sport avec une robe de soirée)", () => {
  const items = [
    item({ id: "robe", slot: "onepiece", primaryColor: "noir", styles: ["Soirée"] }),
    item({ id: "sport", slot: "shoes", primaryColor: "blanc", styles: ["Sport"] }),
    item({ id: "escarpins", slot: "shoes", primaryColor: "noir", styles: ["Élégant"] }),
  ];
  let elegant = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const [p] = generateOutfits({ items, season: "automne", rng: seededRng(seed) });
    if (p.look.shoes?.id === "escarpins") elegant++;
  }
  expect(elegant).toBe(30);
});

test("plusieurs propositions sont différentes et évitent les tenues récentes", () => {
  const items = wardrobe();
  const props = generateOutfits({ items, season: "automne", count: 3, rng: seededRng(7) });
  expect(new Set(props.map((p) => p.signature)).size).toBe(3);

  const recent = new Set(props.map((p) => p.signature));
  for (let seed = 1; seed <= 20; seed++) {
    const [p] = generateOutfits({ items, season: "automne", recentSignatures: recent, rng: seededRng(seed + 100) });
    expect(recent.has(p.signature)).toBe(false);
  }
});

test("même graine → même tenue (tenue du jour stable)", () => {
  const items = wardrobe();
  const a = generateOutfits({ items, season: "ete", rng: seededRng(42) })[0];
  const b = generateOutfits({ items, season: "ete", rng: seededRng(42) })[0];
  expect(a.signature).toBe(b.signature);
});

test("indique ce qui manque pour composer une tenue", () => {
  expect(missingForOutfit([])).toEqual(["un haut", "un bas", "une paire de chaussures"]);
  expect(missingForOutfit([item({ slot: "onepiece" })])).toEqual(["une paire de chaussures"]);
  expect(missingForOutfit([item({ slot: "top" }), item({ slot: "bottom" }), item({ slot: "shoes" })])).toEqual([]);
  expect(generateOutfits({ items: [item({ slot: "top" })], season: "ete" })).toEqual([]);
});
