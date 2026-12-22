/**
 * Placement automatique des articles sur le mannequin.
 * Chaque article est rattaché à une ZONE du corps (d'après sa catégorie et les mots de son
 * type / nom), qui donne sa position, sa taille de départ et son niveau de superposition.
 */
import type { OutfitSlot } from "@/lib/db";
import { anchors, type BodySpec, type HeadBox } from "./mannequin";
import { withFrenchWords } from "@/lib/i18n/understand";

export type Zone =
  | "top"
  | "outerwear"
  | "pants"
  | "shorts"
  | "skirt"
  | "dress"
  | "jumpsuit"
  | "shoes"
  | "bag-hand"
  | "bag-shoulder"
  | "hat"
  | "glasses"
  | "necklace"
  | "scarf"
  | "earring"
  | "watch"
  | "bracelet"
  | "ring"
  | "belt"
  | "other";

/** Groupes de l'écran (onglets par zone du corps). */
export const GROUPS: Array<{ id: string; label: string; zones: Zone[] }> = [
  { id: "tops", label: "Hauts", zones: ["top"] },
  { id: "bottoms", label: "Bas", zones: ["pants", "shorts", "skirt"] },
  { id: "dresses", label: "Robes", zones: ["dress", "jumpsuit"] },
  { id: "outer", label: "Vestes", zones: ["outerwear"] },
  { id: "feet", label: "Pieds", zones: ["shoes"] },
  { id: "bags", label: "Sacs", zones: ["bag-hand", "bag-shoulder"] },
  { id: "head", label: "Tête", zones: ["hat", "glasses", "earring"] },
  { id: "jewels", label: "Bijoux", zones: ["necklace", "watch", "bracelet", "ring", "scarf", "belt"] },
  { id: "other", label: "Autres", zones: ["other"] },
];

export const ZONE_LABELS: Record<Zone, string> = {
  top: "Haut",
  outerwear: "Veste",
  pants: "Pantalon",
  shorts: "Short",
  skirt: "Jupe",
  dress: "Robe",
  jumpsuit: "Combinaison",
  shoes: "Chaussures",
  "bag-hand": "Sac (main)",
  "bag-shoulder": "Sac (épaule)",
  hat: "Chapeau",
  glasses: "Lunettes",
  necklace: "Collier",
  scarf: "Foulard",
  earring: "Boucle d'oreille",
  watch: "Montre",
  bracelet: "Bracelet",
  ring: "Bague",
  belt: "Ceinture",
  other: "Accessoire",
};

/** Niveau de superposition par défaut (plus grand = devant). Le visage est à 70. */
export const Z: Record<Zone, number> = {
  shoes: 10,
  pants: 20,
  shorts: 20,
  skirt: 22,
  jumpsuit: 24,
  top: 30,
  dress: 32,
  outerwear: 40,
  belt: 45,
  "bag-shoulder": 50,
  scarf: 55,
  necklace: 56,
  watch: 58,
  bracelet: 58,
  ring: 59,
  "bag-hand": 60,
  earring: 72,
  glasses: 74,
  hat: 76,
  other: 65,
};

export const FACE_Z = 70;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const has = (t: string, words: string[]) => words.some((w) => t.includes(w));

/** Zone d'un article d'après sa catégorie et le texte de son type / nom. */
export function zoneOf(it: { slot: OutfitSlot; subcategory?: string; name: string }): Zone {
  const t = withFrenchWords(norm(`${it.subcategory ?? ""} ${it.name}`));
  switch (it.slot) {
    case "top":
      return "top";
    case "outerwear":
      return "outerwear";
    case "bottom":
      if (has(t, ["skirt"])) return "skirt"; // « short skirt » n'est pas un short
      if (has(t, ["short", "bermuda"])) return "shorts";
      if (has(t, ["jupe"])) return "skirt";
      return "pants";
    case "onepiece":
      return has(t, ["combinaison", "salopette", "jumpsuit"]) ? "jumpsuit" : "dress";
    case "shoes":
      return "shoes";
    case "bag":
      return has(t, ["bandouliere", "cabas", "dos", "tote", "shopping", "besace"]) ? "bag-shoulder" : "bag-hand";
    case "accessory":
    default:
      if (has(t, ["chapeau", "casquette", "bonnet", "beret", "bob"])) return "hat";
      if (has(t, ["lunette"])) return "glasses";
      if (has(t, ["collier", "pendentif", "chaine", "sautoir"])) return "necklace";
      if (has(t, ["foulard", "echarpe", "etole", "cheche", "carre"])) return "scarf";
      if (has(t, ["boucle", "creole", "puce"])) return "earring";
      if (has(t, ["montre"])) return "watch";
      if (has(t, ["bracelet", "jonc", "manchette"])) return "bracelet";
      if (has(t, ["bague", "alliance"])) return "ring";
      if (has(t, ["ceinture"])) return "belt";
      if (has(t, ["bijou"])) return "necklace";
      return "other";
  }
}

/** Position d'un article : centre (x, y), largeur w (unités du mannequin), rotation (degrés), niveau z. */
export interface Layer {
  itemId: string;
  zone: Zone;
  x: number;
  y: number;
  w: number;
  rot: number;
  z: number;
}

/**
 * Emplacement automatique : l'image (proportions conservées) est inscrite dans la boîte
 * de sa zone, puis ancrée en haut (vêtements), en bas (chaussures) ou au centre.
 */
export function autoPlace(
  zone: Zone,
  aspect: number,
  spec: BodySpec,
  itemText = "",
  head?: HeadBox,
  headAspect?: number,
): Omit<Layer, "itemId" | "zone" | "z"> {
  const a = anchors(spec, head, headAspect);
  const t = norm(itemText);
  const long = has(t, ["longue", "long", "maxi", "midi"]);
  // Boîte : [x centre, haut, largeur max, hauteur max, ancrage vertical]
  let box: { cx: number; top: number; w: number; h: number; anchor: "top" | "bottom" | "center" };
  switch (zone) {
    case "top":
      box = { cx: 200, top: a.neck.y - 14, w: a.reach * 2 + 6, h: a.hip.y + 30 - (a.neck.y - 14), anchor: "top" };
      break;
    case "outerwear":
      box = { cx: 200, top: a.neck.y - 22, w: a.reach * 2 + 20, h: a.hip.y + 90 - (a.neck.y - 22), anchor: "top" };
      break;
    case "pants":
      box = { cx: 200, top: a.waist.y - 6, w: a.hipW + 36, h: a.ankle.y + 20 - a.waist.y, anchor: "top" };
      break;
    case "shorts":
      box = { cx: 200, top: a.waist.y - 6, w: a.hipW + 36, h: a.knee.y - 10 - a.waist.y, anchor: "top" };
      break;
    case "skirt":
      box = { cx: 200, top: a.waist.y - 6, w: a.hipW + 70, h: (long ? a.ankle.y : a.knee.y + 20) - a.waist.y, anchor: "top" };
      break;
    case "dress":
      box = { cx: 200, top: a.neck.y - 10, w: a.reach * 2, h: (long ? a.ankle.y + 10 : a.knee.y + 30) - a.neck.y, anchor: "top" };
      break;
    case "jumpsuit":
      box = { cx: 200, top: a.neck.y - 10, w: a.reach * 2, h: a.ankle.y + 20 - a.neck.y, anchor: "top" };
      break;
    case "shoes":
      box = { cx: a.feet.x, top: a.feet.y - 56, w: a.feetW + 16, h: 72, anchor: "bottom" };
      break;
    case "bag-hand":
      return fit({ cx: a.handR.x + 6, top: a.handR.y - 16, w: 96, h: 96, anchor: "top" }, aspect);
    case "bag-shoulder":
      return fit({ cx: a.shoulderR.x + 22, top: a.shoulderR.y - 8, w: 110, h: 220, anchor: "top" }, aspect);
    case "hat": {
      // Le chapeau suit la tête (taille et position) : il couvre le haut du crâne.
      const w = a.headW * 1.12;
      const g = fit({ cx: a.head.x, top: 0, w, h: a.headH * 0.55, anchor: "top" }, aspect);
      return { ...g, y: a.headTop.y + a.headH * 0.28 - g.w / aspect / 2 };
    }
    case "glasses":
      return { x: a.eyes.x, y: a.eyes.y, w: a.headW * 0.86, rot: 0 };
    case "necklace":
      return fitCenter({ x: 200, y: a.neck.y + 26 }, 70, 70, aspect);
    case "scarf":
      return fitCenter({ x: 200, y: a.neck.y + 14 }, 96, 110, aspect);
    case "earring":
      return fitCenter({ x: a.earR.x, y: a.earR.y + a.headH * 0.12 }, a.headW * 0.12, a.headH * 0.16, aspect);
    case "watch":
      return fitCenter({ x: a.wristL.x, y: a.wristL.y - 6 }, 24, 34, aspect);
    case "bracelet":
      return fitCenter({ x: a.wristR.x, y: a.wristR.y - 6 }, 24, 24, aspect);
    case "ring":
      return fitCenter({ x: a.handL.x, y: a.handL.y + 4 }, 12, 12, aspect);
    case "belt":
      return fitCenter({ x: 200, y: a.waist.y + 6 }, a.waistW + 36, 28, aspect);
    default:
      return fitCenter({ x: 200, y: a.bustY + 40 }, 120, 120, aspect);
  }
  return fit(box, aspect);
}

function fit(box: { cx: number; top: number; w: number; h: number; anchor: "top" | "bottom" | "center" }, aspect: number) {
  // aspect = largeur / hauteur de l'image
  let w = box.w;
  let h = w / aspect;
  if (h > box.h) {
    h = box.h;
    w = h * aspect;
  }
  const y = box.anchor === "top" ? box.top + h / 2 : box.anchor === "bottom" ? box.top + box.h - h / 2 : box.top + box.h / 2;
  return { x: box.cx, y, w, rot: 0 };
}

function fitCenter(c: { x: number; y: number }, maxW: number, maxH: number, aspect: number) {
  let w = maxW;
  if (w / aspect > maxH) w = maxH * aspect;
  return { x: c.x, y: c.y, w, rot: 0 };
}

/** Une seule pièce par zone « principale » : ajouter un haut remplace le haut précédent. */
export const EXCLUSIVE: Zone[][] = [["top"], ["outerwear"], ["pants", "shorts", "skirt", "dress", "jumpsuit"], ["shoes"], ["hat"], ["glasses"], ["belt"]];

export function replacedZones(zone: Zone): Zone[] {
  if (zone === "dress" || zone === "jumpsuit") return ["pants", "shorts", "skirt", "dress", "jumpsuit", "top"];
  if (zone === "top") return ["top", "dress", "jumpsuit"];
  return EXCLUSIVE.find((g) => g.includes(zone)) ?? [];
}
