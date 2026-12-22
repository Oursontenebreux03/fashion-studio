/**
 * Personnalisation du générateur : préférences (Style DNA) et occasion.
 * Fonctions pures, appelées par le moteur lors de la notation des tenues.
 */
import type { OccasionProfile } from "../style/occasions";
import { colorName, formality, NEUTRALS } from "./rules";
import { tr } from "@/lib/i18n";

export interface Preferences {
  favoriteColors: Set<string>;
  avoidedColors: Set<string>;
  favoriteStyles: Set<string>;
  avoidedStyles: Set<string>;
  comfortFirst: boolean;
  /** Points appris (positifs = aimé, négatifs = refusé). */
  colorScore: Map<string, number>;
  styleScore: Map<string, number>;
  itemScore: Map<string, number>;
  pairScore: Map<string, number>;
}

interface PieceLike {
  id: string;
  primaryColor: string;
  styles: string[];
  subcategory?: string;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const hasType = (it: PieceLike, words: string[]) => {
  const sub = norm(it.subcategory ?? "");
  return sub !== "" && words.some((w) => sub.includes(w));
};

const HEELS = ["escarpin", "talon"];
const FLATS = ["basket", "ballerine", "mocassin", "bottine", "derby", "sandale plate"];

/** Points liés aux goûts de l'utilisatrice. */
export function preferenceScore(pieces: PieceLike[], prefs: Preferences): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  const favColor = pieces.find((p) => prefs.favoriteColors.has(p.primaryColor));
  for (const p of pieces) {
    if (prefs.favoriteColors.has(p.primaryColor)) score += 2.5;
    if (prefs.avoidedColors.has(p.primaryColor)) score -= 5;
    if (p.styles.some((s) => prefs.favoriteStyles.has(s))) score += 0.8;
    if (p.styles.some((s) => prefs.avoidedStyles.has(s))) score -= 3;
    // Appris
    score += clamp((prefs.itemScore.get(p.id) ?? 0) / 4, -2, 2);
    score += clamp((prefs.colorScore.get(p.primaryColor) ?? 0) / 8, -1, 1);
    for (const s of p.styles) score += clamp((prefs.styleScore.get(s) ?? 0) / 10, -0.8, 0.8);
    if (prefs.comfortFirst) {
      if (hasType(p, HEELS)) score -= 4;
      else if (hasType(p, FLATS)) score += 0.5;
    }
  }

  let pairs = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i].id;
      const b = pieces[j].id;
      pairs += prefs.pairScore.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0;
    }
  }
  score += clamp(pairs / 3, -3, 3);

  if (favColor && !NEUTRALS.has(favColor.primaryColor)) reasons.push(tr("Dans une de vos couleurs préférées ({0})", colorName(favColor.primaryColor)));
  else if (favColor) reasons.push(tr("Avec vos couleurs de prédilection"));
  if (pairs >= 3) reasons.push(tr("Une association que vous avez aimée"));
  if (prefs.comfortFirst && pieces.some((p) => hasType(p, FLATS))) reasons.push(tr("Le confort d'abord : chaussures plates"));
  return { score, reasons };
}

/** Points liés à l'occasion demandée (travail, soirée…). */
export function occasionScore(pieces: PieceLike[], occasion: OccasionProfile, accents: number): { score: number; reasons: string[] } {
  let score = 0;
  for (const p of pieces) {
    if (occasion.formality) {
      const f = formality(p);
      if (f !== null) {
        const [lo, hi] = occasion.formality;
        const d = f < lo ? lo - f : f > hi ? f - hi : 0;
        score += d === 0 ? 0.8 : -2.5 * d;
      }
    }
    if (occasion.preferStyles && p.styles.some((s) => occasion.preferStyles!.includes(s))) score += 1.2;
    if (occasion.avoidStyles && p.styles.some((s) => occasion.avoidStyles!.includes(s))) score -= 3;
    if (occasion.preferTypes && hasType(p, occasion.preferTypes)) score += 1.2;
    if (occasion.avoidTypes && hasType(p, occasion.avoidTypes)) score -= 3;
  }
  if (occasion.colorMood === "soft" && accents > 1) score -= 3;
  if (occasion.colorMood === "bold" && accents >= 1 && accents <= 2) score += 2;
  return { score, reasons: score > 0 ? [tr(occasion.reason)] : [] };
}

/** Talons hauts (écartés quand « Le confort d'abord » est activé). */
export function isHeel(it: PieceLike): boolean {
  return hasType(it, HEELS);
}

/** Une pièce est-elle déconseillée pour l'occasion ? (sert à filtrer quand c'est possible) */
export function unsuitedFor(it: PieceLike, occasion: OccasionProfile): boolean {
  if (occasion.avoidStyles && it.styles.some((s) => occasion.avoidStyles!.includes(s))) return true;
  if (occasion.avoidTypes && hasType(it, occasion.avoidTypes)) return true;
  return false;
}

/** Conditions météo (facultatives) transmises au générateur. */
export interface WeatherLike {
  tmin: number;
  tmax: number;
  rain: number;
  wind: number;
}

interface WeatherPiece extends PieceLike {
  material?: string;
  name: string;
}

const textOf = (it: WeatherPiece) => norm([it.subcategory, it.material, it.name].filter(Boolean).join(" "));
const RAIN_BAD = ["sandale", "ballerine", "daim", "suede", "escarpin", "tong", "espadrille", "satin", "soie"];
const RAIN_GOOD = ["botte", "bottine", "trench", "impermeable", "parka", "ciré", "cire"];
const WIND_BAD = ["jupe", "robe"];

/** Points liés à la météo du jour : pluie, vent, température. */
export function weatherScore(pieces: WeatherPiece[], w: WeatherLike): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (w.rain >= 60) {
    let good = false;
    for (const p of pieces) {
      const t = textOf(p);
      if (RAIN_BAD.some((k) => t.includes(k))) score -= 3;
      if (RAIN_GOOD.some((k) => t.includes(k))) {
        score += 1.5;
        good = true;
      }
    }
    if (good) reasons.push(tr("Pluie probable ({0} %) : pièces adaptées à la pluie", w.rain));
  }
  if (w.wind >= 40) {
    for (const p of pieces) if (WIND_BAD.some((k) => textOf(p).includes(k))) score -= 1.5;
  }
  reasons.push(tr("Pensée pour {0}° / {1}°", w.tmin, w.tmax));
  return { score, reasons };
}

/** Chance d'ajouter une veste selon la température maximale. */
export function outerwearChanceFor(w: WeatherLike): number {
  if (w.tmax <= 12) return 1;
  if (w.tmax <= 17) return 0.85;
  if (w.tmax <= 22) return 0.4;
  return 0.05;
}
