/**
 * Réception d'une image, d'où qu'elle vienne (glisser-déposer depuis Photos, galerie, fichier).
 *
 * Un sujet détouré par l'iPhone arrive en HEIC avec un fond déjà transparent : il devient
 * directement un détourage PNG. Toute autre image suit le circuit habituel des photos.
 */
import { exportCutout } from "./cutout";
import { context2d, drawScaled, loadImage, MAX_CUTOUT_EXPORT, prepareOriginal, type EncodedImage } from "./process";
import { tr } from "@/lib/i18n";

export type IncomingImage = { kind: "cutout" | "photo"; image: EncodedImage };

/** Part de pixels vides à partir de laquelle le fond est considéré comme déjà retiré. */
const MIN_EMPTY = 0.005;

/** Canal d'opacité d'une image déjà détourée, ou `null` si elle n'a pas de fond transparent. */
export function alphaMask(rgba: Uint8ClampedArray): Uint8ClampedArray | null {
  const n = rgba.length / 4;
  const mask = new Uint8ClampedArray(n);
  let empty = 0;
  for (let i = 0; i < n; i++) {
    mask[i] = rgba[i * 4 + 3];
    if (mask[i] < 8) empty++;
  }
  return empty / n >= MIN_EMPTY && empty < n ? mask : null;
}

function opacity(rgba: Uint8ClampedArray): number {
  let sum = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 12) sum += rgba[i];
  return sum;
}

/** Image à fond transparent → PNG recadré, relu et contrôlé. `null` si le fond n'est pas transparent. */
async function toCutoutPng(file: Blob): Promise<EncodedImage | null> {
  const canvas = drawScaled(await loadImage(file), MAX_CUTOUT_EXPORT);
  const { data } = context2d(canvas).getImageData(0, 0, canvas.width, canvas.height);
  const mask = alphaMask(data);
  if (!mask) return null;
  const png = await exportCutout(data, mask, canvas.width, canvas.height);

  // Le recadrage ne retire que du vide : l'opacité totale doit être la même avant et après.
  const check = drawScaled(await loadImage(png.blob), MAX_CUTOUT_EXPORT);
  const before = opacity(data);
  const after = opacity(context2d(check).getImageData(0, 0, check.width, check.height).data);
  if (png.blob.type !== "image/png" || Math.abs(after - before) > before * 0.001) {
    throw new Error(tr("La transparence n'a pas pu être conservée. Le vêtement n'a pas été ajouté."));
  }
  return png;
}

export async function prepareIncoming(file: Blob): Promise<IncomingImage> {
  // Un JPEG n'a jamais de transparence : inutile de l'analyser.
  const cutout = file.type === "image/jpeg" ? null : await toCutoutPng(file);
  return cutout ? { kind: "cutout", image: cutout } : { kind: "photo", image: await prepareOriginal(file) };
}
