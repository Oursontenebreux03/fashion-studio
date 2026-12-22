/**
 * Opérations sur les vêtements (base locale).
 * Toutes les écritures multi-tables passent par une transaction :
 * soit tout est enregistré, soit rien.
 */
import { getDB, type ImageKind, type Season, type StoredImage, type WardrobeItem } from "@/lib/db";
import { getColor } from "@/lib/colors";
import { makeThumbnail, type EncodedImage } from "@/lib/images/process";
import { todayISODate, uuid } from "@/lib/utils";
import { isEnglish, tr } from "@/lib/i18n";

/** Champs saisis dans le formulaire. */
export interface ItemFields {
  name: string;
  categoryId: string;
  subcategory?: string;
  primaryColor: string;
  secondaryColors: string[];
  seasons: Season[];
  material?: string;
  styles: string[];
  brand?: string;
  size?: string;
  price?: number;
  notes?: string;
  favorite: boolean;
  excluded: boolean;
}

export const EMPTY_ITEM: ItemFields = {
  name: "",
  categoryId: "",
  subcategory: undefined,
  primaryColor: "",
  secondaryColors: [],
  seasons: [],
  material: "",
  styles: [],
  brand: "",
  size: "",
  price: undefined,
  notes: "",
  favorite: false,
  excluded: false,
};

/** Nom proposé tant que l'utilisatrice n'en a pas saisi : « Pull rouge ». */
export function suggestName(subcategory: string | undefined, primaryColor: string): string {
  const base = tr(subcategory || "Pièce");
  const color = tr(getColor(primaryColor)?.name);
  if (!color) return base;
  return isEnglish() ? `${color} ${base.toLowerCase()}` : `${base} ${color.toLowerCase()}`;
}

/**
 * Images du formulaire :
 *  - `undefined` → inchangée ;
 *  - `null` → supprimée ;
 *  - EncodedImage → nouvelle image.
 */
export interface ItemImages {
  original?: EncodedImage | null;
  cutout?: EncodedImage | null;
}

function imageRecord(ownerId: string, kind: ImageKind, img: EncodedImage): StoredImage {
  return {
    id: uuid(),
    ownerId,
    kind,
    blob: img.blob,
    mime: img.mime,
    width: img.width,
    height: img.height,
    createdAt: new Date().toISOString(),
  };
}

function clean(fields: ItemFields): ItemFields {
  const opt = (s?: string) => (s && s.trim() ? s.trim() : undefined);
  return {
    ...fields,
    name: fields.name.trim(),
    subcategory: opt(fields.subcategory),
    material: opt(fields.material),
    brand: opt(fields.brand),
    size: opt(fields.size),
    notes: opt(fields.notes),
    price: fields.price !== undefined && Number.isFinite(fields.price) && fields.price >= 0 ? fields.price : undefined,
    secondaryColors: fields.secondaryColors.filter((c) => c !== fields.primaryColor),
  };
}

/** Prépare (hors transaction) les nouvelles images et la miniature. */
async function buildImageChanges(
  itemId: string,
  current: Pick<WardrobeItem, "imageOriginalId" | "imageCutoutId" | "imageThumbId"> | undefined,
  images: ItemImages,
) {
  const db = getDB();
  const toAdd: StoredImage[] = [];
  const toDelete: string[] = [];
  const refs = {
    imageOriginalId: current?.imageOriginalId,
    imageCutoutId: current?.imageCutoutId,
    imageThumbId: current?.imageThumbId,
  };

  if (images.original !== undefined) {
    if (refs.imageOriginalId) toDelete.push(refs.imageOriginalId);
    refs.imageOriginalId = undefined;
    if (images.original) {
      const rec = imageRecord(itemId, "original", images.original);
      toAdd.push(rec);
      refs.imageOriginalId = rec.id;
    }
  }
  if (images.cutout !== undefined) {
    if (refs.imageCutoutId) toDelete.push(refs.imageCutoutId);
    refs.imageCutoutId = undefined;
    if (images.cutout) {
      const rec = imageRecord(itemId, "cutout", images.cutout);
      toAdd.push(rec);
      refs.imageCutoutId = rec.id;
    }
  }

  // Miniature régénérée si une image a changé : priorité à la version détourée.
  if (images.original !== undefined || images.cutout !== undefined) {
    if (refs.imageThumbId) toDelete.push(refs.imageThumbId);
    refs.imageThumbId = undefined;
    const cutoutBlob =
      images.cutout !== undefined
        ? images.cutout?.blob
        : refs.imageCutoutId
          ? (await db.images.get(refs.imageCutoutId))?.blob
          : undefined;
    const originalBlob =
      images.original !== undefined
        ? images.original?.blob
        : refs.imageOriginalId
          ? (await db.images.get(refs.imageOriginalId))?.blob
          : undefined;
    const source = cutoutBlob ?? originalBlob;
    if (source) {
      const thumb = await makeThumbnail(source, Boolean(cutoutBlob));
      const rec = imageRecord(itemId, "thumb", thumb);
      toAdd.push(rec);
      refs.imageThumbId = rec.id;
    }
  }
  return { toAdd, toDelete, refs };
}

export async function createItem(fields: ItemFields, images: ItemImages): Promise<string> {
  const db = getDB();
  const id = uuid();
  const { toAdd, refs } = await buildImageChanges(id, undefined, images);
  const now = new Date().toISOString();
  const item: WardrobeItem = {
    ...clean(fields),
    id,
    wearCount: 0,
    ...refs,
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction("rw", db.items, db.images, async () => {
    await db.images.bulkAdd(toAdd);
    await db.items.add(item);
  });
  return id;
}

export async function updateItem(id: string, fields: ItemFields, images: ItemImages): Promise<void> {
  const db = getDB();
  const current = await db.items.get(id);
  if (!current) throw new Error(tr("Ce vêtement n'existe plus."));
  const { toAdd, toDelete, refs } = await buildImageChanges(id, current, images);
  await db.transaction("rw", db.items, db.images, async () => {
    await db.images.bulkAdd(toAdd);
    await db.images.bulkDelete(toDelete);
    await db.items.put({ ...current, ...clean(fields), ...refs, updatedAt: new Date().toISOString() });
  });
}

/** Supprime un vêtement, ses photos, et le retire des tenues / plannings / valises. */
export async function deleteItem(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", [db.items, db.images, db.outfits, db.calendar, db.trips], async () => {
    await db.images.where("ownerId").equals(id).delete();
    await db.items.delete(id);
    const now = new Date().toISOString();
    await db.outfits
      .where("itemIds")
      .equals(id)
      .modify((o) => {
        o.itemIds = o.itemIds.filter((x) => x !== id);
        delete o.slots[id];
        o.updatedAt = now;
      });
    await db.calendar.toCollection().modify((e) => {
      if (e.itemIds.includes(id)) e.itemIds = e.itemIds.filter((x) => x !== id);
    });
    await db.trips.toCollection().modify((t) => {
      t.itemIds = t.itemIds.filter((x) => x !== id);
      t.packedItemIds = t.packedItemIds.filter((x) => x !== id);
    });
  });
}

export async function toggleFavorite(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.items, async () => {
    const item = await db.items.get(id);
    if (item) await db.items.update(id, { favorite: !item.favorite, updatedAt: new Date().toISOString() });
  });
}

/** « Je l'ai porté aujourd'hui » : compteur, date et historique. */
export async function markWornToday(id: string): Promise<{ already: boolean }> {
  const db = getDB();
  const today = todayISODate();
  return db.transaction("rw", db.items, db.wearLog, async () => {
    const item = await db.items.get(id);
    if (!item) throw new Error(tr("Ce vêtement n'existe plus."));
    const existing = await db.wearLog.where("date").equals(today).filter((e) => !e.outfitId && e.itemIds.includes(id)).first();
    if (existing) return { already: true };
    await db.wearLog.add({ id: uuid(), date: today, itemIds: [id], createdAt: new Date().toISOString() });
    await db.items.update(id, { wearCount: item.wearCount + 1, lastWornAt: today, updatedAt: new Date().toISOString() });
    return { already: false };
  });
}
