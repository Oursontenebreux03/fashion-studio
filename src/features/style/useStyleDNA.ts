"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDB, SettingKeys } from "@/lib/db";
import { emptyDNA, toPreferences, type StyleDNA } from "./dna";

/** Style DNA courant (mis à jour en direct) et préférences prêtes pour le générateur. */
export function useStyleDNA() {
  return useLiveQuery(async () => {
    const rec = await getDB().settings.get(SettingKeys.styleDna);
    const base = emptyDNA();
    const stored = rec?.value as StyleDNA | undefined;
    const dna: StyleDNA = stored
      ? { ...base, ...stored, learned: { ...base.learned, ...stored.learned }, feedback: { ...base.feedback, ...stored.feedback } }
      : base;
    return { dna, preferences: toPreferences(dna) };
  });
}
