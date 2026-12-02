/**
 * Opérations sur le masque de détourage (un octet d'opacité par pixel : 0 = transparent, 255 = conservé).
 */
import type { Mask } from "@/lib/images/cutout";
import type { Pt } from "./geometry";

/** Remplit le polygone (bords lissés) et renvoie son masque, éventuellement adouci. */
export function rasterizePolygon(points: Pt[], width: number, height: number, feather: number): Mask {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  const data = ctx.getImageData(0, 0, width, height).data;
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 3; i < out.length; i++, p += 4) out[i] = data[p];
  canvas.width = canvas.height = 0; // libère la mémoire tout de suite (iPhone)
  if (feather > 0) {
    const r = Math.round(feather);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    boxBlur(out, width, height, r, Math.floor(minX) - r - 1, Math.floor(minY) - r - 1, Math.ceil(maxX) + r + 1, Math.ceil(maxY) + r + 1);
  }
  return out;
}

/** Flou rapide (deux passes horizontale + verticale), limité à une zone. */
export function boxBlur(m: Mask, w: number, h: number, r: number, x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1): void {
  if (r <= 0) return;
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(w - 1, x1);
  y1 = Math.min(h - 1, y1);
  const span = 2 * r + 1;
  const row = new Float32Array(w);
  for (let y = y0; y <= y1; y++) {
    const o = y * w;
    for (let x = x0; x <= x1; x++) row[x] = m[o + x];
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += row[Math.min(x1, Math.max(x0, x0 + k))];
    for (let x = x0; x <= x1; x++) {
      m[o + x] = acc / span;
      acc += row[Math.min(x1, x + r + 1)] - row[Math.max(x0, x - r)];
    }
  }
  const col = new Float32Array(h);
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) col[y] = m[y * w + x];
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += col[Math.min(y1, Math.max(y0, y0 + k))];
    for (let y = y0; y <= y1; y++) {
      m[y * w + x] = acc / span;
      acc += col[Math.min(y1, y + r + 1)] - col[Math.max(y0, y - r)];
    }
  }
}

export type ContourMode = "keep" | "remove";

/**
 * Applique un contour à un masque de départ :
 *  - « keep » : seul l'intérieur du contour est conservé (l'extérieur devient transparent) ;
 *  - « remove » : l'intérieur du contour est effacé (ex. l'espace entre un bras et le buste).
 */
export function applyContour(base: Mask, poly: Mask, mode: ContourMode): Mask {
  const out = new Uint8ClampedArray(base.length);
  if (mode === "keep") for (let i = 0; i < out.length; i++) out[i] = Math.min(base[i], poly[i]);
  else for (let i = 0; i < out.length; i++) out[i] = Math.min(base[i], 255 - poly[i]);
  return out;
}
