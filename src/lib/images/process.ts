/**
 * Traitement des photos, entièrement dans le navigateur (aucun envoi sur Internet).
 *
 *  - réduction à 1600 px max et compression (WebP si possible, sinon JPEG) ;
 *  - miniatures 480 px ;
 *  - conservation de la transparence pour les images détourées.
 */
import { nearestColorId } from "@/lib/colors";
import { tr } from "@/lib/i18n";

/** Photos conservées jusqu'à 2048 px : assez de détails pour un détourage précis (manches, bretelles…). */
export const MAX_ORIGINAL = 2048;
export const MAX_THUMB = 480;
export const MAX_CUTOUT = 2048;
/** Taille maximale du PNG détouré enregistré (côté le plus long). */
export const MAX_CUTOUT_EXPORT = 1600;

export interface EncodedImage {
  blob: Blob;
  mime: string;
  width: number;
  height: number;
}

/** Charge un fichier image (JPEG, PNG, WebP… et HEIC sur iPhone, que Safari sait décoder). */
export async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error(tr("Cette image n'a pas pu être lue. Essayez une photo JPEG ou PNG."));
  } finally {
    // L'image décodée reste utilisable après la révocation de l'URL.
    URL.revokeObjectURL(url);
  }
}

export function fitSize(w: number, h: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error(tr("Le navigateur ne permet pas de traiter les images."));
  return ctx;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Encode un canvas. Safari ne sait pas toujours produire du WebP : on vérifie
 * le type obtenu et on retombe sur JPEG (opaque) ou PNG (transparent).
 */
export async function encodeCanvas(canvas: HTMLCanvasElement, transparent: boolean): Promise<EncodedImage> {
  const webp = await toBlob(canvas, "image/webp", transparent ? 0.9 : 0.84);
  let blob = webp && webp.type === "image/webp" ? webp : null;
  if (!blob) blob = await toBlob(canvas, transparent ? "image/png" : "image/jpeg", 0.86);
  if (!blob) throw new Error(tr("Impossible d'enregistrer l'image."));
  return { blob, mime: blob.type, width: canvas.width, height: canvas.height };
}

/** PNG obligatoire (transparence réelle, sans perte), quel que soit le navigateur. */
export async function encodePng(canvas: HTMLCanvasElement): Promise<EncodedImage> {
  const blob = await toBlob(canvas, "image/png");
  if (!blob) throw new Error(tr("Impossible d'enregistrer l'image."));
  return { blob, mime: "image/png", width: canvas.width, height: canvas.height };
}

/** Dessine une image réduite dans un nouveau canvas. */
export function drawScaled(source: CanvasImageSource & { width: number; height: number }, max: number): HTMLCanvasElement {
  const { width, height } = fitSize(source.width, source.height, max);
  const canvas = createCanvas(width, height);
  const ctx = context2d(canvas);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/** Photo choisie par l'utilisatrice → version compressée à conserver. */
export async function prepareOriginal(file: Blob): Promise<EncodedImage> {
  const img = await loadImage(file);
  const canvas = drawScaled(img, MAX_ORIGINAL);
  return encodeCanvas(canvas, false);
}

/** Miniature (conserve la transparence si la source est détourée). */
export async function makeThumbnail(source: Blob, transparent: boolean): Promise<EncodedImage> {
  const img = await loadImage(source);
  const canvas = drawScaled(img, MAX_THUMB);
  return encodeCanvas(canvas, transparent);
}

/**
 * Couleurs dominantes d'un vêtement.
 * Image détourée : on ne lit que les pixels opaques. Photo brute : on lit
 * surtout le centre, où se trouve normalement le vêtement.
 * Retourne les identifiants de la palette, du plus présent au moins présent.
 */
export async function detectColors(source: Blob, transparent: boolean): Promise<string[]> {
  const img = await loadImage(source);
  const size = 64;
  const canvas = createCanvas(size, size);
  const ctx = context2d(canvas);
  if (transparent) {
    ctx.drawImage(img, 0, 0, size, size);
  } else {
    // 60 % central de la photo.
    const sw = img.width * 0.6;
    const sh = img.height * 0.6;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, size, size);
  }
  const { data } = ctx.getImageData(0, 0, size, size);
  const counts = new Map<string, number>();
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 160) continue;
    const id = nearestColorId([data[i], data[i + 1], data[i + 2]]);
    counts.set(id, (counts.get(id) ?? 0) + 1);
    total++;
  }
  if (total === 0) return [];
  return [...counts.entries()]
    .filter(([, n]) => n / total >= 0.08)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}
