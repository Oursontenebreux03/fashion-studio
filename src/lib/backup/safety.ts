/**
 * Copie de sécurité automatique, prise juste avant chaque restauration.
 * Stockée dans une base séparée sur le téléphone : si la restauration ne convient pas,
 * on peut revenir en arrière d'un toucher.
 */
import Dexie, { type EntityTable } from "dexie";

interface SafetySnapshot {
  id: "last";
  blob: Blob;
  items: number;
  createdAt: string;
}

class SafetyDB extends Dexie {
  snapshots!: EntityTable<SafetySnapshot, "id">;
  constructor() {
    super("fashion-studio-safety");
    this.version(1).stores({ snapshots: "id" });
  }
}

let db: SafetyDB | null = null;
const getSafetyDB = () => (db ??= new SafetyDB());

export async function saveSafetySnapshot(blob: Blob, items: number): Promise<void> {
  await getSafetyDB().snapshots.put({ id: "last", blob, items, createdAt: new Date().toISOString() });
}

export async function getSafetySnapshot(): Promise<SafetySnapshot | undefined> {
  return getSafetyDB().snapshots.get("last");
}
