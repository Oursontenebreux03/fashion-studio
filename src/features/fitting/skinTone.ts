/**
 * Changement de teinte de peau d'une photo, en lumière linéaire, 100 % sur l'appareil (méthode v2.1 validée).
 * Seuls les pixels de peau (carte fournie) changent : vêtements, cheveux, ombres et volumes restent ceux
 * de la photo. L'original n'est jamais modifié : chaque teinte est recalculée à partir de lui.
 * Réglages et essais : docs/CORPS-PHOTO.md.
 */
export type Rgb = readonly [number, number, number];

/** Couleur moyenne visée de la peau (sRGB), de la plus claire à la plus foncée. */
export const TONES: Array<{ label: string; rgb: Rgb }> = [
  { label: "Très claire", rgb: [222, 181, 155] },
  { label: "Claire", rgb: [218, 170, 138] },
  { label: "Intermédiaire", rgb: [205, 154, 120] },
  { label: "Mate", rgb: [178, 125, 90] },
  { label: "Brune", rgb: [141, 94, 64] },
  { label: "Foncée", rgb: [101, 66, 46] },
  { label: "Très foncée", rgb: [68, 44, 32] },
];

/** Couleur d'une position du curseur (0 = très claire … 6 = très foncée, valeurs intermédiaires permises). */
export function toneRgb(tone: number): Rgb {
  const t = Math.min(TONES.length - 1, Math.max(0, tone));
  const i = Math.min(TONES.length - 2, Math.floor(t));
  const a = TONES[i].rgb;
  const b = TONES[i + 1].rgb;
  return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * (t - i)) as unknown as Rgb;
}

const P = {
  highlightStart: 1.5,
  highlightEnd: 2.6,
  highlightKeep: 0.2,
  softClip: 0.72,
  lightenProtect: 0.5,
  sheen: 0.42,
  sheenRadius: 9,
  sheenThreshold: 1.06,
  darkContrast: 0.12,
  edgeHue: 0.8,
  edgeCap: 0.5,
};

const LUT = new Float32Array(256).map((_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const toSrgb = (x: number) => {
  const v = Math.min(1, Math.max(0, x));
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
};
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const softClip = (v: number) => (v < P.softClip ? v : P.softClip + (1 - P.softClip) * (1 - Math.exp(-(v - P.softClip) / (1 - P.softClip))));

/** Flou gaussien séparable (bords répétés). */
function convolve(src: Float32Array, w: number, h: number, kernel: number[]): Float32Array {
  const r = (kernel.length - 1) / 2;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += kernel[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
      tmp[y * w + x] = s;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += kernel[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
      out[y * w + x] = s;
    }
  return out;
}

/** Moyenne locale sur un carré (somme glissante : rapide, quel que soit le rayon). */
function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, lines: number, len: number, line: number, step: number) => {
    for (let l = 0; l < lines; l++) {
      const o = l * line;
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += from[o + Math.min(len - 1, Math.max(0, i)) * step];
      for (let i = 0; i < len; i++) {
        to[o + i * step] = acc / (2 * r + 1);
        acc += from[o + Math.min(len - 1, i + r + 1) * step] - from[o + Math.max(0, i - r) * step];
      }
    }
  };
  pass(src, tmp, h, w, w, 1);
  pass(tmp, out, w, h, 1, w);
  return out;
}
const GAUSS1 = (() => {
  const e = Math.exp(-2); // rayon 1, écart type 0,5
  return [e / (1 + 2 * e), 1 / (1 + 2 * e), e / (1 + 2 * e)];
})();

/** Tout ce qui ne dépend pas de la teinte, calculé une seule fois par corps. */
export interface SkinModel {
  src: Uint8ClampedArray;
  mean: Rgb;
  /** Pixels concernés (peau et lisière des cheveux) : environ un sixième de la photo. */
  index: Uint32Array;
  alpha: Float32Array;
  band: Float32Array;
  spec: Float32Array;
  tame: Float32Array;
  local: Float32Array;
}

/**
 * @param src  photo d'origine (RGBA)
 * @param maps cartes de peau (RGBA) : R = peau, G = lisière dans les cheveux, B = peau juste sous les cheveux
 * @param mean couleur moyenne de la peau d'origine (RVB linéaire)
 */
export function buildSkinModel(src: Uint8ClampedArray, maps: Uint8ClampedArray, mean: Rgb, w: number, h: number): SkinModel {
  const n = w * h;
  const A = new Float32Array(n);
  const Y = new Float32Array(n);
  const Ya = new Float32Array(n);
  let count = 0;
  for (let p = 0; p < n; p++) {
    const q = p * 4;
    A[p] = maps[q] / 255;
    Y[p] = luma(LUT[src[q]], LUT[src[q + 1]], LUT[src[q + 2]]);
    Ya[p] = Y[p] * A[p];
    if (maps[q] > 0 || maps[q + 1] > 0) count++;
  }
  const mYa = boxMean(Ya, w, h, P.sheenRadius);
  const mA = boxMean(A, w, h, P.sheenRadius);
  const shine = new Float32Array(n);
  const tameAll = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    if (A[p] <= 0.5 || mA[p] <= 0.05) continue;
    const around = mYa[p] / mA[p];
    const edge = maps[p * 4 + 2] / 255;
    shine[p] = (1 - edge) * Math.max(0, Y[p] - P.sheenThreshold * around);
    tameAll[p] = edge * Math.log(Math.max(1, Y[p] / around));
  }
  const specAll = convolve(shine, w, h, GAUSS1);
  const m: SkinModel = {
    src,
    mean,
    index: new Uint32Array(count),
    alpha: new Float32Array(count),
    band: new Float32Array(count),
    spec: new Float32Array(count),
    tame: new Float32Array(count),
    local: new Float32Array(count),
  };
  let i = 0;
  for (let p = 0; p < n; p++) {
    if (maps[p * 4] === 0 && maps[p * 4 + 1] === 0) continue;
    m.index[i] = p;
    m.alpha[i] = A[p];
    m.band[i] = maps[p * 4 + 1] / 255;
    m.spec[i] = specAll[p];
    m.tame[i] = tameAll[p];
    m.local[i] = mA[p] > 0.02 ? mYa[p] / mA[p] : 0;
    i++;
  }
  return m;
}

/** Écrit dans `out` (RGBA) la photo avec la teinte demandée. Sans teinte : la photo d'origine, telle quelle. */
export function recolor(m: SkinModel, target: Rgb | undefined, out: Uint8ClampedArray): void {
  out.set(m.src);
  if (!target) return;
  const t = target.map((v) => LUT[Math.round(v)]);
  const k = t.map((v, i) => v / m.mean[i]);
  const Ym = luma(m.mean[0], m.mean[1], m.mean[2]);
  const Yt = luma(t[0], t[1], t[2]);
  const dark = Math.min(1, Math.max(0, 1 - Yt / Ym)); // 0 = pas plus foncé que l'original
  const gamma = P.darkContrast * dark;
  const sheen = P.sheen * dark;
  for (let i = 0; i < m.index.length; i++) {
    const a = m.alpha[i];
    const bw = dark > 0 ? m.band[i] : 0;
    if (a <= 0.003 && bw <= 0) continue;
    const q = m.index[i] * 4;
    const r = LUT[m.src[q]];
    const g = LUT[m.src[q + 1]];
    const b = LUT[m.src[q + 2]];
    const Y = luma(r, g, b);
    // Reflets conservés, jugés par rapport à la peau voisine (un côté éclairé n'est pas un reflet).
    const ref = Math.max(Ym, m.local[i]);
    const h = smooth(P.highlightStart * ref, P.highlightEnd * ref, Y) * P.highlightKeep;
    // En éclaircissant, les zones déjà lumineuses montent moins (pas de peau brûlée).
    const prot = 1 - P.lightenProtect * smooth(Ym, 2.2 * Ym, Y);
    let c = gamma > 0 ? Math.pow(Math.max(Y, 1e-4) / Ym, gamma) : 1;
    if (m.tame[i] > 0) c *= Math.exp(-m.tame[i] * dark);
    const s = m.spec[i] * sheen;
    const nr = r * (k[0] > 1 ? 1 + (k[0] - 1) * prot : k[0]) * c;
    const ng = g * (k[1] > 1 ? 1 + (k[1] - 1) * prot : k[1]) * c;
    const nb = b * (k[2] > 1 ? 1 + (k[2] - 1) * prot : k[2]) * c;
    let or = r + a * (softClip(nr + h * (r - nr) + s) - r);
    let og = g + a * (softClip(ng + h * (g - ng) + 0.88 * s) - g);
    let ob = b + a * (softClip(nb + h * (b - nb) + 0.74 * s) - b);
    if (bw > 0 && m.local[i] > 0) {
      // Lisière des cheveux : jamais plus claire que la nouvelle peau voisine (pas de halo).
      const Yo = luma(or, og, ob);
      const cap = m.local[i] * (Yt / Ym) * P.edgeCap;
      if (Yo > cap) {
        const f = 1 - bw * (1 - cap / Yo);
        or *= f;
        og *= f;
        ob *= f;
      }
      const Yn = luma(or, og, ob);
      const w = bw * P.edgeHue * Math.min(1, 2 * dark);
      or += w * ((Yn * t[0]) / Yt - or);
      og += w * ((Yn * t[1]) / Yt - og);
      ob += w * ((Yn * t[2]) / Yt - ob);
    }
    out[q] = toSrgb(or);
    out[q + 1] = toSrgb(og);
    out[q + 2] = toSrgb(ob);
  }
}
