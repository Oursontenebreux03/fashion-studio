/**
 * Détourage local, sans modèle d'IA ni connexion :
 *
 *  1. « Fond uni » : remplissage depuis les bords de la photo. Tout ce qui ressemble
 *     à la couleur du fond et touche le bord est retiré. Très efficace pour un
 *     vêtement photographié sur un drap, un mur ou un sol uni.
 *  2. Gomme / pinceau : retouches manuelles du masque.
 *
 * Le masque est un tableau d'opacités (0 = retiré, 255 = conservé), un octet par pixel.
 */
import { colorDistance } from "@/lib/colors";
import { context2d, createCanvas, encodePng, fitSize, MAX_CUTOUT_EXPORT, type EncodedImage } from "./process";
import { tr } from "@/lib/i18n";

export type Mask = Uint8ClampedArray;

export function fullMask(width: number, height: number): Mask {
  return new Uint8ClampedArray(width * height).fill(255);
}

/**
 * Retire le fond uni. `tolerance` de 5 (strict) à 60 (large).
 */
export function removeUniformBackground(rgba: Uint8ClampedArray, width: number, height: number, tolerance: number): Mask {
  const n = width * height;
  const threshold = tolerance * 3;
  const mask = fullMask(width, height);

  // Couleur moyenne du bord = couleur probable du fond.
  const borderIdx: number[] = [];
  for (let x = 0; x < width; x++) borderIdx.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) borderIdx.push(y * width, y * width + width - 1);
  let r = 0;
  let g = 0;
  let b = 0;
  for (const i of borderIdx) {
    r += rgba[i * 4];
    g += rgba[i * 4 + 1];
    b += rgba[i * 4 + 2];
  }
  const mean = [r / borderIdx.length, g / borderIdx.length, b / borderIdx.length];

  // Germes : pixels du bord proches de la couleur du fond (on ignore le vêtement s'il touche le bord).
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  const seedOf = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (const i of borderIdx) {
    if (visited[i]) continue;
    const px = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
    if (colorDistance(px, mean) > threshold * 1.6) continue;
    visited[i] = 1;
    seedOf[i] = i;
    queue[tail++] = i;
  }

  const px = [0, 0, 0];
  const seed = [0, 0, 0];
  while (head < tail) {
    const i = queue[head++];
    mask[i] = 0;
    const s = seedOf[i];
    seed[0] = rgba[s * 4];
    seed[1] = rgba[s * 4 + 1];
    seed[2] = rgba[s * 4 + 2];
    const x = i % width;
    const neighbors = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width];
    for (const j of neighbors) {
      if (j < 0 || j >= n || visited[j]) continue;
      px[0] = rgba[j * 4];
      px[1] = rgba[j * 4 + 1];
      px[2] = rgba[j * 4 + 2];
      if (colorDistance(px, seed) <= threshold) {
        visited[j] = 1;
        // On compare toujours au pixel de bord d'origine : comparer au voisin
        // ferait « fuir » le remplissage à travers les contours flous du vêtement.
        seedOf[j] = s;
        queue[tail++] = j;
      }
    }
  }
  return smoothMask(mask, width, height);
}

/** Adoucit les contours (flou 3×3 sur le masque). */
export function smoothMask(mask: Mask, width: number, height: number): Mask {
  const out = new Uint8ClampedArray(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          sum += mask[yy * width + xx];
          count++;
        }
      }
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

/** Applique un coup de pinceau circulaire (bord légèrement adouci). */
export function paintMask(
  mask: Mask,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  value: 0 | 255,
): void {
  const r2 = radius * radius;
  const inner = Math.max(0, radius - 1.5);
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(width - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2);
      const strength = d <= inner ? 1 : (radius - d) / (radius - inner || 1);
      const i = y * width + x;
      mask[i] = mask[i] + (value - mask[i]) * strength;
    }
  }
}

/** Écrit l'image source avec l'opacité du masque dans `target`. */
export function composite(source: Uint8ClampedArray, mask: Mask, target: Uint8ClampedArray): void {
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    target[p] = source[p];
    target[p + 1] = source[p + 1];
    target[p + 2] = source[p + 2];
    target[p + 3] = Math.min(source[p + 3], mask[i]);
  }
}

/** Part du masque conservée (0 → 1). */
export function keptRatio(mask: Mask): number {
  let kept = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] > 127) kept++;
  return kept / mask.length;
}

/**
 * Produit l'image détourée finale, recadrée autour du vêtement (marge de 4 %).
 */
export async function exportCutout(source: Uint8ClampedArray, mask: Mask, width: number, height: number): Promise<EncodedImage> {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error(tr("Le détourage a tout effacé. Réduisez la tolérance ou utilisez le pinceau."));

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04);
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);

  const full = createCanvas(width, height);
  const fctx = context2d(full);
  const img = fctx.createImageData(width, height);
  composite(source, mask, img.data);
  fctx.putImageData(img, 0, 0);

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  // Vrai PNG transparent, recadré sur le vêtement (réduit seulement s'il dépasse 1600 px).
  const size = fitSize(w, h, MAX_CUTOUT_EXPORT);
  const out = createCanvas(size.width, size.height);
  const octx = context2d(out);
  octx.imageSmoothingQuality = "high";
  octx.drawImage(full, minX, minY, w, h, 0, 0, size.width, size.height);
  full.width = full.height = 0;
  return encodePng(out);
}
