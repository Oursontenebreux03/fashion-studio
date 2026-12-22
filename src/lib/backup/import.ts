/**
 * Restauration d'une sauvegarde.
 *
 * Étapes, dans cet ordre :
 *  1. lecture de l'archive et contrôle d'intégrité (empreintes SHA-256) ;
 *  2. validation des données et des relations (catégories, photos) ;
 *  3. résumé présenté à l'utilisatrice, qui confirme ;
 *  4. copie de sécurité des données actuelles ;
 *  5. remplacement en UNE transaction : en cas d'erreur, rien n'est modifié.
 */
import { strFromU8, unzip, type Unzipped } from "fflate";
import { DB_SCHEMA_VERSION, getDB, getSetting, SettingKeys, type Profile, type StoredImage } from "@/lib/db";
import { BackupError } from "./errors";
import { normalizeTables, upgradeTables } from "./migrations";
import { applyTheme, type ThemePreference } from "@/lib/theme";
import { createBackup } from "./export";
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, TABLE_NAMES, type BackupManifest, type BackupTables } from "./format";
import { saveSafetySnapshot } from "./safety";
import { sha256Hex } from "./sha256";
import { tr } from "@/lib/i18n";

export { BackupError };

export interface RestorePlan {
  manifest: BackupManifest;
  tables: BackupTables;
  files: Unzipped;
  /** La sauvegarde provient-elle d'un autre dressing que celui de ce téléphone (qui n'est pas vide) ? */
  otherDressing: boolean;
  /** Nombre de vêtements actuellement sur ce téléphone. */
  currentItems: number;
  warnings: string[];
}

function unzipAsync(bytes: Uint8Array): Promise<Unzipped> {
  return new Promise((resolve, reject) => unzip(bytes, (err, data) => (err ? reject(err) : resolve(data))));
}

function parseJson<T>(files: Unzipped, name: string): T {
  const raw = files[name];
  if (!raw) throw new BackupError(tr("Fichier « {0} » absent : ce n'est pas une sauvegarde complète.", name));
  try {
    return JSON.parse(strFromU8(raw)) as T;
  } catch {
    throw new BackupError(tr("Le fichier « {0} » est endommagé.", name));
  }
}

function assertUniqueIds(list: Array<{ id?: string; key?: string }>, table: string) {
  const seen = new Set<string>();
  for (const rec of list) {
    const id = rec.id ?? rec.key;
    if (typeof id !== "string" || !id) throw new BackupError(tr("Données invalides dans « {0} » (identifiant manquant).", table));
    if (seen.has(id)) throw new BackupError(tr("Doublon détecté dans « {0} ».", table));
    seen.add(id);
  }
}

/** Lit et vérifie une sauvegarde, sans rien modifier. */
export async function readBackup(file: Blob): Promise<RestorePlan> {
  let files: Unzipped;
  try {
    files = await unzipAsync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new BackupError(tr("Ce fichier n'est pas une archive ZIP valide."));
  }

  const manifest = parseJson<BackupManifest>(files, "manifest.json");
  if (manifest.format !== BACKUP_FORMAT) throw new BackupError(tr("Ce fichier n'est pas une sauvegarde de Fashion Studio."));
  if (typeof manifest.formatVersion !== "number" || manifest.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new BackupError(tr("Cette sauvegarde vient d'une version plus récente de l'application. Mettez l'application à jour puis réessayez."));
  }
  if (typeof manifest.schemaVersion === "number" && manifest.schemaVersion > DB_SCHEMA_VERSION) {
    throw new BackupError(tr("Cette sauvegarde utilise un format de données plus récent. Mettez l'application à jour puis réessayez."));
  }

  // 1. Intégrité : chaque fichier listé doit être présent et identique.
  for (const [name, expected] of Object.entries(manifest.checksums ?? {})) {
    const bytes = files[name];
    if (!bytes) throw new BackupError(tr("Fichier manquant dans la sauvegarde : {0}.", name));
    if ((await sha256Hex(bytes)) !== expected) throw new BackupError(tr("Fichier endommagé : {0}. La sauvegarde ne peut pas être restaurée.", name));
  }
  if (!manifest.checksums?.["data.json"]) throw new BackupError(tr("Empreinte des données absente : sauvegarde incomplète."));

  // 2. Données.
  const parsed = parseJson<{ tables: BackupTables }>(files, "data.json");
  if (!parsed?.tables || typeof parsed.tables !== "object") throw new BackupError(tr("Données absentes de la sauvegarde."));
  const raw = parsed.tables;
  for (const name of TABLE_NAMES) {
    if (raw[name] === undefined) raw[name] = [] as never;
    if (!Array.isArray(raw[name])) throw new BackupError(tr("Table « {0} » invalide.", name));
    assertUniqueIds(raw[name] as Array<{ id?: string; key?: string }>, name);
  }
  // Ancien format → format actuel, puis champs manquants complétés.
  const tables = normalizeTables(upgradeTables(manifest.formatVersion, raw));
  if (tables.categories.length === 0) throw new BackupError(tr("La sauvegarde ne contient aucune catégorie."));

  // 3. Relations.
  const warnings: string[] = [];
  const categoryIds = new Set(tables.categories.map((c) => c.id));
  const imageIds = new Set(tables.images.map((i) => i.id));
  for (const img of tables.images) {
    if (!files[img.file]) throw new BackupError(tr("Photo manquante dans la sauvegarde : {0}.", img.file));
  }
  for (const it of tables.items) {
    if (!categoryIds.has(it.categoryId)) throw new BackupError(tr("Le vêtement « {0} » fait référence à une catégorie absente.", it.name));
    for (const ref of [it.imageOriginalId, it.imageCutoutId, it.imageThumbId]) {
      if (ref && !imageIds.has(ref)) {
        warnings.push(tr("Une photo de « {0} » est absente : le vêtement sera restauré sans elle.", it.name));
        break;
      }
    }
  }

  const current = await getSetting<Profile>(SettingKeys.profile);
  const currentItems = await getDB().items.count();
  // Un téléphone neuf (dressing vide) qui reçoit une sauvegarde : c'est une migration, pas un mélange.
  const otherDressing = currentItems > 0 && Boolean(manifest.dressingId && current?.dressingId && manifest.dressingId !== current.dressingId);
  return { manifest, tables, files, otherDressing, currentItems, warnings };
}

/**
 * Remplace toutes les données par celles de la sauvegarde.
 * Une copie de sécurité des données actuelles est faite juste avant.
 */
export async function applyRestore(plan: RestorePlan, { safety = true } = {}): Promise<void> {
  const db = getDB();
  const { tables, files } = plan;

  if (safety) {
    const current = await createBackup();
    await saveSafetySnapshot(current.blob, current.manifest.counts.items);
  }

  // Préparation hors transaction (création des Blobs).
  const imageIds = new Set(tables.images.map((i) => i.id));
  const images: StoredImage[] = tables.images.map(({ file, ...meta }) => ({
    ...meta,
    blob: new Blob([files[file] as Uint8Array<ArrayBuffer>], { type: meta.mime }),
  }));
  const items = tables.items.map((it) => ({
    ...it,
    imageOriginalId: it.imageOriginalId && imageIds.has(it.imageOriginalId) ? it.imageOriginalId : undefined,
    imageCutoutId: it.imageCutoutId && imageIds.has(it.imageCutoutId) ? it.imageCutoutId : undefined,
    imageThumbId: it.imageThumbId && imageIds.has(it.imageThumbId) ? it.imageThumbId : undefined,
  }));

  const all = [db.items, db.images, db.categories, db.outfits, db.collections, db.calendar, db.wearLog, db.wishlist, db.trips, db.settings];
  await db.transaction("rw", all, async () => {
    await Promise.all(all.map((t) => t.clear()));
    await db.categories.bulkAdd(tables.categories);
    await db.images.bulkAdd(images);
    await db.items.bulkAdd(items);
    await db.outfits.bulkAdd(tables.outfits);
    await db.collections.bulkAdd(tables.collections);
    await db.calendar.bulkAdd(tables.calendar);
    await db.wearLog.bulkAdd(tables.wearLog);
    await db.wishlist.bulkAdd(tables.wishlist);
    await db.trips.bulkAdd(tables.trips);
    await db.settings.bulkAdd(tables.settings);
  });

  const theme = tables.settings.find((s) => s.key === SettingKeys.theme)?.value as ThemePreference | undefined;
  applyTheme(theme ?? "system");
}
