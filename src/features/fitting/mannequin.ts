/**
 * Personnages de la cabine : un PETIT corps (stickman ou petit mannequin) et une ÉNORME tête
 * (votre photo, ou une tête dessinée). Illustrations originales générées en SVG.
 * Chaque corps expose ses repères (épaules, taille, hanches, poignets, pieds…) pour placer
 * automatiquement les articles ; la tête, elle, est un calque à part (taille libre).
 *
 * Repère : boîte 400 × 1000 (unités du personnage), axe vertical au centre (x = 200).
 *
 * Troisième corps : « photo » (voir photoBodies.ts), une vraie silhouette dont la tête d'origine est aussi
 * un calque à part, remplacé par votre photo quand il y en a une.
 */
import { photoBody, toStage, type PhotoBodyId } from "./photoBodies";

export type BodyStyle = "photo" | "stick" | "doll";
export type Pose = "relaxed" | "open";
export type HeadSize = "normal" | "big" | "huge";

export interface MannequinSpec {
  style: BodyStyle;
  pose: Pose;
  /** Couleur du corps (stickman) ou teinte de peau (petit mannequin). */
  skin: string;
  /** Corps photo choisi (style « photo »). */
  photo?: PhotoBodyId;
  /** Corps photo affiché avec sa propre tête (pas de photo de visage). */
  ownHead?: boolean;
}

/** Ce qu'il faut savoir du personnage pour placer la tête et les pièces. */
export type BodySpec = Omit<MannequinSpec, "skin">;

export const STYLES: Array<{ id: BodyStyle; label: string }> = [
  { id: "photo", label: "Réaliste" },
  { id: "stick", label: "Stickman" },
  { id: "doll", label: "Petit mannequin" },
];

export const POSES: Array<{ id: Pose; label: string; angle: number; hint: string }> = [
  { id: "relaxed", label: "Bras le long", angle: 12, hint: "Idéale pour les hauts ajustés." },
  { id: "open", label: "Bras écartés", angle: 30, hint: "Idéale pour les vestes, les sacs et les manches amples." },
];

export const SKINS = ["#f3d6c2", "#e5b897", "#c98e6b", "#9a6446", "#6b4330"];
export const BODY_COLORS = ["#2b2420", "#7a5d4b", "#c4497a", "#3b5b8c", "#4f7a5a", "#e5b897"];

export const HEAD_SIZES: Array<{ id: HeadSize; label: string; w: number }> = [
  { id: "normal", label: "Normale", w: 92 },
  { id: "big", label: "Grosse", w: 170 },
  { id: "huge", label: "Énorme", w: 250 },
];

export const STAGE = { w: 400, h: 1000 };
/** Proportions de la photo de visage recadrée (400 × 520) et de la tête dessinée. */
export const FACE_ASPECT = 400 / 520;

export interface Pt {
  x: number;
  y: number;
}

/** Tête posée sur le corps : centre, largeur, rotation (unités du personnage). */
export interface HeadBox {
  x: number;
  y: number;
  w: number;
  rot: number;
}

export interface Anchors {
  headTop: Pt;
  head: Pt;
  headW: number;
  headH: number;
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

/** Hauteurs du petit corps (communes aux deux styles : une tenue passe de l'un à l'autre). */
const Y = { neckTop: 412, neckBottom: 446, shoulder: 456, bust: 505, waist: 568, hip: 622, crotch: 652, knee: 790, ankle: 898, sole: 936 };
const ARM_LEN = 178;

interface Measures {
  shoulder: number;
  bust: number;
  waist: number;
  hip: number;
  thigh: number;
  knee: number;
  arm: number;
}

const MEASURES: Record<"stick" | "doll", Measures> = {
  doll: { shoulder: 56, bust: 47, waist: 37, hip: 50, thigh: 21, knee: 14, arm: 11 },
  stick: { shoulder: 48, bust: 40, waist: 34, hip: 40, thigh: 16, knee: 12, arm: 8 },
};

/** Position de départ de la tête : le menton se pose sur le cou. */
export function defaultHead(size: HeadSize | number, aspect = FACE_ASPECT): HeadBox {
  const w = typeof size === "number" ? size : (HEAD_SIZES.find((h) => h.id === size)?.w ?? 170);
  const h = w / aspect;
  return { x: 200, y: Math.round(Y.neckTop + 22 - h / 2), w, rot: 0 };
}

/** Tête d'origine d'un corps photo, à sa place exacte (× k pour l'agrandir, le menton ne bouge pas). */
export function ownHead(id: PhotoBodyId | undefined, k = 1): HeadBox {
  const b = photoBody(id);
  const r = toStage(b).rect(b.headBox);
  return scaleHead({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, rot: 0 }, r.w * k, r.w / r.h, b.id);
}

export function ownHeadAspect(id: PhotoBodyId | undefined): number {
  const [x0, y0, x1, y1] = photoBody(id).headBox;
  return (x1 - x0) / (y1 - y0);
}

/** Agrandit la tête en gardant le menton posé sur le cou (`own` : tête d'origine de ce corps photo). */
export function scaleHead(head: HeadBox, w: number, aspect: number, own?: PhotoBodyId): HeadBox {
  // Menton, en fraction de la largeur / hauteur depuis le centre : les cheveux peuvent descendre plus bas.
  let cx = 0;
  let cy = 0.5;
  if (own) {
    const { headBox: h, face: f } = photoBody(own);
    cx = ((f[0] + f[2]) / 2 - h[0]) / (h[2] - h[0]) - 0.5;
    cy = (f[3] - h[1]) / (h[3] - h[1]) - 0.5;
  }
  const d = head.w - w;
  return { ...head, x: head.x + cx * d, y: head.y + (cy * d) / aspect, w };
}

/** Tête de départ d'un personnage : la sienne (corps photo sans photo de visage), sinon une grosse tête. */
export function startHead(spec: BodySpec, aspect = FACE_ASPECT, size: HeadSize | number = "big"): HeadBox {
  return spec.style === "photo" && spec.ownHead ? ownHead(spec.photo) : defaultHead(size, aspect);
}

/** Tailles proposées : pour la tête d'origine d'un corps photo, « Normale » est sa taille naturelle. */
export function headSizes(spec: BodySpec): Array<{ id: HeadSize; label: string; w: number }> {
  if (spec.style !== "photo" || !spec.ownHead) return HEAD_SIZES;
  const w = ownHead(spec.photo).w;
  return HEAD_SIZES.map((s) => ({ ...s, w: w * (s.id === "normal" ? 1 : s.id === "big" ? 1.8 : 2.6) }));
}

/** Taille de tête la plus proche (pour surligner le bon bouton). */
export function headSizeOf(w: number, sizes = HEAD_SIZES): HeadSize {
  return sizes.reduce((best, s) => (Math.abs(s.w - w) < Math.abs(best.w - w) ? s : best)).id;
}

/** Repères de la tête affichée. */
function headAnchors(head: HeadBox, aspect: number) {
  const hh = head.w / aspect;
  return {
    headTop: { x: head.x, y: head.y - hh / 2 },
    head: { x: head.x, y: head.y },
    headW: head.w,
    headH: hh,
    eyes: { x: head.x, y: head.y - hh * 0.07 },
    earL: { x: head.x - head.w * 0.47, y: head.y + hh * 0.03 },
    earR: { x: head.x + head.w * 0.47, y: head.y + hh * 0.03 },
  };
}

/** Repères d'un corps photo, mesurés sur l'image. */
function photoAnchors(spec: BodySpec, head: HeadBox, aspect: number): Anchors {
  const b = photoBody(spec.photo);
  const t = toStage(b);
  let h = headAnchors(head, aspect);
  if (spec.ownHead) {
    // Tête d'origine : chapeau et lunettes se règlent sur le visage, pas sur la chevelure.
    const r = t.rect(b.headBox);
    const k = head.w / r.w;
    const at = (px: number, py: number) => ({ x: head.x + (t.x(px) - r.x - r.w / 2) * k, y: head.y + (t.y(py) - r.y - r.h / 2) * k });
    const [x0, y0, x1, y1] = b.face;
    const c = at((x0 + x1) / 2, (y0 + y1) / 2);
    const w = (x1 - x0) * t.s * k;
    h = { ...headAnchors({ ...c, w, rot: 0 }, (x1 - x0) / (y1 - y0)), eyes: at((x0 + x1) / 2, b.eyesY) };
  }
  const [shoulderL, shoulderR] = b.shoulders.map(t.pt);
  const [wristL, wristR] = b.wrists.map(t.pt);
  const [handL, handR] = b.hands.map(t.pt);
  return {
    ...h,
    neck: { x: 200, y: t.y(b.collar) + 8 },
    shoulderL,
    shoulderR,
    shoulderW: shoulderR.x - shoulderL.x,
    bustY: t.y(b.collar + (b.waist[0] - b.collar) * 0.45),
    waist: { x: 200, y: t.y(b.waist[0]) },
    waistW: b.waist[1] * t.s,
    hip: { x: 200, y: t.y(b.hip[0]) },
    hipW: b.hip[1] * t.s * 1.22, // les pièces doivent couvrir la tenue neutre du mannequin
    knee: { x: 200, y: t.y(b.knee) },
    ankle: { x: 200, y: t.y(b.ankle) },
    feet: { x: t.x((b.feet[0] + b.feet[1]) / 2), y: t.y(b.sole) - 14 },
    feetW: (b.feet[1] - b.feet[0]) * t.s + 8,
    wristL,
    wristR,
    handL,
    handR,
    reach: (b.span * t.s * 1.36) / 2,
  };
}

/** Repères du corps et de la tête (en unités du personnage). */
export function anchors(spec: BodySpec, head: HeadBox = defaultHead("big"), aspect = FACE_ASPECT): Anchors {
  if (spec.style === "photo") return photoAnchors(spec, head, aspect);
  const m = MEASURES[spec.style] ?? MEASURES.doll;
  const angle = ((POSES.find((p) => p.id === spec.pose)?.angle ?? 12) * Math.PI) / 180;
  const sL = { x: 200 - m.shoulder, y: Y.shoulder + 4 };
  const sR = { x: 200 + m.shoulder, y: Y.shoulder + 4 };
  const dx = Math.sin(angle) * ARM_LEN;
  const dy = Math.cos(angle) * ARM_LEN;
  const wristL = { x: sL.x - dx, y: sL.y + dy };
  const wristR = { x: sR.x + dx, y: sR.y + dy };
  const legX = m.hip * 0.45;
  return {
    ...headAnchors(head, aspect),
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
    feet: { x: 200, y: Y.sole - 14 },
    feetW: legX * 2 + 54,
    wristL,
    wristR,
    handL: { x: wristL.x - Math.sin(angle) * 12, y: wristL.y + Math.cos(angle) * 12 },
    handR: { x: wristR.x + Math.sin(angle) * 12, y: wristR.y + Math.cos(angle) * 12 },
    reach: m.shoulder + dx + 12,
  };
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`;
}

const f1 = (n: number) => n.toFixed(1);

/** Bras du petit mannequin : un trait effilé de l'épaule au poignet, puis la main. */
function armPath(shoulder: Pt, wrist: Pt, hand: Pt, r0: number, r1: number): string {
  const ang = Math.atan2(wrist.y - shoulder.y, wrist.x - shoulder.x);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const elbow = { x: shoulder.x + (wrist.x - shoulder.x) * 0.48, y: shoulder.y + (wrist.y - shoulder.y) * 0.48 };
  const re = (r0 + r1) / 2 + 1;
  const p = (pt: Pt, r: number, s: number) => `${f1(pt.x + nx * r * s)} ${f1(pt.y + ny * r * s)}`;
  const deg = f1((ang * 180) / Math.PI - 90);
  return `<path d="M ${p(shoulder, r0, 1)} Q ${p(elbow, re, 1.08)} ${p(wrist, r1, 1)} L ${p(wrist, r1, -1)} Q ${p(elbow, re, -1.08)} ${p(shoulder, r0, -1)} Z"/>
    <ellipse cx="${f1(hand.x)}" cy="${f1(hand.y)}" rx="${f1(r1 + 2.5)}" ry="${f1(r1 + 8)}" transform="rotate(${deg} ${f1(hand.x)} ${f1(hand.y)})"/>`;
}

function dollSvg(spec: MannequinSpec): string {
  const m = MEASURES.doll;
  const a = anchors(spec);
  const skin = spec.skin;
  const line = shade(skin, 0.72);
  const dark = shade(skin, 0.88);
  const light = shade(skin, 1.06);
  const legX = m.hip * 0.45;
  const S = m.shoulder;
  const torso = `M ${200 - 11} ${Y.neckBottom - 4}
    C ${200 - 18} ${Y.shoulder - 2} ${200 - S + 10} ${Y.shoulder - 4} ${200 - S} ${Y.shoulder + 8}
    C ${200 - S - 3} ${Y.shoulder + 26} ${200 - m.bust - 2} ${Y.bust - 20} ${200 - m.bust} ${Y.bust}
    C ${200 - m.bust + 2} ${Y.bust + 28} ${200 - m.waist - 2} ${Y.waist - 22} ${200 - m.waist} ${Y.waist}
    C ${200 - m.waist + 2} ${Y.waist + 24} ${200 - m.hip - 2} ${Y.hip - 28} ${200 - m.hip} ${Y.hip}
    C ${200 - m.hip + 2} ${Y.hip + 18} ${200 - legX - m.thigh} ${Y.crotch - 10} ${200 - legX - m.thigh + 2} ${Y.crotch + 8}
    L ${200 + legX + m.thigh - 2} ${Y.crotch + 8}
    C ${200 + legX + m.thigh} ${Y.crotch - 10} ${200 + m.hip - 2} ${Y.hip + 18} ${200 + m.hip} ${Y.hip}
    C ${200 + m.hip + 2} ${Y.hip - 28} ${200 + m.waist - 2} ${Y.waist + 24} ${200 + m.waist} ${Y.waist}
    C ${200 + m.waist + 2} ${Y.waist - 22} ${200 + m.bust - 2} ${Y.bust + 28} ${200 + m.bust} ${Y.bust}
    C ${200 + m.bust + 2} ${Y.bust - 20} ${200 + S + 3} ${Y.shoulder + 26} ${200 + S} ${Y.shoulder + 8}
    C ${200 + S - 10} ${Y.shoulder - 4} ${200 + 18} ${Y.shoulder - 2} ${200 + 11} ${Y.neckBottom - 4} Z`;
  const leg = (side: 1 | -1) => {
    const cx = 200 + side * legX;
    const inner = cx - side * m.thigh;
    const outer = cx + side * m.thigh;
    return `M ${outer} ${Y.hip + 8}
      C ${outer + side * 3} ${Y.crotch + 46} ${cx + side * (m.knee + 5)} ${Y.knee - 50} ${cx + side * m.knee} ${Y.knee}
      C ${cx + side * (m.knee + 2)} ${Y.knee + 50} ${cx + side * 9} ${Y.ankle - 60} ${cx + side * 8} ${Y.ankle}
      L ${cx + side * 11} ${Y.sole - 7} Q ${cx} ${Y.sole + 2} ${cx - side * 11} ${Y.sole - 7}
      L ${cx - side * 7} ${Y.ankle}
      C ${cx - side * 8} ${Y.ankle - 60} ${cx - side * (m.knee - 2)} ${Y.knee + 50} ${cx - side * (m.knee - 1)} ${Y.knee}
      C ${cx - side * (m.knee + 2)} ${Y.knee - 46} ${inner} ${Y.crotch + 30} ${inner} ${Y.crotch + 4} Z`;
  };
  return `<defs>
    <linearGradient id="skin" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="${dark}"/><stop offset=".45" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <ellipse cx="200" cy="${Y.sole + 6}" rx="${legX + 64}" ry="9" fill="#000" opacity=".08"/>
  <g fill="url(#skin)" stroke="${line}" stroke-width="1.6" stroke-linejoin="round">
    ${armPath(a.shoulderL, a.wristL, a.handL, m.arm, m.arm * 0.6)}
    ${armPath(a.shoulderR, a.wristR, a.handR, m.arm, m.arm * 0.6)}
    <path d="${leg(-1)}"/>
    <path d="${leg(1)}"/>
    <path d="M 189 ${Y.neckTop} L 189 ${Y.neckBottom + 2} L 211 ${Y.neckBottom + 2} L 211 ${Y.neckTop} Z"/>
    <path d="${torso}"/>
  </g>
  <path d="M ${200 - m.hip + 4} ${Y.hip - 5} L ${200 + m.hip - 4} ${Y.hip - 5} L ${200 + legX + m.thigh - 3} ${Y.crotch + 13} L 206 ${Y.crotch + 13} Q 200 ${Y.crotch + 24} 194 ${Y.crotch + 13} L ${200 - legX - m.thigh + 3} ${Y.crotch + 13} Z" fill="url(#skin)"/>
  <path d="M 194 ${Y.crotch + 18} Q 200 ${Y.crotch + 28} 206 ${Y.crotch + 18}" fill="none" stroke="${line}" stroke-width="1.4" opacity=".7"/>`;
}

function stickSvg(spec: MannequinSpec): string {
  const a = anchors(spec);
  const c = spec.skin;
  const legX = MEASURES.stick.hip * 0.45;
  const crotch = { x: 200, y: Y.crotch - 20 };
  const footL = { x: 200 - legX - 4, y: Y.sole - 8 };
  const footR = { x: 200 + legX + 4, y: Y.sole - 8 };
  return `<ellipse cx="200" cy="${Y.sole + 6}" rx="${legX + 60}" ry="9" fill="#000" opacity=".08"/>
  <g fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <path d="M 200 ${Y.neckTop} L ${crotch.x} ${crotch.y}"/>
    <path d="M ${f1(a.wristL.x)} ${f1(a.wristL.y)} L ${a.shoulderL.x} ${a.shoulderL.y} L ${a.shoulderR.x} ${a.shoulderR.y} L ${f1(a.wristR.x)} ${f1(a.wristR.y)}"/>
    <path d="M ${footL.x} ${footL.y} L ${crotch.x} ${crotch.y} L ${footR.x} ${footR.y}"/>
  </g>
  <g fill="${c}">
    <circle cx="${f1(a.handL.x)}" cy="${f1(a.handL.y)}" r="9"/>
    <circle cx="${f1(a.handR.x)}" cy="${f1(a.handR.y)}" r="9"/>
    <ellipse cx="${footL.x - 8}" cy="${footL.y + 4}" rx="15" ry="7"/>
    <ellipse cx="${footR.x + 8}" cy="${footR.y + 4}" rx="15" ry="7"/>
  </g>`;
}

/** SVG complet et autonome du corps (sans la tête : elle est un calque à part). */
export function mannequinSvg(spec: MannequinSpec): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE.w} ${STAGE.h}" width="${STAGE.w}" height="${STAGE.h}">
  ${spec.style === "stick" ? stickSvg(spec) : dollSvg(spec)}
</svg>`;
}

/** URL utilisable dans <img> ou <image> (data URL : pas de mémoire à libérer). */
export function mannequinDataUrl(spec: MannequinSpec): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mannequinSvg(spec))}`;
}

/** Tête dessinée (quand il n'y a pas de photo, ou qu'elle est masquée) : même cadrage 400 × 520. */
export function cartoonHeadDataUrl(spec: MannequinSpec): string {
  const skin = spec.style === "stick" ? "#fbf6ee" : spec.skin;
  const line = spec.style === "stick" ? spec.skin : shade(spec.skin, 0.7);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" width="400" height="520">
  <ellipse cx="200" cy="262" rx="188" ry="248" fill="${skin}" stroke="${line}" stroke-width="10"/>
  <circle cx="138" cy="232" r="20" fill="${line}"/><circle cx="262" cy="232" r="20" fill="${line}"/>
  <circle cx="145" cy="225" r="6" fill="#fff"/><circle cx="269" cy="225" r="6" fill="#fff"/>
  <ellipse cx="112" cy="318" rx="30" ry="18" fill="#e88a9c" opacity=".35"/><ellipse cx="288" cy="318" rx="30" ry="18" fill="#e88a9c" opacity=".35"/>
  <path d="M 140 340 Q 200 400 260 340" fill="none" stroke="${line}" stroke-width="12" stroke-linecap="round"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
