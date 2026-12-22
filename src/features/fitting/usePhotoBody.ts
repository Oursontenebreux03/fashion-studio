"use client";

import { useEffect, useRef, useState } from "react";
import { bodyFiles, photoBody, PHOTO_SIZE, type PhotoBodyId } from "./photoBodies";
import { buildSkinModel, recolor, toneRgb, type SkinModel } from "./skinTone";
import { tr } from "@/lib/i18n";

/** Les deux calques d'un corps photo (adresses locales) : le corps, et sa propre tête. */
export interface BodyLayers {
  id: PhotoBodyId;
  tone: number | undefined;
  body: string;
  head: string;
}

interface Loaded {
  model: SkinModel;
  split: Uint8ClampedArray;
}

const { w: W, h: H } = PHOTO_SIZE;

async function pixels(src: string): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, W, H).data;
}

// Un seul corps préparé à la fois en mémoire (environ 12 Mo).
let last: { id: PhotoBodyId; data: Promise<Loaded> } | null = null;

function load(id: PhotoBodyId): Promise<Loaded> {
  if (last?.id === id) return last.data;
  const f = bodyFiles(id);
  const data = Promise.all([pixels(f.photo), pixels(f.skin), pixels(f.split)]).then(([photo, skin, split]) => ({
    model: buildSkinModel(photo, skin, photoBody(id).mean, W, H),
    split,
  }));
  last = { id, data };
  data.catch(() => {
    if (last?.data === data) last = null; // nouvel essai possible
  });
  return data;
}

/** Calque découpé dans la photo (canal 0 de la découpe = tête, 1 = corps). */
async function cut(px: Uint8ClampedArray, split: Uint8ClampedArray, channel: 0 | 1, box: [number, number, number, number]): Promise<string> {
  const [x0, y0, x1, y1] = box;
  const c = document.createElement("canvas");
  c.width = x1 - x0;
  c.height = y1 - y0;
  const ctx = c.getContext("2d")!;
  const out = ctx.createImageData(c.width, c.height);
  let o = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++, o += 4) {
      const q = (y * W + x) * 4;
      out.data[o] = px[q];
      out.data[o + 1] = px[q + 1];
      out.data[o + 2] = px[q + 2];
      out.data[o + 3] = (px[q + 3] * split[q + channel]) / 255;
    }
  ctx.putImageData(out, 0, 0);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error(tr("Image du corps impossible à créer"));
  const url = URL.createObjectURL(blob);
  const ready = new Image(); // déjà décodée : pas de clignotement quand elle remplace la précédente
  ready.src = url;
  await ready.decode().catch(() => undefined);
  return url;
}

async function render(id: PhotoBodyId, tone: number | undefined): Promise<BodyLayers> {
  const { model, split } = await load(id);
  const px = new Uint8ClampedArray(model.src.length);
  recolor(model, tone === undefined ? undefined : toneRgb(tone), px);
  const b = photoBody(id);
  const [body, head] = await Promise.all([cut(px, split, 1, b.bodyBox), cut(px, split, 0, b.headBox)]);
  return { id, tone, body, head };
}

const release = (l: BodyLayers | null) => {
  if (!l) return;
  URL.revokeObjectURL(l.body);
  URL.revokeObjectURL(l.head);
};

/**
 * Corps photo dans la teinte demandée (sans teinte : couleur d'origine), calculé sur l'appareil.
 * Pendant que le curseur glisse, une seule image est calculée à la fois : toujours la dernière demandée.
 */
export function usePhotoBody(id: PhotoBodyId | undefined, tone: number | undefined): { layers: BodyLayers | null; failed: boolean } {
  const [layers, setLayers] = useState<BodyLayers | null>(null);
  const [failed, setFailed] = useState(false);
  const want = useRef<{ id: PhotoBodyId; tone: number | undefined } | null>(null);
  const busy = useRef(false);
  const shown = useRef<BodyLayers | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      release(shown.current);
      shown.current = null;
    };
  }, []);

  useEffect(() => {
    want.current = id ? { id, tone } : null;
    if (busy.current) return;
    busy.current = true;
    (async () => {
      try {
        while (alive.current && want.current) {
          const job = want.current;
          if (shown.current && shown.current.id === job.id && shown.current.tone === job.tone) break;
          const next = await render(job.id, job.tone);
          if (!alive.current) return release(next);
          const old = shown.current;
          shown.current = next;
          setLayers(next);
          setFailed(false);
          setTimeout(() => release(old), 1000);
        }
      } catch {
        if (alive.current) setFailed(true);
      } finally {
        busy.current = false;
      }
    })();
  }, [id, tone]);

  return { layers: id && layers?.id === id ? layers : null, failed };
}
