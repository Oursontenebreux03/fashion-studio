/**
 * Statistiques du dressing — calcul pur, entièrement local.
 */
import type { Category, Season, WardrobeItem, WearLogEntry } from "@/lib/db";

export interface WardrobeStats {
  total: number;
  outfits: number;
  wearsThisMonth: number;
  totalValue: number;
  pricedCount: number;
  byCategory: Array<{ id: string; name: string; count: number }>;
  byColor: Array<{ id: string; count: number }>;
  bySeason: Array<{ id: Season; count: number }>;
  mostWorn: WardrobeItem[];
  neverWorn: WardrobeItem[];
  longestUnworn: WardrobeItem[];
  costPerWear: Array<{ item: WardrobeItem; cost: number | null }>;
  averageCostPerWear: number | null;
  /** Nombre de pièces dans le dressing à la fin de chacun des 12 derniers mois. */
  growth: Array<{ month: string; count: number; added: number }>;
}

export function computeStats(
  items: WardrobeItem[],
  categories: Category[],
  wearLog: WearLogEntry[],
  outfitCount: number,
  now: Date,
): WardrobeStats {
  const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const thisMonth = monthKey(now);

  const catCount = new Map<string, number>();
  const colorCount = new Map<string, number>();
  const seasonCount = new Map<Season, number>();
  for (const it of items) {
    catCount.set(it.categoryId, (catCount.get(it.categoryId) ?? 0) + 1);
    colorCount.set(it.primaryColor, (colorCount.get(it.primaryColor) ?? 0) + 1);
    for (const s of it.seasons) seasonCount.set(s, (seasonCount.get(s) ?? 0) + 1);
  }

  const priced = items.filter((i) => i.price !== undefined);
  const costPerWear = priced
    .map((item) => ({ item, cost: item.wearCount > 0 ? item.price! / item.wearCount : null }))
    .sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity));
  const worn = costPerWear.filter((c) => c.cost !== null);

  const growth: WardrobeStats["growth"] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString();
    growth.push({
      month: key,
      count: items.filter((it) => it.createdAt < end).length,
      added: items.filter((it) => it.createdAt.slice(0, 7) === key).length,
    });
  }

  return {
    total: items.length,
    outfits: outfitCount,
    wearsThisMonth: new Set(wearLog.filter((w) => w.date.startsWith(thisMonth)).map((w) => w.date)).size,
    totalValue: priced.reduce((s, i) => s + i.price!, 0),
    pricedCount: priced.length,
    byCategory: categories
      .map((c) => ({ id: c.id, name: c.name, count: catCount.get(c.id) ?? 0 }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count),
    byColor: [...colorCount.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
    bySeason: (["printemps", "ete", "automne", "hiver"] as Season[]).map((id) => ({ id, count: seasonCount.get(id) ?? 0 })),
    mostWorn: items.filter((i) => i.wearCount > 0).sort((a, b) => b.wearCount - a.wearCount).slice(0, 5),
    neverWorn: items.filter((i) => i.wearCount === 0).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    longestUnworn: items
      .filter((i) => i.lastWornAt)
      .sort((a, b) => a.lastWornAt!.localeCompare(b.lastWornAt!))
      .slice(0, 5),
    costPerWear,
    averageCostPerWear: worn.length ? worn.reduce((s, c) => s + c.cost!, 0) / worn.length : null,
    growth,
  };
}
