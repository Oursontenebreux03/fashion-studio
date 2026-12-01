/**
 * Fusion d'une sauvegarde avec le dressing actuel (au lieu de tout remplacer).
 *
 * Règles :
 *  - même identifiant des deux côtés → on garde la version modifiée le plus récemment ;
 *  - pièce d'un autre dressing identique à une pièce existante (même nom, catégorie,
 *    couleur et marque) → doublon : on garde la pièce existante, et les tenues, dates
 *    et historiques importés pointent vers elle ;
 *  - réglages (profil, thème, Style DNA, météo…) : ceux de ce téléphone sont conservés ;
 *  - compteurs « porté » recalculés pour rester cohérents avec l'historique fusionné.
 * Tout se fait en UNE transaction, après une copie de sécurité.
 */
import type { EntityTable } from "dexie";
import { getDB, type StoredImage, type WardrobeItem } from "@/lib/db";
import { createBackup } from "./export";
import type { RestorePlan } from "./import";
import { saveSafetySnapshot } from "./safety";

export interface MergeReport {
  added: number;
  updated: number;
  kept: number;
  duplicates: number;
}

const norm = (s?: string) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const itemKey = (i: WardrobeItem) => [norm(i.name), i.categoryId, i.primaryColor, norm(i.brand)].join("|");

export async function applyMerge(plan: RestorePlan): Promise<MergeReport> {
  const db = getDB();
  const current = await createBackup();
  await saveSafetySnapshot(current.blob, current.manifest.counts.items);

  const t = structuredClone({ ...plan.tables, images: plan.tables.images });
  const report: MergeReport = { added: 0, updated: 0, kept: 0, duplicates: 0 };

  // Blobs préparés hors transaction.
  const blobs = new Map<string, StoredImage>(
    t.images.map(({ file, ...meta }) => [meta.id, { ...meta, blob: new Blob([plan.files[file] as Uint8Array<ArrayBuffer>], { type: meta.mime }) }]),
  );

  const tables = [db.items, db.images, db.categories, db.outfits, db.collections, db.calendar, db.wearLog, db.wishlist, db.trips, db.settings];
  await db.transaction("rw", tables, async () => {
    // 1. Doublons de contenu (pièces d'un autre dressing déjà présentes ici).
    const localItems = await db.items.toArray();
    const localIds = new Set(localItems.map((i) => i.id));
    const byKey = new Map(localItems.map((i) => [itemKey(i), i.id]));
    const remap = new Map<string, string>();
    for (const it of t.items) {
      if (localIds.has(it.id)) continue;
      const same = byKey.get(itemKey(it));
      if (same) remap.set(it.id, same);
    }
    const mapId = (id: string) => remap.get(id) ?? id;
    const mapIds = (ids: string[]) => [...new Set(ids.map(mapId))];
    report.duplicates = remap.size;
    t.items = t.items.filter((i) => !remap.has(i.id));
    for (const o of t.outfits) {
      o.itemIds = mapIds(o.itemIds);
      o.slots = Object.fromEntries(Object.entries(o.slots).map(([k, v]) => [mapId(k), v]));
    }
    for (const e of t.calendar) e.itemIds = mapIds(e.itemIds);
    for (const w of t.wearLog) w.itemIds = mapIds(w.itemIds);
    for (const tr of t.trips) {
      tr.itemIds = mapIds(tr.itemIds);
      tr.packedItemIds = mapIds(tr.packedItemIds);
      tr.looks = tr.looks?.map((l) => ({ ...l, itemIds: mapIds(l.itemIds) }));
    }

    // 2. Fusion par identifiant (version la plus récente).
    const neededImages = new Set<string>();
    const mergeTable = async <R extends { id: string; updatedAt?: string }>(
      table: EntityTable<R, "id">,
      records: R[],
      onWin?: (r: R) => void,
      combine?: (local: R, incoming: R) => R,
    ) => {
      for (const r of records) {
        const local = await table.get(r.id as never);
        if (!local) {
          await table.put(r);
          report.added++;
          onWin?.(r);
        } else if ((r.updatedAt ?? "") > (local.updatedAt ?? "")) {
          await table.put(combine ? combine(local, r) : r);
          report.updated++;
          onWin?.(r);
        } else {
          if (combine) await table.put(combine(r, local));
          report.kept++;
        }
      }
    };
    const needImg = (...ids: Array<string | undefined>) => ids.forEach((i) => i && neededImages.add(i));

    // Catégories : on réunit les types (sous-catégories) des deux côtés.
    await mergeTable(db.categories, t.categories, undefined, (older, newer) => ({
      ...newer,
      subcategories: [...new Set([...newer.subcategories, ...older.subcategories])],
    }));
    await mergeTable(db.items, t.items, (i) => needImg(i.imageOriginalId, i.imageCutoutId, i.imageThumbId));
    await mergeTable(db.outfits, t.outfits);
    await mergeTable(db.collections, t.collections);
    await mergeTable(db.calendar, t.calendar);
    await mergeTable(db.wishlist, t.wishlist, (w) => needImg(w.imageId));
    await mergeTable(db.trips, t.trips);

    // Historique : ajout des entrées absentes (identifiants uniques).
    for (const w of t.wearLog) {
      if (!(await db.wearLog.get(w.id))) {
        await db.wearLog.add(w);
        report.added++;
      }
    }
    // Photos : seulement celles dont les fiches importées ont besoin.
    for (const id of neededImages) {
      const img = blobs.get(id);
      if (img && !(await db.images.get(id))) await db.images.add(img);
    }
    // Réglages : ceux de ce téléphone priment ; on n'ajoute que les clés absentes.
    for (const s of t.settings) {
      if (!(await db.settings.get(s.key))) await db.settings.add(s);
    }

    // 3. Compteurs cohérents avec l'historique fusionné.
    const log = await db.wearLog.toArray();
    const days = new Map<string, Set<string>>();
    for (const e of log) for (const id of e.itemIds) days.set(id, (days.get(id) ?? new Set()).add(e.date));
    await db.items.toCollection().modify((it) => {
      const d = days.get(it.id);
      if (!d) return;
      const sorted = [...d].sort();
      it.wearCount = Math.max(it.wearCount, d.size);
      const last = sorted[sorted.length - 1];
      if (!it.lastWornAt || last > it.lastWornAt) it.lastWornAt = last;
    });
  });

  return report;
}
