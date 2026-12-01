/**
 * Format du fichier de sauvegarde (.zip) — documenté pour rester lisible dans le temps.
 *
 *   manifest.json   description, versions, nombres d'éléments, empreintes SHA-256
 *   data.json       toutes les tables (vêtements, catégories, tenues, calendrier,
 *                   historique, wishlist, valises, réglages, Style DNA…)
 *   images/<id>.<ext>  toutes les photos (originales, détourées, miniatures)
 *
 * formatVersion augmente si la structure change ; l'app sait relire les versions antérieures.
 */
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
} from "@/lib/db";

export const BACKUP_FORMAT = "fashion-studio-backup";
export const BACKUP_FORMAT_VERSION = 1;

export type ImageMeta = Omit<StoredImage, "blob"> & { file: string };

export interface BackupTables {
  items: WardrobeItem[];
  categories: Category[];
  outfits: Outfit[];
  collections: Collection[];
  calendar: CalendarEntry[];
  wearLog: WearLogEntry[];
  wishlist: WishlistItem[];
  trips: Trip[];
  settings: SettingRecord[];
  images: ImageMeta[];
}

export const TABLE_NAMES: Array<keyof BackupTables> = [
  "items",
  "categories",
  "outfits",
  "collections",
  "calendar",
  "wearLog",
  "wishlist",
  "trips",
  "settings",
  "images",
];

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  appVersion: string;
  schemaVersion: number;
  createdAt: string;
  dressingId: string | null;
  ownerName: string;
  counts: Record<keyof BackupTables, number>;
  /** Empreinte SHA-256 de chaque fichier de l'archive (hors manifest). */
  checksums: Record<string, string>;
}

export function extensionFor(mime: string): string {
  if (mime.includes("webp")) return "webp";
  if (mime.includes("png")) return "png";
  return "jpg";
}
