/**
 * Données de la cabine (toutes locales, incluses dans la sauvegarde ZIP).
 *  - réglage « fittingRoom » : personnages (corps, couleur, tête), personnage actif, essayage en cours ;
 *  - photos des têtes : table des images (type « face », propriétaire = le personnage) ;
 *  - tenues composées en cabine : tenues normales, avec la position de chaque pièce.
 */
import { getDB, getSetting, setSetting, type FittingLayer, type FittingLook } from "@/lib/db";
import type { EncodedImage } from "@/lib/images/process";
import { uuid } from "@/lib/utils";
import { FACE_ASPECT, ownHeadAspect, SKINS, startHead, type BodySpec, type BodyStyle, type HeadBox, type Pose } from "./mannequin";
import type { PhotoBodyId } from "./photoBodies";
import { tr } from "@/lib/i18n";

export const FITTING_KEY = "fittingRoom";

export type FaceTransform = HeadBox;

export interface Character {
  id: string;
  name: string;
  style: BodyStyle;
  pose: Pose;
  /** Teinte de peau (petit mannequin). */
  skin: string;
  /** Couleur du corps (stickman). */
  body: string;
  /** Corps photo choisi (style « Réaliste »). */
  photoBody?: PhotoBodyId;
  /** Teinte de peau du corps photo : 0 (très claire) à 6 (très foncée). Absente = couleur d'origine. */
  tone?: number;
  faceImageId?: string;
  /** Proportions (largeur / hauteur) de la photo de tête. */
  faceAspect?: number;
  /** Afficher la photo (sinon : tête dessinée). */
  useFace: boolean;
  head: HeadBox;
}

export interface FittingState {
  version: 2;
  characters: Character[];
  activeId: string;
  /** Essayage en cours (repris en revenant dans la cabine). */
  current: FittingLayer[];
  /** Pièces de l'ancienne cabine, à replacer sur le nouveau personnage. */
  pendingItemIds?: string[];
}

export function newCharacter(name = tr("Moi"), style: BodyStyle = "photo", id = uuid()): Character {
  const c = { id, name, style, pose: "relaxed" as const, skin: SKINS[1], body: "#2b2420", photoBody: "femme-moyenne" as const, useFace: true };
  return { ...c, head: startHead(bodySpec(c)) };
}

/** Corps du personnage, pour placer la tête et les pièces. */
export function bodySpec(c: Pick<Character, "style" | "pose" | "photoBody" | "useFace" | "faceImageId">): BodySpec {
  return { style: c.style, pose: c.pose, photo: c.photoBody, ownHead: c.style === "photo" && !(c.useFace && c.faceImageId) };
}

/** Couleur effective du corps (teinte de peau ou couleur du stickman). */
export function colorOf(c: Pick<Character, "style" | "skin" | "body">): string {
  return c.style === "stick" ? c.body : c.skin;
}

/** Ancien réglage (1re cabine : un mannequin réaliste, un visage). */
interface LegacyState {
  morph?: string;
  pose?: Pose;
  skin?: string;
  useFace?: boolean;
  faceImageId?: string;
  current?: FittingLayer[];
}

function migrate(raw: unknown): FittingState {
  const old = (raw ?? {}) as LegacyState & Partial<FittingState>;
  if (old.version === 2 && old.characters?.length) return old as FittingState;
  // Premier personnage (identifiant fixe tant qu'il n'est pas enregistré). Reprise de l'ancienne
  // cabine : le visage et la teinte sont conservés, les pièces seront replacées.
  // Une cabine neuve commence avec un corps réaliste.
  const c = newCharacter(tr("Moi"), raw ? "doll" : "photo", "moi");
  c.pose = old.pose ?? "relaxed";
  c.skin = old.skin ?? c.skin;
  c.useFace = old.useFace ?? true;
  c.faceImageId = old.faceImageId;
  return { version: 2, characters: [c], activeId: c.id, current: [], pendingItemIds: old.current?.map((l) => l.itemId) };
}

export async function loadFitting(): Promise<FittingState> {
  return migrate(await getSetting<unknown>(FITTING_KEY));
}

/** Lecture-modification-écriture atomique du réglage (pas d'écrasement entre deux sauvegardes). */
async function mutate(fn: (s: FittingState) => FittingState | Promise<FittingState>, extra: "images" | null = null): Promise<void> {
  const db = getDB();
  const run = async () => setSetting(FITTING_KEY, await fn(await loadFitting()));
  if (extra) await db.transaction("rw", db.images, db.settings, run);
  else await db.transaction("rw", db.settings, run);
}

export async function saveFitting(patch: Partial<FittingState>): Promise<void> {
  await mutate((s) => ({ ...s, ...patch }));
}

export function activeOf(state: FittingState): Character {
  return state.characters.find((c) => c.id === state.activeId) ?? state.characters[0];
}

export async function updateCharacter(id: string, patch: Partial<Character>): Promise<void> {
  await mutate((s) => ({ ...s, characters: s.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
}

export async function addCharacter(name: string, style: BodyStyle): Promise<string> {
  let id = "";
  await mutate((s) => {
    const c = newCharacter(name.trim() || tr("Personnage {0}", s.characters.length + 1), style);
    id = c.id;
    return { ...s, characters: [...s.characters, c], activeId: c.id };
  });
  return id;
}

/** Supprime un personnage et sa photo (il en reste toujours au moins un). */
export async function deleteCharacter(id: string): Promise<void> {
  await mutate(async (state) => {
    const victim = state.characters.find((c) => c.id === id);
    let rest = state.characters.filter((c) => c.id !== id);
    if (!rest.length) rest = [newCharacter()];
    if (victim?.faceImageId) await getDB().images.delete(victim.faceImageId);
    return { ...state, characters: rest, activeId: state.activeId === id ? rest[0].id : state.activeId };
  }, "images");
}

/** Remplace la photo de tête d'un personnage (l'ancienne est supprimée). Elle ne quitte jamais le téléphone. */
export async function setFaceImage(characterId: string, img: EncodedImage): Promise<void> {
  const id = uuid();
  const aspect = img.width / Math.max(1, img.height);
  await mutate(async (state) => {
    const c = state.characters.find((x) => x.id === characterId);
    if (!c) return state;
    const db = getDB();
    if (c.faceImageId) await db.images.delete(c.faceImageId);
    await db.images.add({ id, ownerId: characterId, kind: "face", blob: img.blob, mime: img.mime, width: img.width, height: img.height, createdAt: new Date().toISOString() });
    // La tête d'origine d'un corps photo est petite : la photo arrive en « Grosse ».
    const spec = bodySpec(c);
    const head = startHead({ ...spec, ownHead: false }, aspect, spec.ownHead ? "big" : c.head.w);
    return { ...state, characters: state.characters.map((x) => (x.id === characterId ? { ...x, faceImageId: id, faceAspect: aspect, useFace: true, head } : x)) };
  }, "images");
}

export async function removeFaceImage(characterId: string): Promise<void> {
  await mutate(async (state) => {
    const c = state.characters.find((x) => x.id === characterId);
    if (c?.faceImageId) await getDB().images.delete(c.faceImageId);
    return { ...state, characters: state.characters.map((x) => (x.id === characterId ? { ...x, faceImageId: undefined, faceAspect: undefined, head: startHead(bodySpec({ ...x, faceImageId: undefined }), FACE_ASPECT, x.head.w) } : x)) };
  }, "images");
}

/** Proportions de la tête affichée (photo, tête du corps photo ou tête dessinée). */
export function headAspect(c: Character): number {
  if (bodySpec(c).ownHead) return ownHeadAspect(c.photoBody);
  return c.useFace && c.faceImageId ? (c.faceAspect ?? FACE_ASPECT) : FACE_ASPECT;
}

/** Enregistre (ou met à jour) une tenue composée en cabine. */
export async function saveFittingOutfit(input: { id?: string; name: string; look: FittingLook; slots: Record<string, string> }): Promise<string> {
  const db = getDB();
  const now = new Date().toISOString();
  const itemIds = input.look.layers.map((l) => l.itemId);
  const slots = Object.fromEntries(itemIds.map((id) => [id, input.slots[id] ?? "accessory"])) as Record<string, never>;
  if (input.id && (await db.outfits.get(input.id))) {
    await db.outfits.update(input.id, { name: input.name.trim() || tr("Tenue cabine"), itemIds, slots, fitting: input.look, updatedAt: now });
    return input.id;
  }
  const id = uuid();
  await db.outfits.add({
    id,
    name: input.name.trim() || tr("Tenue cabine"),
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
