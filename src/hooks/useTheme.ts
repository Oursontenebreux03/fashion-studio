"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback } from "react";
import { getDB, setSetting, SettingKeys } from "@/lib/db";
import { applyTheme, type ThemePreference } from "@/lib/theme";

/** Préférence de thème (enregistrée localement, incluse dans les sauvegardes). */
export function useTheme() {
  const pref = useLiveQuery(async () => {
    const rec = await getDB().settings.get(SettingKeys.theme);
    return (rec?.value as ThemePreference | undefined) ?? "system";
  });

  const setTheme = useCallback(async (next: ThemePreference) => {
    applyTheme(next);
    await setSetting(SettingKeys.theme, next);
  }, []);

  return { theme: pref ?? "system", ready: pref !== undefined, setTheme };
}
