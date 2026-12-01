"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDB, type Collection, type Outfit, type OutfitSlot, type WardrobeItem } from "@/lib/db";
import type { CollagePiece } from "./LookCollage";

export interface OutfitWithPieces {
  outfit: Outfit;
  pieces: CollagePiece[];
}

export interface OutfitLibrary {
  outfits: OutfitWithPieces[];
  byId: Map<string, OutfitWithPieces>;
  collections: Collection[];
  items: Map<string, WardrobeItem>;
  slotOf: Map<string, OutfitSlot>;
  /** Transforme une liste d'ids de vêtements en pièces affichables. */
  piecesOf: (itemIds: string[], slots?: Record<string, OutfitSlot>) => CollagePiece[];
}

/** Tenues enregistrées avec leurs pièces, collections et vêtements (mis à jour en direct). */
export function useOutfitLibrary(): OutfitLibrary | undefined {
  return useLiveQuery(async () => {
    const db = getDB();
    const [outfits, items, categories, collections] = await Promise.all([
      db.outfits.orderBy("createdAt").reverse().toArray(),
      db.items.toArray(),
      db.categories.toArray(),
      db.collections.orderBy("order").toArray(),
    ]);
    const slotByCategory = new Map(categories.map((c) => [c.id, c.slot]));
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const slotOf = new Map(items.map((i) => [i.id, slotByCategory.get(i.categoryId) ?? ("accessory" as OutfitSlot)]));
    const piecesOf = (ids: string[], slots?: Record<string, OutfitSlot>) =>
      ids
        .map((id) => itemMap.get(id))
        .filter((i): i is WardrobeItem => Boolean(i))
        .map<CollagePiece>((i) => ({
          id: i.id,
          name: i.name,
          slot: slots?.[i.id] ?? slotOf.get(i.id) ?? "accessory",
          imageThumbId: i.imageThumbId,
          imageCutoutId: i.imageCutoutId,
        }));
    const list = outfits.map((outfit) => ({ outfit, pieces: piecesOf(outfit.itemIds, outfit.slots) }));
    return { outfits: list, byId: new Map(list.map((o) => [o.outfit.id, o])), collections, items: itemMap, slotOf, piecesOf };
  });
}
