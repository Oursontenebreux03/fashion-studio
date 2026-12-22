/**
 * Gestion des versions du format de sauvegarde.
 *
 *  - `upgradeTables` convertit une sauvegarde d'un ancien format vers le format actuel,
 *    étape par étape (v1 → v2 → …). Ajouter une étape ici à chaque évolution du format.
 *  - `normalizeTables` complète les champs manquants (sauvegardes faites par une version
 *    antérieure de l'app, au même format) et rejette les enregistrements inutilisables.
 */
import { BackupError } from "./errors";
import { BACKUP_FORMAT_VERSION, type BackupTables } from "./format";
import { tr } from "@/lib/i18n";

type Step = (tables: BackupTables) => BackupTables;

/** Étapes de migration : clé = version de départ. (Aucune pour l'instant : v1 est la première.) */
const STEPS: Record<number, Step> = {};

export function upgradeTables(fromVersion: number, tables: BackupTables): BackupTables {
  let t = tables;
  for (let v = fromVersion; v < BACKUP_FORMAT_VERSION; v++) {
    const step = STEPS[v];
    if (!step) throw new BackupError(tr("Format de sauvegarde v{0} non pris en charge.", v));
    t = step(t);
  }
  return t;
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;

export function normalizeTables(t: BackupTables): BackupTables {
  const now = new Date().toISOString();
  const stamp = <T extends { createdAt?: string; updatedAt?: string }>(r: T) => ({ ...r, createdAt: r.createdAt ?? now, updatedAt: r.updatedAt ?? r.createdAt ?? now });

  for (const it of t.items) {
    if (!str(it.name) || !str(it.categoryId)) throw new BackupError(tr("Un vêtement de la sauvegarde est incomplet (nom ou catégorie manquant)."));
  }

  return {
    ...t,
    items: t.items.map((it) =>
      stamp({
        ...it,
        primaryColor: str(it.primaryColor) ? it.primaryColor : "multi",
        secondaryColors: arr<string>(it.secondaryColors),
        seasons: arr(it.seasons),
        styles: arr<string>(it.styles),
        favorite: Boolean(it.favorite),
        excluded: Boolean(it.excluded),
        wearCount: Number.isFinite(it.wearCount) ? it.wearCount : 0,
      }),
    ),
    categories: t.categories.map((c, i) =>
      stamp({ ...c, subcategories: arr<string>(c.subcategories), order: Number.isFinite(c.order) ? c.order : i, slot: c.slot ?? "accessory", isDefault: Boolean(c.isDefault) }),
    ),
    outfits: t.outfits.map((o) =>
      stamp({ ...o, itemIds: arr<string>(o.itemIds), slots: o.slots ?? {}, collectionIds: arr<string>(o.collectionIds), favorite: Boolean(o.favorite), source: o.source ?? "manual" }),
    ),
    collections: t.collections.map((c, i) => stamp({ ...c, order: Number.isFinite(c.order) ? c.order : i })),
    calendar: t.calendar.map((e) => stamp({ ...e, itemIds: arr<string>(e.itemIds), worn: Boolean(e.worn) })),
    wearLog: t.wearLog.map((w) => ({ ...w, itemIds: arr<string>(w.itemIds), createdAt: w.createdAt ?? now })),
    wishlist: t.wishlist.map((w) => stamp({ ...w, purchased: Boolean(w.purchased) })),
    trips: t.trips.map((tr) =>
      stamp({
        ...tr,
        days: Number.isFinite(tr.days) ? tr.days : 1,
        activities: arr<string>(tr.activities),
        itemIds: arr<string>(tr.itemIds),
        packedItemIds: arr<string>(tr.packedItemIds),
        outfitIds: arr<string>(tr.outfitIds),
      }),
    ),
    settings: t.settings.filter((s) => str(s.key)).map((s) => ({ ...s, updatedAt: s.updatedAt ?? now })),
  };
}
