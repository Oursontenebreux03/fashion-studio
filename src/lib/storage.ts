/**
 * Stockage persistant : demande au navigateur de ne jamais effacer
 * automatiquement les données du dressing (important sur iPhone).
 */

export interface StorageInfo {
  supported: boolean;
  persisted: boolean;
  usage: number;
  quota: number;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const sm = typeof navigator !== "undefined" ? navigator.storage : undefined;
  if (!sm?.estimate) return { supported: false, persisted: false, usage: 0, quota: 0 };
  const [estimate, persisted] = await Promise.all([
    sm.estimate(),
    sm.persisted ? sm.persisted() : Promise.resolve(false),
  ]);
  return { supported: true, persisted, usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 };
}

/** Retourne true si le stockage est (désormais) persistant. */
export async function requestPersistentStorage(): Promise<boolean> {
  const sm = typeof navigator !== "undefined" ? navigator.storage : undefined;
  if (!sm?.persist) return false;
  if (await sm.persisted?.()) return true;
  try {
    return await sm.persist();
  } catch {
    return false;
  }
}
