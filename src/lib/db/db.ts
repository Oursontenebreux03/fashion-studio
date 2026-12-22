import Dexie, { type EntityTable } from "dexie";
import { buildDefaultCategories } from "./default-categories";
import type {
  CalendarEntry,
  Category,
  Collection,
  Outfit,
  SettingRecord,
  StoredImage,
  Trip,
  WardrobeItem,
  WearLogEntry,
  WishlistItem,
} from "./types";
import { tr } from "@/lib/i18n";

/**
 * Base de données locale du dressing (IndexedDB via Dexie).
 *
 * ⚠️ Évolutions du schéma : ne JAMAIS modifier une version existante.
 * Ajouter `this.version(N + 1).stores({...}).upgrade(...)` : Dexie migre
 * les données en place, sans rien effacer.
 *
 * Remarque : IndexedDB ne sait pas indexer les booléens — les champs
 * `favorite`, `excluded`… sont filtrés en mémoire (dressing = quelques
 * centaines d'articles, c'est instantané).
 */
export const DB_NAME = "fashion-studio";
export const DB_SCHEMA_VERSION = 1;

export class FashionStudioDB extends Dexie {
  items!: EntityTable<WardrobeItem, "id">;
  images!: EntityTable<StoredImage, "id">;
  categories!: EntityTable<Category, "id">;
  outfits!: EntityTable<Outfit, "id">;
  collections!: EntityTable<Collection, "id">;
  calendar!: EntityTable<CalendarEntry, "id">;
  wearLog!: EntityTable<WearLogEntry, "id">;
  wishlist!: EntityTable<WishlistItem, "id">;
  trips!: EntityTable<Trip, "id">;
  settings!: EntityTable<SettingRecord, "key">;

  constructor() {
    super(DB_NAME);

    this.version(1).stores({
      items: "id, categoryId, createdAt, updatedAt, lastWornAt, wearCount, primaryColor, *seasons, *styles",
      images: "id, ownerId, kind",
      categories: "id, order",
      outfits: "id, createdAt, updatedAt, *itemIds, *collectionIds",
      collections: "id, order",
      calendar: "id, date, outfitId",
      wearLog: "id, date, outfitId, *itemIds",
      wishlist: "id, categoryId, createdAt",
      trips: "id, startDate, createdAt",
      settings: "key",
    });

    // Premier lancement : catégories par défaut.
    this.on("populate", (tx) => {
      const now = new Date().toISOString();
      tx.table("categories").bulkAdd(buildDefaultCategories(now));
    });
  }
}

let instance: FashionStudioDB | null = null;

/** Accès unique à la base (créée à la demande, côté navigateur uniquement). */
export function getDB(): FashionStudioDB {
  if (typeof window === "undefined") {
    throw new Error(tr("La base locale n'est accessible que dans le navigateur."));
  }
  instance ??= new FashionStudioDB();
  return instance;
}
