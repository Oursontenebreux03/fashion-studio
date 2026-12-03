/**
 * Données de la cabine d'essayage (toutes locales, incluses dans la sauvegarde ZIP).
 *  - réglage « fittingRoom » : mannequin choisi, visage, essayage en cours ;
 *  - photo du visage : table des images (type « face ») ;
 *  - tenues composées en cabine : tenues normales, avec la position de chaque pièce.
 */
import { getDB, getSetting, setSetting, type FittingLayer, type FittingLook } from "@/lib/db";
import type { EncodedImage } from "@/lib/images/process";
import { uuid } from "@/lib/utils";
import type { Morph, Pose } from "./mannequin";

export const FITTING_KEY = "fittingRoom";

export interface FaceTransform {
  x: number;
  y: number;
  w: number;
  rot: number;
}

export interface FittingState {
  morph: Morph;
  pose: Pose;
  skin: string;
  useFace: boolean;
  faceImageId?: string;
  face: FaceTransform;
  /** Essayage en cours (repris en revenant dans la cabine). */
  current: FittingLayer[];
}

export const DEFAULT_FACE: FaceTransform = { x: 200, y: 82, w: 84, rot: 0 };

export function defaultFitting(): FittingState {
  return { morph: "medium", pose: "relaxed", skin: "#e5b897", useFace: true, face: { ...DEFAULT_FACE }, current: [] };
}

export async function loadFitting(): Promise<FittingState> {
  return { ...defaultFitting(), ...((await getSetting<FittingState>(FITTING_KEY)) ?? {}) };
}

export async function saveFitting(patch: Partial<FittingState>): Promise<void> {
  await setSetting(FITTING_KEY, { ...(await loadFitting()), ...patch });
}

/** Remplace la photo du visage (l'ancienne est supprimée). Elle ne quitte jamais le téléphone. */
export async function setFaceImage(img: EncodedImage): Promise<void> {
  const db = getDB();
  const state = await loadFitting();
  const id = uuid();
  await db.transaction("rw", db.images, db.settings, async () => {
    if (state.faceImageId) await db.images.delete(state.faceImageId);
    await db.images.add({ id, ownerId: "face", kind: "face", blob: img.blob, mime: img.mime, width: img.width, height: img.height, createdAt: new Date().toISOString() });
    await setSetting(FITTING_KEY, { ...state, faceImageId: id, useFace: true, face: { ...DEFAULT_FACE } });
  });
}

export async function removeFaceImage(): Promise<void> {
  const db = getDB();
  const state = await loadFitting();
  await db.transaction("rw", db.images, db.settings, async () => {
    if (state.faceImageId) await db.images.delete(state.faceImageId);
    await setSetting(FITTING_KEY, { ...state, faceImageId: undefined });
  });
}

/** Enregistre (ou met à jour) une tenue composée en cabine. */
export async function saveFittingOutfit(input: { id?: string; name: string; look: FittingLook; slots: Record<string, string> }): Promise<string> {
  const db = getDB();
  const now = new Date().toISOString();
  const itemIds = input.look.layers.map((l) => l.itemId);
  const slots = Object.fromEntries(itemIds.map((id) => [id, input.slots[id] ?? "accessory"])) as Record<string, never>;
  if (input.id && (await db.outfits.get(input.id))) {
    await db.outfits.update(input.id, { name: input.name.trim() || "Tenue cabine", itemIds, slots, fitting: input.look, updatedAt: now });
    return input.id;
  }
  const id = uuid();
  await db.outfits.add({
    id,
    name: input.name.trim() || "Tenue cabine",
    itemIds,
    slots,
    favorite: false,
    collectionIds: [],
    source: "fitting",
    fitting: input.look,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}
