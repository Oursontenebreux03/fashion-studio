/**
 * Règles de style du générateur (aucune IA : des règles explicites, modifiables).
 *  - saisons : déclarées sur le vêtement, sinon déduites de son type ;
 *  - formalité : du sport (0) à la soirée (4), pour éviter baskets de sport + robe de gala ;
 *  - couleurs : base neutre + 1 couleur, couleurs voisines ou complémentaires.
 */
import { getColor, hexToRgb } from "@/lib/colors";
import type { Season } from "@/lib/db";
import { tr } from "@/lib/i18n";
import { withFrenchWords } from "@/lib/i18n/understand";

export const SEASON_LABELS: Record<Season, string> = {
  printemps: "printemps",
  ete: "été",
  automne: "automne",
  hiver: "hiver",
};

/** Saison actuelle (hémisphère nord). */
export function currentSeason(date = new Date()): Season {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return "printemps";
  if (m >= 6 && m <= 8) return "ete";
  if (m >= 9 && m <= 11) return "automne";
  return "hiver";
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const WARM_WORDS = ["short", "debardeur", "sandale", "tong", "espadrille", "maillot", "bikini", "lin"];
const COLD_WORDS = ["manteau", "doudoune", "pull", "botte", "bottine", "echarpe", "bonnet", "gant", "laine", "cachemire", "velours"];

/** Saisons d'un vêtement : celles saisies, sinon déduites du type / de la matière, sinon toutes. */
export function effectiveSeasons(it: { seasons: Season[]; subcategory?: string; material?: string; name: string }): Season[] {
  if (it.seasons.length) return it.seasons;
  const text = withFrenchWords(norm([it.subcategory, it.material, it.name].filter(Boolean).join(" ")));
  if (WARM_WORDS.some((w) => text.includes(w))) return ["printemps", "ete"];
  if (COLD_WORDS.some((w) => text.includes(w))) return ["automne", "hiver"];
  return [];
}

export function fitsSeason(it: Parameters<typeof effectiveSeasons>[0], season: Season): boolean {
  const s = effectiveSeasons(it);
  return s.length === 0 || s.includes(season);
}

/** Niveau de formalité de chaque style (0 = sport, 4 = soirée). */
export const STYLE_FORMALITY: Record<string, number> = {
  Sport: 0,
  Streetwear: 1,
  Décontracté: 1,
  Rock: 1.5,
  Bohème: 1.5,
  Romantique: 2,
  Minimaliste: 2,
  Classique: 2.5,
  Chic: 3,
  Travail: 3,
  Élégant: 3.5,
  Soirée: 4,
};

/** Formalité implicite de certains types, si aucun style n'est renseigné. */
const TYPE_FORMALITY: Array<[string, number]> = [
  ["jogging", 0],
  ["baskets", 1],
  ["t-shirt", 1],
  ["sweat", 1],
  ["sac a dos", 1],
  ["short", 1],
  ["jean", 1.5],
  ["chemise", 2.5],
  ["mocassin", 2.5],
  ["blazer", 3],
  ["escarpin", 3.5],
  ["pochette", 3.5],
];

export function formality(it: { styles: string[]; subcategory?: string }): number | null {
  const known = it.styles.map((s) => STYLE_FORMALITY[s]).filter((v): v is number => v !== undefined);
  if (known.length) return known.reduce((a, b) => a + b, 0) / known.length;
  if (it.subcategory) {
    const sub = norm(it.subcategory);
    const hit = TYPE_FORMALITY.find(([w]) => sub.includes(w));
    if (hit) return hit[1];
  }
  return null;
}

/** Couleurs « basiques » qui s'accordent avec tout. */
export const NEUTRALS = new Set(["noir", "anthracite", "gris", "blanc", "ecru", "beige", "camel", "marron", "marine", "jean", "dore", "argent"]);
const PASTELS = new Set(["rose-poudre", "sauge", "lilas", "bleu-ciel"]);

function hue(id: string): number {
  const c = getColor(id);
  if (!c) return 0;
  const [r, g, b] = hexToRgb(c.hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** Deux couleurs vives vont-elles ensemble ? (voisines, complémentaires ou pastels) */
export function harmonious(a: string, b: string): boolean {
  if (a === b) return true;
  if (a === "multi" || b === "multi") return false;
  if (PASTELS.has(a) && PASTELS.has(b)) return true;
  const d = Math.abs(hue(a) - hue(b));
  const diff = Math.min(d, 360 - d);
  return diff <= 40 || (diff >= 150 && diff <= 210);
}

export function colorName(id: string): string {
  return tr(getColor(id)?.name)?.toLowerCase() ?? id;
}
