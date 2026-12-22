/**
 * Générateur de tenues — 100 % local, à partir des vêtements réellement présents.
 *
 * Principe : on tire au hasard de nombreuses tenues candidates (en respectant les
 * pièces verrouillées et exclues), on note chacune selon des règles de style
 * (couleurs, saison, formalité, variété), puis on choisit parmi les meilleures
 * avec une part de hasard pour ne pas proposer toujours la même chose.
 */
import type { OutfitSlot, Season } from "@/lib/db";
import type { OccasionProfile } from "../style/occasions";
import { isHeel, occasionScore, outerwearChanceFor, preferenceScore, unsuitedFor, weatherScore, type Preferences, type WeatherLike } from "./personal";
import { colorName, effectiveSeasons, fitsSeason, formality, harmonious, NEUTRALS, SEASON_LABELS } from "./rules";
import { tr } from "@/lib/i18n";

export interface EngineItem {
  id: string;
  name: string;
  slot: OutfitSlot;
  subcategory?: string;
  material?: string;
  primaryColor: string;
  secondaryColors: string[];
  seasons: Season[];
  styles: string[];
  favorite: boolean;
  excluded: boolean;
  wearCount: number;
  lastWornAt?: string;
  imageThumbId?: string;
  imageCutoutId?: string;
}

export type Look = Partial<Record<OutfitSlot, EngineItem>>;
export type OptionalSlot = "outerwear" | "bag" | "accessory";
export type OptionalMode = "auto" | "on" | "off";

export interface Proposal {
  look: Look;
  score: number;
  reasons: string[];
  signature: string;
}

export interface GenerateOptions {
  items: EngineItem[];
  season: Season;
  /** Style souhaité (facultatif) : les pièces de ce style sont privilégiées. */
  style?: string | null;
  /** Pièces imposées, par emplacement. */
  locked?: Partial<Record<OutfitSlot, EngineItem>>;
  /** Pièces à ne pas proposer (en plus de celles marquées « exclues »). */
  avoidIds?: Set<string>;
  optional?: Partial<Record<OptionalSlot, OptionalMode>>;
  /** Combinaisons récentes (à éviter) et nombre d'apparitions récentes de chaque pièce. */
  recentSignatures?: Set<string>;
  recentItemUse?: Map<string, number>;
  /** Date du jour (AAAA-MM-JJ), pour éviter les pièces portées très récemment. */
  today?: string;
  /** Goûts de l'utilisatrice (Style DNA). */
  preferences?: Preferences;
  /** Occasion demandée au styliste (travail, soirée…). */
  occasion?: OccasionProfile | null;
  /** Météo du jour (facultative) : le générateur fonctionne aussi sans. */
  weather?: WeatherLike | null;
  /** Couleurs demandées explicitement (« en noir »). */
  wantedColors?: string[];
  count?: number;
  rng?: () => number;
}

/** Ordre d'affichage des pièces d'une tenue. */
export const SLOT_ORDER: OutfitSlot[] = ["outerwear", "top", "onepiece", "bottom", "shoes", "bag", "accessory"];

export const SLOT_NAMES: Record<OutfitSlot, string> = {
  top: "Haut",
  bottom: "Bas",
  onepiece: "Robe / combinaison",
  outerwear: "Veste / manteau",
  shoes: "Chaussures",
  bag: "Sac",
  accessory: "Accessoire",
};

/** Générateur pseudo-aléatoire reproductible (même graine → même suite). */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function signatureOf(look: Look): string {
  return Object.values(look)
    .map((it) => it!.id)
    .sort()
    .join("|");
}

/** Ce qui manque pour composer une tenue complète. */
export function missingForOutfit(items: EngineItem[]): string[] {
  const usable = items.filter((i) => !i.excluded);
  const has = (s: OutfitSlot) => usable.some((i) => i.slot === s);
  const missing: string[] = [];
  if (!has("onepiece") && !(has("top") && has("bottom"))) {
    if (!has("top")) missing.push(tr("un haut"));
    if (!has("bottom")) missing.push(tr("un bas"));
  }
  if (!has("shoes")) missing.push(tr("une paire de chaussures"));
  return missing;
}

const pick = <T>(list: T[], rng: () => number): T => list[Math.floor(rng() * list.length)];

const OUTERWEAR_CHANCE: Record<Season, number> = { hiver: 0.95, automne: 0.8, printemps: 0.45, ete: 0.08 };

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000);
}

interface Pools {
  bySlot: Record<OutfitSlot, EngineItem[]>;
}

function buildPools(opts: GenerateOptions): Pools {
  const avoid = opts.avoidIds ?? new Set<string>();
  const bySlot = Object.fromEntries(SLOT_ORDER.map((s) => [s, [] as EngineItem[]])) as Record<OutfitSlot, EngineItem[]>;
  for (const it of opts.items) {
    if (it.excluded || avoid.has(it.id)) continue;
    bySlot[it.slot].push(it);
  }
  for (const slot of SLOT_ORDER) {
    let pool = bySlot[slot];
    // Saison : on garde les pièces adaptées s'il y en a.
    // Avec la météo du jour (plus précise que le calendrier), c'est la température qui décide (voir plus bas).
    if (!opts.weather) {
      const seasonal = pool.filter((it) => fitsSeason(it, opts.season));
      if (seasonal.length) pool = seasonal;
    }
    // Style souhaité : pièces de ce style (ou sans style renseigné) en priorité.
    if (opts.style) {
      const styled = pool.filter((it) => it.styles.includes(opts.style!));
      const open = pool.filter((it) => it.styles.includes(opts.style!) || it.styles.length === 0);
      if (styled.length) pool = open;
    }
    // Occasion : on écarte les pièces déconseillées s'il reste des alternatives.
    if (opts.occasion) {
      const suited = pool.filter((it) => !unsuitedFor(it, opts.occasion!));
      if (suited.length) pool = suited;
    }
    // Couleurs à éviter (Style DNA) : écartées s'il reste des alternatives.
    if (opts.preferences?.avoidedColors.size) {
      const ok = pool.filter((it) => !opts.preferences!.avoidedColors.has(it.primaryColor));
      if (ok.length) pool = ok;
    }
    // Météo : pas de pièces d'hiver par forte chaleur, ni de pièces d'été par temps froid.
    if (opts.weather) {
      const w = opts.weather;
      const ok = pool.filter((it) => {
        const s = effectiveSeasons(it);
        if (!s.length) return true;
        if (w.tmax >= 24) return s.some((x) => x === "printemps" || x === "ete");
        if (w.tmax <= 12) return s.some((x) => x === "automne" || x === "hiver");
        return true;
      });
      if (ok.length) pool = ok;
    }
    // « Le confort d'abord » : pas de talons hauts s'il existe d'autres chaussures.
    if (opts.preferences?.comfortFirst) {
      const flat = pool.filter((it) => !isHeel(it));
      if (flat.length) pool = flat;
    }
    bySlot[slot] = pool;
  }
  return { bySlot };
}

function buildCandidate(opts: GenerateOptions, pools: Pools, rng: () => number): Look | null {
  const locked = opts.locked ?? {};
  const { bySlot } = pools;
  const look: Look = {};
  const take = (slot: OutfitSlot): boolean => {
    if (locked[slot]) {
      look[slot] = locked[slot];
      return true;
    }
    if (!bySlot[slot].length) return false;
    look[slot] = pick(bySlot[slot], rng);
    return true;
  };

  // Base : robe / combinaison OU haut + bas.
  const canSeparates = Boolean((locked.top || bySlot.top.length) && (locked.bottom || bySlot.bottom.length));
  const canOnepiece = Boolean(locked.onepiece || bySlot.onepiece.length);
  let onepiece: boolean;
  if (locked.onepiece) onepiece = true;
  else if (locked.top || locked.bottom) onepiece = false;
  else if (canSeparates && canOnepiece) {
    const sep = Math.min(bySlot.top.length, bySlot.bottom.length);
    const base = Math.min(0.5, bySlot.onepiece.length / (bySlot.onepiece.length + sep));
    onepiece = rng() < Math.max(base, opts.occasion?.onepieceBias ?? 0);
  } else onepiece = canOnepiece;

  if (onepiece) {
    if (!take("onepiece")) return null;
  } else {
    if (!take("top") || !take("bottom")) return null;
  }
  if (!take("shoes")) return null;

  // Pièces facultatives.
  const mode = (s: OptionalSlot) => opts.optional?.[s] ?? "auto";
  const chance: Record<OptionalSlot, number> = {
    outerwear: opts.weather ? outerwearChanceFor(opts.weather) : OUTERWEAR_CHANCE[opts.season],
    bag: 0.85,
    accessory: 0.6,
  };
  for (const s of ["outerwear", "bag", "accessory"] as OptionalSlot[]) {
    if (locked[s]) {
      look[s] = locked[s];
      continue;
    }
    const m = mode(s);
    if (m === "off") continue;
    if (m === "on" || rng() < chance[s]) take(s);
  }
  return look;
}

/** Note une tenue et explique pourquoi. */
export function scoreLook(look: Look, opts: GenerateOptions): { score: number; reasons: string[] } {
  const pieces = Object.entries(look) as Array<[OutfitSlot, EngineItem]>;
  const main = pieces.filter(([s]) => s !== "bag" && s !== "accessory").map(([, it]) => it);
  const extras = pieces.filter(([s]) => s === "bag" || s === "accessory").map(([, it]) => it);
  let score = 0;
  const reasons: string[] = [];

  // --- Couleurs ---
  const accents = new Map<string, number>();
  for (const it of main) if (!NEUTRALS.has(it.primaryColor)) accents.set(it.primaryColor, (accents.get(it.primaryColor) ?? 0) + 1);
  for (const it of extras) if (!NEUTRALS.has(it.primaryColor)) accents.set(it.primaryColor, (accents.get(it.primaryColor) ?? 0) + 0.5);
  const colors = [...accents.keys()];
  if (colors.length === 0) {
    score += 4;
    reasons.push(tr("Palette neutre, facile à porter"));
  } else if (colors.length === 1) {
    score += colors[0] === "multi" ? 4 : 6;
    reasons.push(colors[0] === "multi" ? tr("Un imprimé mis en valeur par des basiques") : tr("Une touche de {0} sur une base neutre", colorName(colors[0])));
  } else if (colors.length === 2) {
    if (harmonious(colors[0], colors[1])) {
      score += 4;
      reasons.push(tr("Accord {0} et {1}", colorName(colors[0]), colorName(colors[1])));
    } else score -= 7;
  } else {
    score -= 6 * (colors.length - 2) + 4;
  }

  // --- Saison (remplacée par la météo quand elle est connue) ---
  if (opts.weather) {
    // rien : la météo est notée plus bas
  } else if (pieces.every(([, it]) => fitsSeason(it, opts.season))) {
    score += 3;
    reasons.push(tr("Pièces adaptées à la saison ({0})", tr(SEASON_LABELS[opts.season])));
  } else score -= 8;

  // --- Formalité et styles ---
  const levels = pieces.map(([, it]) => formality(it)).filter((v): v is number => v !== null);
  if (levels.length >= 2) {
    const spread = Math.max(...levels) - Math.min(...levels);
    score -= Math.max(0, spread - 1) * 6;
  }
  const styleCount = new Map<string, number>();
  for (const [, it] of pieces) for (const s of it.styles) styleCount.set(s, (styleCount.get(s) ?? 0) + 1);
  const shared = [...styleCount.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  if (shared.length) {
    score += Math.min(4, shared[0][1] * 1.5);
    reasons.push(tr("Style cohérent : {0}", tr(shared[0][0]).toLowerCase()));
  }
  if (opts.style) {
    const matching = pieces.filter(([, it]) => it.styles.includes(opts.style!)).length;
    score += matching * 1.5;
  }

  // --- Variété ---
  const sig = signatureOf(look);
  if (opts.recentSignatures?.has(sig)) score -= 25;
  let fresh = 0;
  for (const [, it] of pieces) {
    score -= 2 * (opts.recentItemUse?.get(it.id) ?? 0);
    if (opts.today && it.lastWornAt && daysBetween(it.lastWornAt, opts.today) <= 2) score -= 2;
    if (it.wearCount <= 1) fresh++;
    if (it.favorite) score += 0.75;
  }
  if (fresh >= 2) reasons.push(tr("Met en avant des pièces peu portées"));

  // --- Occasion, couleurs demandées, goûts personnels ---
  const all = pieces.map(([, it]) => it);
  if (opts.occasion) {
    const o = occasionScore(all, opts.occasion, colors.length);
    score += o.score;
    reasons.unshift(...o.reasons);
  }
  if (opts.wantedColors?.length) {
    const hits = all.filter((it) => opts.wantedColors!.includes(it.primaryColor) || it.secondaryColors.some((c) => opts.wantedColors!.includes(c)));
    score += hits.length ? 5 + hits.length : -4;
    if (hits.length) reasons.unshift(tr("Avec du {0}, comme demandé", colorName(hits[0].primaryColor)));
  }
  if (opts.weather) {
    const w = weatherScore(all, opts.weather);
    score += w.score;
    reasons.unshift(...w.reasons);
  }
  if (opts.preferences) {
    const p = preferenceScore(all, opts.preferences);
    score += p.score;
    reasons.push(...p.reasons);
  }

  return { score, reasons };
}

/**
 * Propose `count` tenues différentes (1 par défaut), de la meilleure à la moins bonne.
 * Retourne une liste vide si le dressing ne permet pas de tenue complète.
 */
export function generateOutfits(opts: GenerateOptions): Proposal[] {
  const rng = opts.rng ?? Math.random;
  const count = opts.count ?? 1;
  const pools = buildPools(opts);

  const candidates = new Map<string, Proposal>();
  const attempts = 160 + 40 * count;
  for (let i = 0; i < attempts; i++) {
    const look = buildCandidate(opts, pools, rng);
    if (!look) continue;
    const signature = signatureOf(look);
    if (candidates.has(signature)) continue;
    const { score, reasons } = scoreLook(look, opts);
    candidates.set(signature, { look, score: score + rng() * 2.5, reasons, signature });
  }

  // Sélection : parmi les meilleures, avec du hasard et en évitant de répéter les mêmes pièces.
  const chosen: Proposal[] = [];
  const used = new Map<string, number>();
  const all = [...candidates.values()];
  while (chosen.length < count && all.length) {
    const ranked = all
      .map((p) => ({
        p,
        adj: p.score - 4 * Object.values(p.look).reduce((n, it) => n + (used.get(it!.id) ?? 0), 0),
      }))
      .sort((a, b) => b.adj - a.adj);
    // Hasard seulement entre des tenues de qualité proche de la meilleure.
    const top = ranked.filter((r) => r.adj >= ranked[0].adj - 4).slice(0, 4);
    const best = top[Math.floor(rng() * top.length)].p;
    chosen.push(best);
    all.splice(all.indexOf(best), 1);
    for (const it of Object.values(best.look)) used.set(it!.id, (used.get(it!.id) ?? 0) + 1);
  }
  return chosen;
}
