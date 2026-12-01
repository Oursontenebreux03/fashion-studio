/**
 * Style DNA : le profil de style de l'utilisatrice, stocké sur le téléphone
 * (réglage « styleDna », inclus dans les sauvegardes).
 *
 * Deux parties :
 *  - les préférences DÉCLARÉES (couleurs, styles, confort) ;
 *  - ce que l'app APPREND des gestes : tenues aimées, enregistrées, portées,
 *    favorites, refusées. Chaque geste ajoute des points aux pièces, couleurs,
 *    styles et associations concernés. Les anciens points s'estompent
 *    doucement pour que le profil suive l'évolution des goûts.
 */
import { getDB, getSetting, setSetting, SettingKeys } from "@/lib/db";

export interface StyleDNA {
  version: 1;
  favoriteColors: string[];
  avoidedColors: string[];
  favoriteStyles: string[];
  avoidedStyles: string[];
  /** « Le confort d'abord » : talons hauts écartés, chaussures plates favorisées. */
  comfortFirst: boolean;
  learned: {
    colors: Record<string, number>;
    styles: Record<string, number>;
    items: Record<string, number>;
    /** Associations de deux pièces : clé "idA|idB" (triée). */
    pairs: Record<string, number>;
  };
  feedback: { likes: number; dislikes: number; saves: number; wears: number; favorites: number };
  updatedAt: string;
}

export function emptyDNA(): StyleDNA {
  return {
    version: 1,
    favoriteColors: [],
    avoidedColors: [],
    favoriteStyles: [],
    avoidedStyles: [],
    comfortFirst: false,
    learned: { colors: {}, styles: {}, items: {}, pairs: {} },
    feedback: { likes: 0, dislikes: 0, saves: 0, wears: 0, favorites: 0 },
    updatedAt: new Date().toISOString(),
  };
}

export async function loadDNA(): Promise<StyleDNA> {
  const stored = await getSetting<StyleDNA>(SettingKeys.styleDna);
  if (!stored) return emptyDNA();
  const base = emptyDNA();
  return { ...base, ...stored, learned: { ...base.learned, ...stored.learned }, feedback: { ...base.feedback, ...stored.feedback } };
}

export async function saveDNA(dna: StyleDNA): Promise<void> {
  await setSetting(SettingKeys.styleDna, { ...dna, updatedAt: new Date().toISOString() });
}

export async function updatePreferences(patch: Partial<Pick<StyleDNA, "favoriteColors" | "avoidedColors" | "favoriteStyles" | "avoidedStyles" | "comfortFirst">>) {
  const dna = await loadDNA();
  await saveDNA({ ...dna, ...patch });
}

export async function resetLearning(): Promise<void> {
  const dna = await loadDNA();
  const empty = emptyDNA();
  await saveDNA({ ...dna, learned: empty.learned, feedback: empty.feedback });
}

export type Signal = "like" | "dislike" | "save" | "wear" | "favorite";

const WEIGHTS: Record<Signal, number> = { like: 2, dislike: -2.5, save: 2, wear: 3, favorite: 1.5 };
const FEEDBACK_KEY: Record<Signal, keyof StyleDNA["feedback"]> = {
  like: "likes",
  dislike: "dislikes",
  save: "saves",
  wear: "wears",
  favorite: "favorites",
};
const DECAY = 0.97;
const CLAMP = 20;
const MAX_PAIRS = 300;

export interface LearnPiece {
  id: string;
  primaryColor: string;
  styles: string[];
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function bump(map: Record<string, number>, key: string, delta: number) {
  map[key] = Math.max(-CLAMP, Math.min(CLAMP, (map[key] ?? 0) + delta));
}

function decay(map: Record<string, number>) {
  for (const k of Object.keys(map)) {
    map[k] *= DECAY;
    if (Math.abs(map[k]) < 0.05) delete map[k];
  }
}

/** Calcul pur (testable) : applique un geste au profil. */
export function applySignal(dna: StyleDNA, pieces: LearnPiece[], signal: Signal): StyleDNA {
  const next: StyleDNA = structuredClone(dna);
  const L = next.learned;
  for (const m of [L.colors, L.styles, L.items, L.pairs]) decay(m);
  const w = WEIGHTS[signal];
  for (const p of pieces) {
    bump(L.items, p.id, w);
    bump(L.colors, p.primaryColor, w * 0.6);
    for (const s of p.styles) bump(L.styles, s, w * 0.5);
  }
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) bump(L.pairs, pairKey(pieces[i].id, pieces[j].id), w * 0.7);
  }
  const pairs = Object.entries(L.pairs);
  if (pairs.length > MAX_PAIRS) {
    L.pairs = Object.fromEntries(pairs.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, MAX_PAIRS));
  }
  next.feedback[FEEDBACK_KEY[signal]] += 1;
  return next;
}

/** Enregistre un geste (tenue aimée, portée…) dans le Style DNA. */
export async function learn(pieces: LearnPiece[], signal: Signal): Promise<void> {
  if (!pieces.length) return;
  await saveDNA(applySignal(await loadDNA(), pieces, signal));
}

/** Convertit le Style DNA en préférences utilisables par le générateur. */
export function toPreferences(dna: StyleDNA): import("../generator/personal").Preferences {
  return {
    favoriteColors: new Set(dna.favoriteColors),
    avoidedColors: new Set(dna.avoidedColors),
    favoriteStyles: new Set(dna.favoriteStyles),
    avoidedStyles: new Set(dna.avoidedStyles),
    comfortFirst: dna.comfortFirst,
    colorScore: new Map(Object.entries(dna.learned.colors)),
    styleScore: new Map(Object.entries(dna.learned.styles)),
    itemScore: new Map(Object.entries(dna.learned.items)),
    pairScore: new Map(Object.entries(dna.learned.pairs)),
  };
}

/** Même chose à partir d'identifiants de vêtements (pages qui n'ont que les ids). */
export async function learnFromItemIds(ids: string[], signal: Signal): Promise<void> {
  const items = await getDB().items.bulkGet(ids);
  await learn(
    items.filter((i): i is NonNullable<typeof i> => Boolean(i)).map((i) => ({ id: i.id, primaryColor: i.primaryColor, styles: i.styles })),
    signal,
  );
}
