import { getDB, type Category, type OutfitSlot } from "@/lib/db";
import { uuid } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/** Rôle d'une catégorie dans une tenue (utilisé par le générateur en phase 3). */
export const SLOT_LABELS: Record<OutfitSlot, string> = {
  top: "Haut",
  bottom: "Bas",
  onepiece: "Pièce unique (robe…)",
  outerwear: "Veste / manteau",
  shoes: "Chaussures",
  bag: "Sac",
  accessory: "Accessoire",
};

export interface CategoryInput {
  name: string;
  slot: OutfitSlot;
  subcategories: string[];
}

function cleanSubs(subs: string[]): string[] {
  const seen = new Set<string>();
  return subs
    .map((s) => s.trim())
    .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
}

export async function createCategory(input: CategoryInput): Promise<string> {
  const db = getDB();
  const now = new Date().toISOString();
  const last = await db.categories.orderBy("order").last();
  const cat: Category = {
    id: uuid(),
    name: input.name.trim(),
    slot: input.slot,
    subcategories: cleanSubs(input.subcategories),
    order: (last?.order ?? -1) + 1,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.categories.add(cat);
  return cat.id;
}

/**
 * Met à jour une catégorie. Si une sous-catégorie est retirée, les vêtements
 * qui l'utilisaient la perdent (ils restent dans la catégorie).
 */
export async function updateCategory(id: string, input: CategoryInput): Promise<void> {
  const db = getDB();
  const subs = cleanSubs(input.subcategories);
  await db.transaction("rw", db.categories, db.items, async () => {
    await db.categories.update(id, { name: input.name.trim(), slot: input.slot, subcategories: subs, updatedAt: new Date().toISOString() });
    await db.items
      .where("categoryId")
      .equals(id)
      .modify((it) => {
        if (it.subcategory && !subs.includes(it.subcategory)) delete it.subcategory;
      });
  });
}

/** Suppression autorisée seulement si la catégorie est vide (aucune perte de vêtement). */
export async function deleteCategory(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.categories, db.items, async () => {
    const count = await db.items.where("categoryId").equals(id).count();
    if (count > 0) throw new Error(tr("Cette catégorie contient encore des vêtements."));
    await db.categories.delete(id);
  });
}

export async function moveCategory(id: string, direction: -1 | 1): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.categories, async () => {
    const all = await db.categories.orderBy("order").toArray();
    const i = all.findIndex((c) => c.id === id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    await db.categories.bulkPut(all.map((c, order) => ({ ...c, order })));
  });
}
