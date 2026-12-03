/**
 * Mannequins de la cabine d'essayage : illustrations ORIGINALES de type « croquis de mode »,
 * générées en SVG à partir de quelques mesures. Chaque mannequin expose ses repères
 * (tête, épaules, taille, hanches, poignets, pieds…) pour placer automatiquement les articles.
 *
 * Repère : boîte 400 × 1000 (unités du mannequin), axe vertical au centre (x = 200).
 */

export type Morph = "fine" | "medium" | "curvy";
export type Pose = "relaxed" | "open";

export interface MannequinSpec {
  morph: Morph;
  pose: Pose;
  skin: string;
}

export const MORPHS: Array<{ id: Morph; label: string }> = [
  { id: "fine", label: "Fine" },
  { id: "medium", label: "Moyenne" },
  { id: "curvy", label: "Ronde" },
];

export const POSES: Array<{ id: Pose; label: string; angle: number; hint: string }> = [
  { id: "relaxed", label: "Bras le long", angle: 9, hint: "Idéale pour les hauts ajustés." },
  { id: "open", label: "Bras écartés", angle: 20, hint: "Idéale pour les vestes et les manches amples." },
];

export const SKINS = ["#f3d6c2", "#e5b897", "#c98e6b", "#9a6446", "#6b4330"];

export const STAGE = { w: 400, h: 1000 };

interface Measures {
  shoulder: number;
  bust: number;
  waist: number;
  hip: number;
  thigh: number;
  knee: number;
  arm: number;
}

const MEASURES: Record<Morph, Measures> = {
  fine: { shoulder: 68, bust: 56, waist: 40, hip: 62, thigh: 27, knee: 17, arm: 13 },
  medium: { shoulder: 76, bust: 64, waist: 49, hip: 72, thigh: 31, knee: 19, arm: 15 },
  curvy: { shoulder: 82, bust: 76, waist: 62, hip: 88, thigh: 37, knee: 22, arm: 18 },
};

export interface Pt {
  x: number;
  y: number;
}

export interface Anchors {
  headTop: Pt;
  head: Pt;
  headW: number;
  eyes: Pt;
  earL: Pt;
  earR: Pt;
  neck: Pt;
  shoulderL: Pt;
  shoulderR: Pt;
  shoulderW: number;
  bustY: number;
  waist: Pt;
  waistW: number;
  hip: Pt;
  hipW: number;
  knee: Pt;
  ankle: Pt;
  feet: Pt;
  feetW: number;
  wristL: Pt;
  wristR: Pt;
  handL: Pt;
  handR: Pt;
  /** Portée horizontale des bras (pour la largeur des manches). */
  reach: number;
}

const Y = { headTop: 38, head: 86, chin: 132, neckBottom: 162, shoulder: 172, bust: 245, waist: 335, hip: 415, crotch: 470, knee: 655, ankle: 862, sole: 905 };
const ARM_LEN = 285;

/** Repères du mannequin (en unités du mannequin). */
export function anchors(spec: Pick<MannequinSpec, "morph" | "pose">): Anchors {
  const m = MEASURES[spec.morph];
  const angle = ((POSES.find((p) => p.id === spec.pose)?.angle ?? 12) * Math.PI) / 180;
  const sL = { x: 200 - m.shoulder, y: Y.shoulder + 6 };
  const sR = { x: 200 + m.shoulder, y: Y.shoulder + 6 };
  const dx = Math.sin(angle) * ARM_LEN;
  const dy = Math.cos(angle) * ARM_LEN;
  const wristL = { x: sL.x - dx, y: sL.y + dy };
  const wristR = { x: sR.x + dx, y: sR.y + dy };
  const legX = m.hip * 0.42;
  return {
    headTop: { x: 200, y: Y.headTop },
    head: { x: 200, y: Y.head },
    headW: 70,
    eyes: { x: 200, y: Y.head - 2 },
    earL: { x: 166, y: Y.head + 8 },
    earR: { x: 234, y: Y.head + 8 },
    neck: { x: 200, y: Y.neckBottom },
    shoulderL: sL,
    shoulderR: sR,
    shoulderW: m.shoulder * 2,
    bustY: Y.bust,
    waist: { x: 200, y: Y.waist },
    waistW: m.waist * 2,
    hip: { x: 200, y: Y.hip },
    hipW: m.hip * 2,
    knee: { x: 200, y: Y.knee },
    ankle: { x: 200, y: Y.ankle },
    feet: { x: 200, y: Y.sole - 18 },
    feetW: legX * 2 + 60,
    wristL,
    wristR,
    handL: { x: wristL.x - Math.sin(angle) * 14, y: wristL.y + Math.cos(angle) * 14 },
    handR: { x: wristR.x + Math.sin(angle) * 14, y: wristR.y + Math.cos(angle) * 14 },
    reach: m.shoulder + dx + 14,
  };
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Bras : un trait effilé de l'épaule au poignet, puis la main. */
function armPath(shoulder: Pt, wrist: Pt, hand: Pt, r0: number, r1: number): string {
  const ang = Math.atan2(wrist.y - shoulder.y, wrist.x - shoulder.x);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const elbow = { x: shoulder.x + (wrist.x - shoulder.x) * 0.48, y: shoulder.y + (wrist.y - shoulder.y) * 0.48 };
  const re = (r0 + r1) / 2 + 1;
  const p = (pt: Pt, r: number, s: number) => `${(pt.x + nx * r * s).toFixed(1)} ${(pt.y + ny * r * s).toFixed(1)}`;
  const deg = ((ang * 180) / Math.PI - 90).toFixed(1);
  return `<path d="M ${p(shoulder, r0, 1)} Q ${p(elbow, re, 1.08)} ${p(wrist, r1, 1)} L ${p(wrist, r1, -1)} Q ${p(elbow, re, -1.08)} ${p(shoulder, r0, -1)} Z"/>
    <ellipse cx="${hand.x.toFixed(1)}" cy="${hand.y.toFixed(1)}" rx="${(r1 + 2.5).toFixed(1)}" ry="${(r1 + 10).toFixed(1)}" transform="rotate(${deg} ${hand.x.toFixed(1)} ${hand.y.toFixed(1)})"/>`;
}

/** SVG complet et autonome du mannequin (aucune ressource externe : exportable en image). */
export function mannequinSvg(spec: MannequinSpec, withFace = true): string {
  const m = MEASURES[spec.morph];
  const a = anchors(spec);
  const skin = spec.skin;
  const line = shade(skin, 0.72);
  const dark = shade(skin, 0.88);
  const light = shade(skin, 1.06);
  const legX = m.hip * 0.42;

  // Buste : épaules → poitrine → taille → hanches (courbes douces).
  const S = m.shoulder;
  const torso = `M ${200 - 13} ${Y.neckBottom - 4}
    C ${200 - 20} ${Y.shoulder - 2} ${200 - S + 10} ${Y.shoulder - 4} ${200 - S} ${Y.shoulder + 8}
    C ${200 - S - 4} ${Y.shoulder + 40} ${200 - m.bust - 2} ${Y.bust - 30} ${200 - m.bust} ${Y.bust}
    C ${200 - m.bust + 2} ${Y.bust + 40} ${200 - m.waist - 2} ${Y.waist - 30} ${200 - m.waist} ${Y.waist}
    C ${200 - m.waist + 2} ${Y.waist + 34} ${200 - m.hip - 2} ${Y.hip - 40} ${200 - m.hip} ${Y.hip}
    C ${200 - m.hip + 2} ${Y.hip + 28} ${200 - legX - m.thigh} ${Y.crotch - 14} ${200 - legX - m.thigh + 2} ${Y.crotch + 10}
    L ${200 + legX + m.thigh - 2} ${Y.crotch + 10}
    C ${200 + legX + m.thigh} ${Y.crotch - 14} ${200 + m.hip - 2} ${Y.hip + 28} ${200 + m.hip} ${Y.hip}
    C ${200 + m.hip + 2} ${Y.hip - 40} ${200 + m.waist - 2} ${Y.waist + 34} ${200 + m.waist} ${Y.waist}
    C ${200 + m.waist + 2} ${Y.waist - 30} ${200 + m.bust - 2} ${Y.bust + 40} ${200 + m.bust} ${Y.bust}
    C ${200 + m.bust + 2} ${Y.bust - 30} ${200 + S + 4} ${Y.shoulder + 40} ${200 + S} ${Y.shoulder + 8}
    C ${200 + S - 10} ${Y.shoulder - 4} ${200 + 20} ${Y.shoulder - 2} ${200 + 13} ${Y.neckBottom - 4} Z`;

  // Jambes : de la hanche à la cheville, puis le pied (vu de face).
  const leg = (side: 1 | -1) => {
    const cx = 200 + side * legX;
    const inner = cx - side * m.thigh;
    const outer = cx + side * m.thigh;
    return `M ${outer} ${Y.hip + 10}
      C ${outer + side * 4} ${Y.crotch + 60} ${cx + side * (m.knee + 6)} ${Y.knee - 70} ${cx + side * m.knee} ${Y.knee}
      C ${cx + side * (m.knee + 3)} ${Y.knee + 70} ${cx + side * 10} ${Y.ankle - 90} ${cx + side * 9} ${Y.ankle}
      L ${cx + side * 12} ${Y.sole - 8} Q ${cx} ${Y.sole + 2} ${cx - side * 12} ${Y.sole - 8}
      L ${cx - side * 8} ${Y.ankle}
      C ${cx - side * 9} ${Y.ankle - 90} ${cx - side * (m.knee - 2)} ${Y.knee + 70} ${cx - side * (m.knee - 1)} ${Y.knee}
      C ${cx - side * (m.knee + 2)} ${Y.knee - 60} ${inner} ${Y.crotch + 40} ${inner} ${Y.crotch + 6} Z`;
  };

  // La tête est toujours dessinée ; les traits du visage seulement sans photo de visage.
  const head = `<ellipse cx="200" cy="${Y.head}" rx="33" ry="44" fill="url(#skin)" stroke="${line}" stroke-width="1.6"/>` + (withFace
    ? `<path d="M 172 ${Y.head - 6} Q 186 ${Y.head - 10} 192 ${Y.head - 4} M 208 ${Y.head - 4} Q 214 ${Y.head - 10} 228 ${Y.head - 6}" fill="none" stroke="${line}" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>
       <path d="M 192 ${Y.head + 24} Q 200 ${Y.head + 28} 208 ${Y.head + 24}" fill="none" stroke="${line}" stroke-width="1.3" stroke-linecap="round" opacity=".5"/>`
    : "");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE.w} ${STAGE.h}" width="${STAGE.w}" height="${STAGE.h}">
  <defs>
    <linearGradient id="skin" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="${dark}"/><stop offset=".45" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <ellipse cx="200" cy="${Y.sole + 6}" rx="${legX + 70}" ry="10" fill="#000" opacity=".07"/>
  <g fill="url(#skin)" stroke="${line}" stroke-width="1.6" stroke-linejoin="round">
    ${armPath(a.shoulderL, a.wristL, a.handL, m.arm, m.arm * 0.55)}
    ${armPath(a.shoulderR, a.wristR, a.handR, m.arm, m.arm * 0.55)}
    <path d="${leg(-1)}"/>
    <path d="${leg(1)}"/>
    <path d="M 186 ${Y.chin - 8} L 186 ${Y.neckBottom + 2} L 214 ${Y.neckBottom + 2} L 214 ${Y.chin - 8} Z"/>
    <path d="${torso}"/>
  </g>
  <!-- Bassin : masque la jonction buste / jambes (aucun trait parasite) -->
  <path d="M ${200 - m.hip + 4} ${Y.hip - 6} L ${200 + m.hip - 4} ${Y.hip - 6} L ${200 + legX + m.thigh - 3} ${Y.crotch + 16} L ${200 + 6} ${Y.crotch + 16} Q 200 ${Y.crotch + 30} ${200 - 6} ${Y.crotch + 16} L ${200 - legX - m.thigh + 3} ${Y.crotch + 16} Z" fill="url(#skin)"/>
  <path d="M ${200 - 6} ${Y.crotch + 22} Q 200 ${Y.crotch + 34} ${200 + 6} ${Y.crotch + 22}" fill="none" stroke="${line}" stroke-width="1.4" opacity=".7"/>
  ${head}
</svg>`;
}

/** URL utilisable dans <img> ou <image> (data URL : pas de mémoire à libérer). */
export function mannequinDataUrl(spec: MannequinSpec, withFace = true): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mannequinSvg(spec, withFace))}`;
}
