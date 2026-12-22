import { getDB } from "@/lib/db";
import { prepareIncoming } from "@/lib/images/incoming";
import { detectColors } from "@/lib/images/process";
import { createItem, EMPTY_ITEM, suggestName, type ItemFields } from "./repository";
import { tr } from "@/lib/i18n";

export interface QuickItem {
  id: string;
  fields: ItemFields;
  preview: Blob;
  /** false : photo entière, le fond reste à retirer. */
  isCutout: boolean;
}

/** Image déposée → vêtement enregistré tout de suite, avec couleurs détectées et catégorie provisoire. */
export async function addDroppedImage(file: Blob, preferredCategoryId?: string | null): Promise<QuickItem> {
  const { kind, image } = await prepareIncoming(file);
  const isCutout = kind === "cutout";
  const db = getDB();
  const preferred = preferredCategoryId ? await db.categories.get(preferredCategoryId) : undefined;
  const category = preferred ?? (await db.categories.orderBy("order").first());
  if (!category) throw new Error(tr("Créez d'abord une catégorie dans votre dressing."));
  const [primaryColor = "multi", ...others] = await detectColors(image.blob, isCutout).catch(() => []);
  const fields: ItemFields = {
    ...EMPTY_ITEM,
    categoryId: category.id,
    primaryColor,
    secondaryColors: others.slice(0, 2),
    name: suggestName(undefined, primaryColor),
  };
  const id = await createItem(fields, isCutout ? { cutout: image } : { original: image });
  return { id, fields, preview: image.blob, isCutout };
}
