/**
 * Détourage automatique d'une tête (visage + cheveux), 100 % sur le téléphone.
 *
 * Outil : MediaPipe Image Segmenter (Google, Apache 2.0) avec le modèle « selfie segmenter »
 * (250 Ko). Le moteur WebAssembly (~15 Mo) est servi par l'application elle-même : téléchargé
 * à la première utilisation, puis gardé hors ligne. Aucune photo n'est envoyée nulle part.
 */
import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { context2d, createCanvas } from "./process";

let segmenter: Promise<ImageSegmenter> | null = null;

function load(): Promise<ImageSegmenter> {
  segmenter ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}`;
    const fileset = await FilesetResolver.forVisionTasks(`${base}/mediapipe`);
    return ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${base}/models/selfie_segmenter.tflite`, delegate: "CPU" },
      runningMode: "IMAGE",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  })().catch((e) => {
    segmenter = null;
    throw e;
  });
  return segmenter;
}

export class NoPersonError extends Error {}

/**
 * Détoure la personne sur une photo recadrée (visage dans l'ovale, menton en bas) et coupe
 * doucement sous le menton : on garde la tête et les cheveux, pas le cou ni les épaules.
 * @param chinFrom fraction de la hauteur où commence le fondu sous le menton.
 */
export async function cutoutHead(source: HTMLCanvasElement, chinFrom = 0.93): Promise<HTMLCanvasElement> {
  const seg = await load();
  const W = source.width;
  const H = source.height;
  const result = seg.segment(source);
  try {
    const mask = result.confidenceMasks?.[0];
    if (!mask) throw new NoPersonError();
    const conf = mask.getAsFloat32Array();
    const mw = mask.width;
    const mh = mask.height;
    const out = createCanvas(W, H);
    const ctx = context2d(out);
    ctx.drawImage(source, 0, 0);
    const img = ctx.getImageData(0, 0, W, H);
    let kept = 0;
    for (let y = 0; y < H; y++) {
      const my = Math.min(mh - 1, Math.floor((y * mh) / H));
      const chin = y < H * chinFrom ? 1 : Math.max(0, 1 - (y - H * chinFrom) / (H * (1 - chinFrom)));
      for (let x = 0; x < W; x++) {
        const c = conf[my * mw + Math.min(mw - 1, Math.floor((x * mw) / W))];
        // Bord adouci : transition entre 35 % et 65 % de confiance.
        const a = Math.max(0, Math.min(1, (c - 0.35) / 0.3)) * chin;
        if (a > 0.5) kept++;
        img.data[(y * W + x) * 4 + 3] = Math.round(img.data[(y * W + x) * 4 + 3] * a);
      }
    }
    // Moins de 8 % de l'image retenue : pas de visage reconnu, on le dit honnêtement.
    if (kept < W * H * 0.08) throw new NoPersonError();
    ctx.putImageData(img, 0, 0);
    return out;
  } finally {
    result.close();
  }
}
