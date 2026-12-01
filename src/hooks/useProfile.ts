"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDB, SettingKeys, type Profile } from "@/lib/db";

/** Profil courant, mis à jour en direct. `undefined` pendant le chargement. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => {
    const rec = await getDB().settings.get(SettingKeys.profile);
    return (rec?.value as Profile | undefined) ?? null;
  });
}
