import { getDB, type WishlistItem } from "@/lib/db";
import type { EncodedImage } from "@/lib/images/process";
import { uuid } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export interface WishFields {
  name: string;
  brand?: string;
  categoryId?: string;
  color?: string;
  price?: number;
  link?: string;
  notes?: string;
}

/** Lien accepté seulement s'il commence par http(s). */
export function cleanLink(link?: string): string | undefined {
  const l = link?.trim();
  if (!l) return undefined;
  const withScheme = /^https?:\/\//i.test(l) ? l : `https://${l}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function clean(f: WishFields): WishFields {
  const opt = (s?: string) => (s && s.trim() ? s.trim() : undefined);
  return {
    name: f.name.trim() || tr("Article"),
    brand: opt(f.brand),
    categoryId: f.categoryId || undefined,
    color: f.color || undefined,
    price: f.price !== undefined && Number.isFinite(f.price) && f.price >= 0 ? f.price : undefined,
    link: cleanLink(f.link),
    notes: opt(f.notes),
  };
}

/** Crée ou met à jour un article ; `image` : undefined = inchangée, null = supprimée. */
export async function saveWish(id: string | null, fields: WishFields, image?: EncodedImage | null): Promise<string> {
  const db = getDB();
  const now = new Date().toISOString();
  const wishId = id ?? uuid();
  await db.transaction("rw", db.wishlist, db.images, async () => {
    const current = id ? await db.wishlist.get(id) : undefined;
    let imageId = current?.imageId;
    if (image !== undefined) {
      if (imageId) await db.images.delete(imageId);
      imageId = undefined;
      if (image) {
        imageId = uuid();
        await db.images.add({ id: imageId, ownerId: wishId, kind: "wishlist", blob: image.blob, mime: image.mime, width: image.width, height: image.height, createdAt: now });
      }
    }
    const rec: WishlistItem = {
      ...(current ?? { purchased: false, createdAt: now }),
      ...clean(fields),
      id: wishId,
      imageId,
      updatedAt: now,
    } as WishlistItem;
    await db.wishlist.put(rec);
  });
  return wishId;
}

export async function setPurchased(id: string, purchased: boolean): Promise<void> {
  await getDB().wishlist.update(id, { purchased, updatedAt: new Date().toISOString() });
}

export async function deleteWish(id: string): Promise<void> {
  const db = getDB();
  await db.transaction("rw", db.wishlist, db.images, async () => {
    await db.images.where("ownerId").equals(id).delete();
    await db.wishlist.delete(id);
  });
}
