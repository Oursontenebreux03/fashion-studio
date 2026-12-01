import { uuid } from "@/lib/utils";
import { getDB } from "./db";
import type { Profile } from "./types";

/** Clés de réglages connues (évite les fautes de frappe). */
export const SettingKeys = {
  profile: "profile",
  styleDna: "styleDna",
  lastBackup: "lastBackup",
  storagePersistAsked: "storagePersistAsked",
  theme: "theme",
} as const;

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const rec = await getDB().settings.get(key);
  return rec?.value as T | undefined;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await getDB().settings.put({ key, value, updatedAt: new Date().toISOString() });
}

/**
 * Profil de ce dressing. Créé au premier lancement avec un identifiant unique :
 * il permettra de reconnaître une sauvegarde provenant d'un autre dressing.
 */
export async function ensureProfile(): Promise<Profile> {
  const db = getDB();
  return db.transaction("rw", db.settings, async () => {
    const existing = await getSetting<Profile>(SettingKeys.profile);
    if (existing) return existing;
    const profile: Profile = {
      dressingId: uuid(),
      firstName: "",
      onboarded: false,
      createdAt: new Date().toISOString(),
    };
    await setSetting(SettingKeys.profile, profile);
    return profile;
  });
}

export async function updateProfile(patch: Partial<Omit<Profile, "dressingId" | "createdAt">>): Promise<Profile> {
  const current = await ensureProfile();
  const next = { ...current, ...patch };
  await setSetting(SettingKeys.profile, next);
  return next;
}
