/**
 * Inspirations (contenu local, aucune connexion) :
 *  - associations de couleurs classiques ;
 *  - idées de looks, reconstituées avec les pièces réelles du dressing.
 */
import type { OutfitSlot } from "@/lib/db";
import type { EngineItem } from "../generator/engine";
import { NEUTRALS } from "../generator/rules";
import { withFrenchWords } from "@/lib/i18n/understand";

export interface ColorPairing {
  id: string;
  title: string;
  colors: string[];
  note: string;
  request: string;
}

export const COLOR_PAIRINGS: ColorPairing[] = [
  { id: "camel-blanc", title: "Camel & blanc", colors: ["camel", "blanc", "jean"], note: "Intemporel et lumineux, parfait pour la mi-saison.", request: "une tenue en camel et blanc" },
  { id: "noir-dore", title: "Noir & doré", colors: ["noir", "dore"], note: "Le duo du soir : sobre, avec une touche précieuse.", request: "une tenue élégante en noir" },
  { id: "bordeaux-rose", title: "Bordeaux & rose poudré", colors: ["bordeaux", "rose-poudre", "ecru"], note: "Ton sur ton féminin, adouci par l'écru.", request: "une tenue en bordeaux et rose poudré" },
  { id: "marine-rouge", title: "Marine & rouge", colors: ["marine", "rouge", "blanc"], note: "L'esprit marinière, chic et gai.", request: "une tenue en marine et rouge" },
  { id: "sauge-ecru", title: "Vert sauge & écru", colors: ["sauge", "ecru", "beige"], note: "Doux et naturel, idéal au printemps.", request: "une tenue en vert sauge" },
  { id: "gris-lilas", title: "Gris & lilas", colors: ["gris", "lilas"], note: "Une touche pastel qui illumine le gris.", request: "une tenue en gris et lilas" },
  { id: "kaki-camel", title: "Kaki & camel", colors: ["kaki", "camel", "marron"], note: "Palette terre, chaleureuse en automne.", request: "une tenue en kaki et camel" },
  { id: "total-beige", title: "Total look beige", colors: ["beige", "ecru", "camel"], note: "Camaïeu raffiné : variez les matières.", request: "une tenue en beige" },
];

export interface LookPart {
  slot: OutfitSlot;
  label: string;
  /** Mots recherchés dans le nom ou le type de la pièce (au moins un). */
  words?: string[];
  colors?: string[];
}

export interface LookIdea {
  id: string;
  title: string;
  note: string;
  parts: LookPart[];
}

export const LOOK_IDEAS: LookIdea[] = [
  {
    id: "chemise-jean",
    title: "Chemise blanche & jean",
    note: "Le classique parfait : rentrez la chemise, ajoutez des mocassins.",
    parts: [
      { slot: "top", label: "Chemise blanche", words: ["chemise"], colors: ["blanc", "ecru"] },
      { slot: "bottom", label: "Jean", words: ["jean"] },
      { slot: "shoes", label: "Mocassins ou bottines", words: ["mocassin", "bottine", "derby"] },
    ],
  },
  {
    id: "robe-veste-jean",
    title: "Robe & veste en jean",
    note: "La robe passe au quotidien avec une veste en jean et des baskets.",
    parts: [
      { slot: "onepiece", label: "Robe", words: ["robe"] },
      { slot: "outerwear", label: "Veste en jean", words: ["jean"] },
      { slot: "shoes", label: "Baskets", words: ["basket"] },
    ],
  },
  {
    id: "pull-jupe-bottes",
    title: "Pull, jupe & bottes",
    note: "Douillet et féminin : maille épaisse et jupe fluide.",
    parts: [
      { slot: "top", label: "Pull", words: ["pull", "gilet", "maille"] },
      { slot: "bottom", label: "Jupe", words: ["jupe"] },
      { slot: "shoes", label: "Bottes", words: ["botte", "bottine"] },
    ],
  },
  {
    id: "blazer-tshirt",
    title: "Blazer & t-shirt",
    note: "Le blazer rend chic un simple t-shirt et un jean.",
    parts: [
      { slot: "outerwear", label: "Blazer", words: ["blazer", "veste"] },
      { slot: "top", label: "T-shirt", words: ["t-shirt", "tee", "top"] },
      { slot: "bottom", label: "Jean ou pantalon", words: ["jean", "pantalon"] },
      { slot: "shoes", label: "Baskets ou mocassins", words: ["basket", "mocassin"] },
    ],
  },
  {
    id: "trench-escarpins",
    title: "Trench & escarpins",
    note: "L'allure parisienne : trench ouvert, pantalon droit, talons.",
    parts: [
      { slot: "outerwear", label: "Trench", words: ["trench", "manteau"] },
      { slot: "bottom", label: "Pantalon", words: ["pantalon"] },
      { slot: "shoes", label: "Escarpins", words: ["escarpin"] },
    ],
  },
  {
    id: "total-noir",
    title: "Total look noir",
    note: "Toujours juste : jouez sur les matières et un bijou doré.",
    parts: [
      { slot: "top", label: "Haut noir", colors: ["noir", "anthracite"] },
      { slot: "bottom", label: "Bas noir", colors: ["noir", "anthracite"] },
      { slot: "shoes", label: "Chaussures noires", colors: ["noir"] },
    ],
  },
  {
    id: "couleur-neutre",
    title: "Une couleur, le reste neutre",
    note: "Une seule pièce colorée, tout le reste en basiques : effet garanti.",
    parts: [
      { slot: "top", label: "Haut coloré", colors: ["rouge", "rose", "vert", "bleu", "jaune", "orange", "violet", "bordeaux", "corail", "moutarde", "lilas", "sauge", "rose-poudre"] },
      { slot: "bottom", label: "Bas neutre", colors: [...NEUTRALS] },
      { slot: "shoes", label: "Chaussures neutres", colors: [...NEUTRALS] },
    ],
  },
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Trouve les pièces du dressing qui réalisent l'idée (ou dit ce qui manque). */
export function matchLook(idea: LookIdea, items: EngineItem[]): { found: Array<{ part: LookPart; item: EngineItem }>; missing: LookPart[] } {
  const found: Array<{ part: LookPart; item: EngineItem }> = [];
  const missing: LookPart[] = [];
  const used = new Set<string>();
  for (const part of idea.parts) {
    const candidates = items.filter((it) => {
      if (it.excluded || used.has(it.id) || it.slot !== part.slot) return false;
      const text = withFrenchWords(norm(`${it.name} ${it.subcategory ?? ""} ${it.material ?? ""}`));
      if (part.words && !part.words.some((w) => text.includes(w))) return false;
      if (part.colors && !part.colors.includes(it.primaryColor)) return false;
      return true;
    });
    // Préférence aux pièces les moins portées : l'idée sert aussi à redécouvrir.
    const pick = candidates.sort((a, b) => a.wearCount - b.wearCount)[0];
    if (pick) {
      used.add(pick.id);
      found.push({ part, item: pick });
    } else missing.push(part);
  }
  return { found, missing };
}

export function countWithColors(items: EngineItem[], colors: string[]): number {
  return items.filter((i) => colors.includes(i.primaryColor) || i.secondaryColors.some((c) => colors.includes(c))).length;
}
