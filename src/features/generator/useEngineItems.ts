"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDB } from "@/lib/db";
import { todayISODate } from "@/lib/utils";
import type { EngineItem } from "./engine";

export interface EngineData {
  items: EngineItem[];
  byId: Map<string, EngineItem>;
  /** Combinaisons portées ou enregistrées récemment (à ne pas reproposer telles quelles). */
  recentSignatures: Set<string>;
  /** Nombre de fois où chaque pièce a été portée ces 14 derniers jours. */
  recentItemUse: Map<string, number>;
}

/** Vêtements du dressing au format du générateur (catégorie → emplacement dans la tenue). */
export function useEngineItems(): EngineData | undefined {
  return useLiveQuery(async () => {
    const db = getDB();
    const since = todayISODate(new Date(Date.now() - 14 * 86_400_000));
    const [items, categories, wear] = await Promise.all([
      db.items.toArray(),
      db.categories.toArray(),
      db.wearLog.where("date").aboveOrEqual(since).toArray(),
    ]);
    const slotOf = new Map(categories.map((c) => [c.id, c.slot]));
    const engineItems: EngineItem[] = items
      .filter((it) => slotOf.has(it.categoryId))
      .map((it) => ({
        id: it.id,
        name: it.name,
        slot: slotOf.get(it.categoryId)!,
        subcategory: it.subcategory,
        material: it.material,
        primaryColor: it.primaryColor,
        secondaryColors: it.secondaryColors,
        seasons: it.seasons,
        styles: it.styles,
        favorite: it.favorite,
        excluded: it.excluded,
        wearCount: it.wearCount,
        lastWornAt: it.lastWornAt,
        imageThumbId: it.imageThumbId,
        imageCutoutId: it.imageCutoutId,
      }));
    const recentSignatures = new Set(wear.filter((w) => w.itemIds.length > 1).map((w) => [...w.itemIds].sort().join("|")));
    const recentItemUse = new Map<string, number>();
    for (const w of wear) for (const id of w.itemIds) recentItemUse.set(id, (recentItemUse.get(id) ?? 0) + 1);
    return { items: engineItems, byId: new Map(engineItems.map((i) => [i.id, i])), recentSignatures, recentItemUse };
  });
}
