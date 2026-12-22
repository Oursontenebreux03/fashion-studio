import { strToU8, zip, type Zippable } from "fflate";
import { DB_SCHEMA_VERSION, getDB, SettingKeys, type Profile } from "@/lib/db";
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, extensionFor, type BackupManifest, type BackupTables, type ImageMeta } from "./format";
import { sha256Hex } from "./sha256";
import { tr } from "@/lib/i18n";

export interface BackupFile {
  blob: Blob;
  filename: string;
  size: number;
  manifest: BackupManifest;
}

function zipAsync(files: Zippable): Promise<Uint8Array> {
  return new Promise((resolve, reject) => zip(files, (err, data) => (err ? reject(err) : resolve(data))));
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

/**
 * Crée la sauvegarde complète du dressing, entièrement hors ligne.
 * Lecture dans une seule transaction : l'instantané est cohérent.
 */
export async function createBackup(onProgress?: (done: number, total: number) => void): Promise<BackupFile> {
  const db = getDB();
  const snapshot = await db.transaction("r", [db.items, db.categories, db.outfits, db.collections, db.calendar, db.wearLog, db.wishlist, db.trips, db.settings, db.images], async () => ({
    items: await db.items.toArray(),
    categories: await db.categories.toArray(),
    outfits: await db.outfits.toArray(),
    collections: await db.collections.toArray(),
    calendar: await db.calendar.toArray(),
    wearLog: await db.wearLog.toArray(),
    wishlist: await db.wishlist.toArray(),
    trips: await db.trips.toArray(),
    settings: await db.settings.toArray(),
    images: await db.images.toArray(),
  }));

  const files: Zippable = {};
  const checksums: Record<string, string> = {};
  const imageMeta: ImageMeta[] = [];

  let done = 0;
  for (const img of snapshot.images) {
    onProgress?.(done++, snapshot.images.length);
    const { blob, ...meta } = img;
    const file = `images/${img.id}.${extensionFor(img.mime)}`;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Images déjà compressées : stockées sans recompression (plus rapide, même taille).
    files[file] = [bytes, { level: 0 }];
    checksums[file] = await sha256Hex(bytes);
    imageMeta.push({ ...meta, file });
  }

  const tables: BackupTables = { ...snapshot, images: imageMeta };
  const dataBytes = strToU8(JSON.stringify({ tables }));
  files["data.json"] = [dataBytes, { level: 6 }];
  checksums["data.json"] = await sha256Hex(dataBytes);

  const profile = snapshot.settings.find((s) => s.key === SettingKeys.profile)?.value as Profile | undefined;
  const createdAt = new Date().toISOString();
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0",
    schemaVersion: DB_SCHEMA_VERSION,
    createdAt,
    dressingId: profile?.dressingId ?? null,
    ownerName: profile?.firstName ?? "",
    counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, (v as unknown[]).length])) as BackupManifest["counts"],
    checksums,
  };
  files["manifest.json"] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];

  const bytes = await zipAsync(files);
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" });
  const who = profile?.firstName ? `-${slug(profile.firstName)}` : "";
  const filename = `fashion-studio${who}-${createdAt.slice(0, 10)}.zip`;
  return { blob, filename, size: blob.size, manifest };
}

/** Résultat de l'enregistrement du fichier. */
export type SaveOutcome = "shared" | "downloaded" | "cancelled";

/**
 * Enregistre le fichier : feuille de partage du téléphone si possible
 * (« Enregistrer dans Fichiers », AirDrop, Drive…), sinon téléchargement.
 * Doit être appelé directement depuis un toucher de l'utilisatrice.
 */
export async function saveBackupFile(backup: BackupFile): Promise<SaveOutcome> {
  const file = new File([backup.blob], backup.filename, { type: "application/zip" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  if (isTouch && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: tr("Sauvegarde de mon dressing") });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      // Partage indisponible : on retombe sur le téléchargement.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = backup.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}
