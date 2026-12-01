/**
 * Palette de couleurs « mode » utilisée pour décrire les vêtements.
 * Les articles stockent l'identifiant (ex. "marine"), ce qui rend les filtres
 * et, plus tard, les règles d'harmonie du générateur fiables.
 */
export type ColorFamily = "neutre" | "terre" | "froide" | "chaude" | "metal" | "multi";

export interface FashionColor {
  id: string;
  name: string;
  hex: string;
  family: ColorFamily;
}

export const COLORS: FashionColor[] = [
  { id: "noir", name: "Noir", hex: "#1c1b1a", family: "neutre" },
  { id: "anthracite", name: "Anthracite", hex: "#45464a", family: "neutre" },
  { id: "gris", name: "Gris", hex: "#9b9b9b", family: "neutre" },
  { id: "blanc", name: "Blanc", hex: "#f7f7f5", family: "neutre" },
  { id: "ecru", name: "Écru", hex: "#efe5d0", family: "neutre" },
  { id: "beige", name: "Beige", hex: "#d8c2a3", family: "terre" },
  { id: "camel", name: "Camel", hex: "#b88a55", family: "terre" },
  { id: "marron", name: "Marron", hex: "#6a4a33", family: "terre" },
  { id: "kaki", name: "Kaki", hex: "#76734a", family: "terre" },
  { id: "marine", name: "Bleu marine", hex: "#1f2c4c", family: "froide" },
  { id: "jean", name: "Bleu jean", hex: "#5b7da4", family: "froide" },
  { id: "bleu", name: "Bleu", hex: "#3a6fb8", family: "froide" },
  { id: "bleu-ciel", name: "Bleu ciel", hex: "#a2c6e6", family: "froide" },
  { id: "vert", name: "Vert", hex: "#3e7c4f", family: "froide" },
  { id: "sauge", name: "Vert sauge", hex: "#a8b69b", family: "froide" },
  { id: "violet", name: "Violet", hex: "#734c96", family: "froide" },
  { id: "lilas", name: "Lilas", hex: "#c5abd8", family: "froide" },
  { id: "rose-poudre", name: "Rose poudré", hex: "#e9c6c1", family: "chaude" },
  { id: "rose", name: "Rose", hex: "#e48fb0", family: "chaude" },
  { id: "rouge", name: "Rouge", hex: "#c0342b", family: "chaude" },
  { id: "bordeaux", name: "Bordeaux", hex: "#6d1f2c", family: "chaude" },
  { id: "corail", name: "Corail", hex: "#ee8a74", family: "chaude" },
  { id: "orange", name: "Orange", hex: "#e07a31", family: "chaude" },
  { id: "moutarde", name: "Moutarde", hex: "#c99a2e", family: "chaude" },
  { id: "jaune", name: "Jaune", hex: "#ecca4b", family: "chaude" },
  { id: "dore", name: "Doré", hex: "#c9a55b", family: "metal" },
  { id: "argent", name: "Argenté", hex: "#c2c6ca", family: "metal" },
  { id: "multi", name: "Multicolore", hex: "#d9a3a3", family: "multi" },
];

const BY_ID = new Map(COLORS.map((c) => [c.id, c]));

export function getColor(id: string | undefined): FashionColor | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** Fond CSS d'une pastille de couleur (dégradé pour « multicolore »). */
export function swatchStyle(id: string): React.CSSProperties {
  if (id === "multi") {
    return { background: "conic-gradient(#e48fb0, #ecca4b, #3e7c4f, #3a6fb8, #734c96, #e48fb0)" };
  }
  return { background: getColor(id)?.hex ?? "#ccc" };
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Distance perceptuelle simple entre deux couleurs RVB (« redmean »). */
export function colorDistance(a: readonly number[], b: readonly number[]): number {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

const PALETTE_RGB = COLORS.filter((c) => c.id !== "multi").map((c) => ({ id: c.id, rgb: hexToRgb(c.hex) }));

export function nearestColorId(rgb: readonly number[]): string {
  let best = PALETTE_RGB[0].id;
  let bestD = Infinity;
  for (const p of PALETTE_RGB) {
    const d = colorDistance(rgb, p.rgb);
    if (d < bestD) {
      bestD = d;
      best = p.id;
    }
  }
  return best;
}
