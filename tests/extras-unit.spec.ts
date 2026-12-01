import { expect, test } from "@playwright/test";
import { generateOutfits, seededRng, type EngineItem } from "../src/features/generator/engine";
import { prepareChallenge, progressOf } from "../src/features/inspirations/challenges";
import { countCombinations, planSuitcase } from "../src/features/suitcase/plan";
import { findSimilar } from "../src/features/wishlist/similar";
import type { Category, WardrobeItem, WearLogEntry } from "../src/lib/db";

/** Phase 5 (2e partie) — météo, valise, wishlist, défis (Node, sans navigateur). */

let n = 0;
const item = (p: Partial<EngineItem> & Pick<EngineItem, "slot">): EngineItem => {
  n++;
  return { id: p.id ?? `i-${n}`, name: p.name ?? `Pièce ${n}`, primaryColor: "noir", secondaryColors: [], seasons: [], styles: [], favorite: false, excluded: false, wearCount: 0, ...p };
};

const wardrobe = () => [
  item({ id: "tshirt", name: "T-shirt blanc", slot: "top", primaryColor: "blanc", subcategory: "T-shirt", seasons: ["printemps", "ete"] }),
  item({ id: "pull", name: "Pull en laine", slot: "top", primaryColor: "beige", subcategory: "Pull", seasons: ["automne", "hiver"] }),
  item({ id: "chemise", name: "Chemise", slot: "top", primaryColor: "blanc", subcategory: "Chemise" }),
  item({ id: "short", name: "Short en lin", slot: "bottom", primaryColor: "beige", subcategory: "Short" }),
  item({ id: "jean", name: "Jean", slot: "bottom", primaryColor: "jean", subcategory: "Jean" }),
  item({ id: "pantalon", name: "Pantalon", slot: "bottom", primaryColor: "noir", subcategory: "Pantalon" }),
  item({ id: "sandales", name: "Sandales", slot: "shoes", primaryColor: "camel", subcategory: "Sandales" }),
  item({ id: "ballerines", name: "Ballerines", slot: "shoes", primaryColor: "noir", subcategory: "Ballerines" }),
  item({ id: "bottines", name: "Bottines", slot: "shoes", primaryColor: "marron", subcategory: "Bottines" }),
  item({ id: "manteau", name: "Manteau", slot: "outerwear", primaryColor: "camel", subcategory: "Manteau" }),
  item({ id: "veste", name: "Veste légère", slot: "outerwear", primaryColor: "beige", subcategory: "Veste" }),
];

const looks = (w: { tmin: number; tmax: number; rain: number; wind: number }, times = 30) =>
  Array.from({ length: times }, (_, i) => Object.values(generateOutfits({ items: wardrobe(), season: "printemps", weather: w, rng: seededRng(i + 1) })[0].look).map((x) => x!.id));

test("météo chaude : pas de pull ni de manteau d'hiver", () => {
  for (const ids of looks({ tmin: 22, tmax: 31, rain: 0, wind: 10 })) {
    expect(ids).not.toContain("pull");
    expect(ids).not.toContain("manteau");
  }
});

test("météo froide : veste systématique et pas de short", () => {
  for (const ids of looks({ tmin: -1, tmax: 6, rain: 0, wind: 10 })) {
    expect(ids).not.toContain("short");
    expect(ids.some((id) => id === "manteau" || id === "veste")).toBe(true);
  }
});

test("pluie : chaussures fermées plutôt que sandales ou ballerines", () => {
  const all = looks({ tmin: 11, tmax: 16, rain: 90, wind: 10 });
  const boots = all.filter((ids) => ids.includes("bottines")).length;
  expect(boots).toBeGreaterThan(all.length * 0.8);
});

test("valise : une tenue par jour, toutes différentes, en réutilisant les pièces", () => {
  const items = wardrobe();
  const plan = planSuitcase(items, { days: 5, season: "printemps", activities: ["Visites"] }, undefined, seededRng(3));
  expect(plan.looks).toHaveLength(5);
  expect(new Set(plan.looks.map((l) => l.proposal.signature)).size).toBe(5);
  const totalPieces = plan.looks.reduce((s, l) => s + Object.keys(l.proposal.look).length, 0);
  expect(plan.itemIds.length).toBeLessThan(totalPieces);
  const chosen = plan.itemIds.map((id) => items.find((i) => i.id === id)!);
  expect(countCombinations(chosen)).toBeGreaterThanOrEqual(5);
});

const wardrobeItem = (p: Partial<WardrobeItem>): WardrobeItem => ({
  id: "x",
  name: "x",
  categoryId: "cat-hauts",
  primaryColor: "noir",
  secondaryColors: [],
  seasons: [],
  styles: [],
  favorite: false,
  excluded: false,
  wearCount: 0,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...p,
});
const categories = [
  { id: "cat-hauts", name: "Hauts", slot: "top" },
  { id: "cat-bas", name: "Bas", slot: "bottom" },
] as Category[];

test("wishlist : détecte une pièce similaire déjà possédée", () => {
  const items = [
    wardrobeItem({ id: "a", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise" }),
    wardrobeItem({ id: "b", name: "Pantalon noir", categoryId: "cat-bas", primaryColor: "noir" }),
  ];
  const res = findSimilar({ name: "Chemise en lin", categoryId: "cat-hauts", color: "blanc" }, items, categories);
  expect(res.map((r) => r.item.id)).toEqual(["a"]);
  expect(res[0].reasons).toContain("même couleur");
  expect(findSimilar({ name: "Jupe rouge", categoryId: "cat-bas", color: "rouge" }, items, categories)).toEqual([]);
});

test("défis : la progression suit l'historique", () => {
  const items = wardrobe();
  const byId = new Map(items.map((i) => [i.id, i]));
  const c = prepareChallenge("three-ways", items, "2026-12-01")!;
  expect(c.target).toBe(3);
  const log = (date: string, ids: string[]): WearLogEntry => ({ id: date + ids.join(), date, itemIds: ids, createdAt: date });
  const entries = [
    log("2026-11-20", [c.itemId!, "bottines"]), // avant le début : ne compte pas
    log("2026-12-02", [c.itemId!, "bottines"]),
    log("2026-12-03", [c.itemId!, "sandales"]),
    log("2026-12-04", [c.itemId!, "sandales"]), // même combinaison : compte une fois
  ];
  expect(progressOf(c, entries, byId)).toBe(2);
  const forgotten = prepareChallenge("forgotten", items, "2026-12-01")!;
  expect(progressOf(forgotten, [log("2026-12-05", [forgotten.itemId!])], byId)).toBe(1);
});
