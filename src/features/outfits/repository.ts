import { getDB, type Collection, type Outfit, type OutfitSlot } from "@/lib/db";
import { todayISODate, uuid } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export interface OutfitPiece {
  id: string;
  slot: OutfitSlot;
}

// ------------------------------------------------------------------ tenues

/** Enregistre une tenue. */
export async function saveOutfit(input: {
  name: string;
  pieces: OutfitPiece[];
  source: Outfit["source"];
  favorite?: boolean;
  collectionIds?: string[];
}): Promise<string> {
  const now = new Date().toISOString();
  const outfit: Outfit = {
    id: uuid(),
    name: input.name.trim() || tr("Ma tenue"),
    itemIds: input.pieces.map((p) => p.id),
    slots: Object.fromEntries(input.pieces.map((p) => [p.id, p.slot])),
    favorite: input.favorite ?? false,
    collectionIds: input.collectionIds ?? [],
    source: input.source,
    createdAt: now,
    updatedAt: now,
  };
  await getDB().outfits.add(outfit);
  return outfit.id;
}

/** Modifie le nom, les notes, l'occasion ou les collections d'une tenue. */
export async function updateOutfit(id: string, patch: Partial<Pick<Outfit, "name" | "notes" | "occasion" | "collectionIds" | "favorite">>): Promise<void> {
  const clean = { ...patch };
  if (clean.name !== undefined) clean.name = clean.name.trim() || tr("Ma tenue");
  if (clean.notes !== undefined) clean.notes = clean.notes.trim() || undefined;
  await getDB().outfits.update(id, { ...clean, updatedAt: new Date().toISOString() });
}

/** Remplace les pièces d'une tenue (depuis le générateur). */
export async function updateOutfitPieces(id: string, pieces: OutfitPiece[]): Promise<void> {
  await getDB().outfits.update(id, {
    itemIds: pieces.map((p) => p.id),
    slots: Object.fromEntries(pieces.map((p) => [p.id, p.slot])),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteOutfit(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.outfits, db.calendar, async () => {
    await db.outfits.delete(id);
    // Les dates planifiées gardent leurs pièces mais perdent le lien vers la tenue.
    await db.calendar
      .where("outfitId")
      .equals(id)
      .modify((e) => {
        delete e.outfitId;
      });
  });
}

export async function toggleOutfitFavorite(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.outfits, async () => {
    const o = await db.outfits.get(id);
    if (o) await db.outfits.update(id, { favorite: !o.favorite, updatedAt: new Date().toISOString() });
  });
}

// ------------------------------------------------------------------ historique

/**
 * Note une tenue comme portée à une date : historique + compteur de chaque pièce
 * (une seule fois par jour et par pièce). La date de dernière utilisation ne recule jamais.
 */
export async function wearOn(date: string, itemIds: string[], outfitId?: string): Promise<string> {
  const db = getDB();
  const id = uuid();
  await db.transaction("rw", db.items, db.wearLog, async () => {
    const sameDay = await db.wearLog.where("date").equals(date).toArray();
    const already = new Set(sameDay.flatMap((e) => e.itemIds));
    await db.wearLog.add({ id, date, outfitId, itemIds, createdAt: new Date().toISOString() });
    const now = new Date().toISOString();
    for (const itemId of itemIds) {
      if (already.has(itemId)) continue;
      const it = await db.items.get(itemId);
      if (!it) continue;
      const lastWornAt = !it.lastWornAt || it.lastWornAt < date ? date : it.lastWornAt;
      await db.items.update(itemId, { wearCount: it.wearCount + 1, lastWornAt, updatedAt: now });
    }
  });
  return id;
}

/** « Je la porte aujourd'hui ». */
export function wearToday(itemIds: string[], outfitId?: string): Promise<string> {
  return wearOn(todayISODate(), itemIds, outfitId);
}

/**
 * Retire une entrée de l'historique (erreur de saisie) et recalcule
 * les compteurs et dates de dernière utilisation des pièces concernées.
 */
export async function removeWearEntry(entryId: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.items, db.wearLog, db.calendar, async () => {
    const entry = await db.wearLog.get(entryId);
    if (!entry) return;
    await db.wearLog.delete(entryId);
    const now = new Date().toISOString();
    for (const itemId of entry.itemIds) {
      const logs = await db.wearLog.where("itemIds").equals(itemId).toArray();
      const days = [...new Set(logs.map((l) => l.date))].sort();
      await db.items.update(itemId, { wearCount: days.length, lastWornAt: days[days.length - 1], updatedAt: now });
    }
    // Une date planifiée marquée « portée » ce jour-là redevient simplement planifiée.
    await db.calendar
      .where("date")
      .equals(entry.date)
      .modify((c) => {
        if (c.worn && c.itemIds.every((i) => entry.itemIds.includes(i))) c.worn = false;
      });
  });
}

// ------------------------------------------------------------------ collections

const DEFAULT_COLLECTIONS = ["Travail", "Quotidien", "Soirée", "Vacances", "Été", "Hiver", "Looks préférés"];
const slugId = (name: string) =>
  `col-${name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")}`;

/** Crée les collections proposées par défaut, une seule fois. */
export async function ensureDefaultCollections(): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.collections, db.settings, async () => {
    if (await db.settings.get("collectionsSeeded")) return;
    const now = new Date().toISOString();
    const existing = await db.collections.count();
    if (existing === 0) {
      await db.collections.bulkAdd(
        DEFAULT_COLLECTIONS.map<Collection>((name, order) => ({ id: slugId(name), name, order, createdAt: now, updatedAt: now })),
      );
    }
    await db.settings.put({ key: "collectionsSeeded", value: true, updatedAt: now });
  });
}

export async function createCollection(name: string): Promise<string> {
  const db = getDB();
  const last = await db.collections.orderBy("order").last();
  const now = new Date().toISOString();
  const id = uuid();
  await db.collections.add({ id, name: name.trim() || tr("Collection"), order: (last?.order ?? -1) + 1, createdAt: now, updatedAt: now });
  return id;
}

export async function renameCollection(id: string, name: string): Promise<void> {
  await getDB().collections.update(id, { name: name.trim() || tr("Collection"), updatedAt: new Date().toISOString() });
}

/** Supprime une collection (les tenues sont conservées). */
export async function deleteCollection(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.collections, db.outfits, async () => {
    await db.collections.delete(id);
    await db.outfits
      .where("collectionIds")
      .equals(id)
      .modify((o) => {
        o.collectionIds = o.collectionIds.filter((c) => c !== id);
      });
  });
}
