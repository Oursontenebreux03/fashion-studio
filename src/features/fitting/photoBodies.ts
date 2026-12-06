/**
 * Les 8 corps photo de la cabine : images de synthèse (personnes qui n'existent pas), détourées, avec la
 * carte de leur peau. Repères mesurés en pixels de la photo (768 × 1344), convertis en unités du personnage
 * (boîte 400 × 1000) : menton et plantes de pieds à la même hauteur pour tous.
 * Origine, licence et fabrication : docs/CORPS-PHOTO.md.
 */
import type { Rgb } from "./skinTone";

export type PhotoBodyId =
  | "femme-mince"
  | "femme-moyenne"
  | "femme-ronde"
  | "femme-athletique"
  | "homme-mince"
  | "homme-moyen"
  | "homme-large"
  | "homme-athletique";

type P2 = [x: number, y: number];
type Box = [x0: number, y0: number, x1: number, y1: number];

export interface PhotoBody {
  id: PhotoBodyId;
  who: "Femme" | "Homme";
  label: string;
  /** Couleur moyenne de la peau d'origine (RVB linéaire). */
  mean: Rgb;
  /** Cadres des deux calques (tête, corps). */
  headBox: Box;
  bodyBox: Box;
  /** Visage : oreille à oreille, sommet du crâne au menton. */
  face: Box;
  eyesY: number;
  cx: number;
  sole: number;
  /** Hauteur où se pose le col d'un haut. */
  collar: number;
  shoulders: [P2, P2];
  /** Largeur du corps bras compris, à hauteur des coudes. */
  span: number;
  waist: [y: number, w: number];
  hip: [y: number, w: number];
  knee: number;
  ankle: number;
  feet: [x0: number, x1: number];
  wrists: [P2, P2];
  hands: [P2, P2];
}

export const PHOTO_SIZE = { w: 768, h: 1344 };

export const PHOTO_BODIES: PhotoBody[] = [
  {
    id: "femme-mince", who: "Femme", label: "Mince", mean: [0.67154, 0.38873, 0.2479],
    headBox: [321, 67, 453, 254], bodyBox: [201, 206, 571, 1287], face: [324, 69, 450, 226], eyesY: 151, cx: 382, sole: 1283, collar: 260,
    shoulders: [[252, 300], [517, 300]], span: 292, waist: [500, 165], hip: [650, 236], knee: 970, ankle: 1215, feet: [325, 436],
    wrists: [[236, 625], [533, 625]], hands: [[225, 700], [545, 700]],
  },
  {
    id: "femme-moyenne", who: "Femme", label: "Moyenne", mean: [0.63706, 0.2887, 0.14916],
    headBox: [296, 62, 517, 295], bodyBox: [206, 219, 573, 1298], face: [342, 69, 468, 236], eyesY: 156, cx: 395, sole: 1294, collar: 270,
    shoulders: [[266, 310], [533, 310]], span: 292, waist: [500, 165], hip: [670, 254], knee: 985, ankle: 1210, feet: [311, 454],
    wrists: [[248, 650], [538, 650]], hands: [[228, 735], [550, 735]],
  },
  {
    id: "femme-ronde", who: "Femme", label: "Ronde", mean: [0.69819, 0.39299, 0.22666],
    headBox: [304, 47, 512, 289], bodyBox: [170, 221, 602, 1333], face: [330, 50, 480, 243], eyesY: 147, cx: 385, sole: 1329, collar: 256,
    shoulders: [[205, 320], [570, 320]], span: 420, waist: [555, 275], hip: [740, 310], knee: 1010, ankle: 1225, feet: [266, 443],
    wrists: [[212, 700], [572, 700]], hands: [[228, 780], [545, 780]],
  },
  {
    id: "femme-athletique", who: "Femme", label: "Athlétique", mean: [0.59986, 0.28091, 0.13942],
    headBox: [304, 69, 475, 288], bodyBox: [231, 220, 550, 1294], face: [328, 76, 450, 238], eyesY: 158, cx: 388, sole: 1290, collar: 270,
    shoulders: [[255, 315], [527, 315]], span: 305, waist: [500, 160], hip: [680, 245], knee: 985, ankle: 1210, feet: [319, 456],
    wrists: [[256, 640], [524, 640]], hands: [[260, 715], [522, 715]],
  },
  {
    id: "homme-mince", who: "Homme", label: "Mince", mean: [0.52792, 0.23599, 0.1259],
    headBox: [324, 46, 447, 214], bodyBox: [215, 179, 558, 1247], face: [326, 48, 445, 208], eyesY: 131, cx: 385, sole: 1243, collar: 228,
    shoulders: [[255, 290], [525, 290]], span: 314, waist: [570, 195], hip: [690, 220], knee: 960, ankle: 1180, feet: [276, 490],
    wrists: [[243, 620], [532, 620]], hands: [[243, 690], [530, 690]],
  },
  {
    id: "homme-moyen", who: "Homme", label: "Moyen", mean: [0.51306, 0.24335, 0.1344],
    headBox: [330, 111, 457, 286], bodyBox: [190, 247, 593, 1298], face: [332, 115, 455, 280], eyesY: 200, cx: 395, sole: 1294, collar: 300,
    shoulders: [[262, 350], [535, 350]], span: 345, waist: [590, 225], hip: [750, 228], knee: 1010, ankle: 1215, feet: [274, 515],
    wrists: [[218, 660], [570, 660]], hands: [[217, 735], [567, 735]],
  },
  {
    id: "homme-large", who: "Homme", label: "Large", mean: [0.63913, 0.27899, 0.13604],
    headBox: [326, 87, 461, 272], bodyBox: [161, 227, 630, 1303], face: [328, 89, 459, 262], eyesY: 171, cx: 394, sole: 1299, collar: 256,
    shoulders: [[215, 360], [580, 360]], span: 432, waist: [585, 285], hip: [780, 280], knee: 1010, ankle: 1215, feet: [270, 470],
    wrists: [[205, 690], [585, 690]], hands: [[212, 760], [572, 760]],
  },
  {
    id: "homme-athletique", who: "Homme", label: "Athlétique", mean: [0.47896, 0.20175, 0.10476],
    headBox: [316, 36, 452, 226], bodyBox: [141, 187, 646, 1307], face: [318, 39, 450, 220], eyesY: 136, cx: 382, sole: 1303, collar: 228,
    shoulders: [[215, 310], [560, 310]], span: 440, waist: [535, 210], hip: [730, 256], knee: 990, ankle: 1215, feet: [251, 461],
    wrists: [[165, 610], [618, 610]], hands: [[165, 700], [617, 700]],
  },
];

export const photoBody = (id?: string): PhotoBody => PHOTO_BODIES.find((b) => b.id === id) ?? PHOTO_BODIES[1];

/** Hauteurs communes sur la scène : le menton déborde un peu sur le cou, les pieds touchent le sol. */
const CHIN_Y = 428;
const SOLE_Y = 936;

/** Conversion pixels de la photo → unités du personnage. */
export function toStage(b: PhotoBody) {
  const s = (SOLE_Y - CHIN_Y) / (b.sole - b.face[3]);
  const x = (px: number) => 200 + (px - b.cx) * s;
  const y = (py: number) => CHIN_Y + (py - b.face[3]) * s;
  const rect = (r: Box) => ({ x: x(r[0]), y: y(r[1]), w: (r[2] - r[0]) * s, h: (r[3] - r[1]) * s });
  return { s, x, y, pt: (p: P2) => ({ x: x(p[0]), y: y(p[1]) }), rect };
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** Fichiers d'un corps (dossier public/corps, pré-chargés pour le mode avion). */
export const bodyFiles = (id: PhotoBodyId) => ({
  photo: `${BASE}/corps/${id}.webp`,
  skin: `${BASE}/corps/${id}-peau.png`,
  split: `${BASE}/corps/${id}-decoupe.png`,
  mini: `${BASE}/corps/${id}-mini.webp`,
});
