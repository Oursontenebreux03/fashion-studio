/**
 * Modèle de données local (IndexedDB).
 *
 * Règles communes, pensées pour la sauvegarde / restauration ZIP :
 *  - chaque enregistrement a un `id` UUID stable (jamais réutilisé) ;
 *  - `createdAt` / `updatedAt` en ISO 8601 pour détecter doublons et conflits ;
 *  - les relations passent uniquement par des identifiants.
 */

export type ISODateTime = string; // ex. "2026-11-30T21:15:00.000Z"
export type ISODate = string; // ex. "2026-11-30"

/** Emplacement d'un vêtement dans une tenue — utilisé par le générateur. */
export type OutfitSlot = "top" | "bottom" | "onepiece" | "outerwear" | "shoes" | "bag" | "accessory";

export type Season = "printemps" | "ete" | "automne" | "hiver";

export interface Category {
  id: string;
  name: string;
  slot: OutfitSlot;
  subcategories: string[];
  order: number;
  /** Catégorie livrée avec l'app (renommable, mais garde son identifiant). */
  isDefault: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface WardrobeItem {
  id: string;
  name: string;
  categoryId: string;
  subcategory?: string;
  /** Identifiant de la palette (src/lib/colors.ts), ex. "marine". */
  primaryColor: string;
  secondaryColors: string[];
  seasons: Season[];
  material?: string;
  styles: string[];
  brand?: string;
  size?: string;
  price?: number;
  notes?: string;
  favorite: boolean;
  /** Exclu des propositions du générateur. */
  excluded: boolean;
  wearCount: number;
  lastWornAt?: ISODate;
  /** Références vers la table `images`. */
  imageOriginalId?: string;
  imageCutoutId?: string;
  imageThumbId?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type ImageKind = "original" | "cutout" | "thumb" | "wishlist" | "face";

export interface StoredImage {
  id: string;
  /** Propriétaire (vêtement, article de wishlist…). */
  ownerId: string;
  kind: ImageKind;
  blob: Blob;
  mime: string;
  width: number;
  height: number;
  createdAt: ISODateTime;
}

export interface Outfit {
  id: string;
  name: string;
  itemIds: string[];
  /** Emplacement de chaque pièce : { [itemId]: slot } */
  slots: Record<string, OutfitSlot>;
  favorite: boolean;
  collectionIds: string[];
  occasion?: string;
  notes?: string;
  source: "manual" | "generator" | "stylist" | "around-item" | "fitting";
  /** Tenue composée dans la cabine d'essayage : mannequin et position de chaque pièce. */
  fitting?: FittingLook;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Collection {
  id: string;
  name: string;
  order: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface CalendarEntry {
  id: string;
  date: ISODate;
  outfitId?: string;
  /** Pièces planifiées sans tenue enregistrée. */
  itemIds: string[];
  event?: string;
  /** Tenue réellement portée ce jour-là. */
  worn: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface WearLogEntry {
  id: string;
  date: ISODate;
  outfitId?: string;
  itemIds: string[];
  createdAt: ISODateTime;
}

export interface WishlistItem {
  id: string;
  name: string;
  brand?: string;
  categoryId?: string;
  color?: string;
  price?: number;
  link?: string;
  notes?: string;
  imageId?: string;
  purchased: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Trip {
  id: string;
  destination: string;
  startDate?: ISODate;
  days: number;
  season?: Season;
  tripType?: string;
  activities: string[];
  itemIds: string[];
  packedItemIds: string[];
  outfitIds: string[];
  /** Tenues proposées pour le séjour (une par jour). */
  looks?: Array<{ label: string; itemIds: string[] }>;
  /** Autres affaires à emporter (trousse, chargeur…). */
  extras?: Array<{ label: string; packed: boolean }>;
  /** Météo de la destination, si elle a été consultée. */
  weather?: { tmin: number; tmax: number; rain: number; wind: number; place: string; fetchedAt: string };
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** Réglages clé / valeur (profil, Style DNA, préférences, dernière sauvegarde…). */
export interface SettingRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: ISODateTime;
}

export interface Profile {
  /** Identifiant unique de CE dressing (distingue les deux installations). */
  dressingId: string;
  firstName: string;
  onboarded: boolean;
  createdAt: ISODateTime;
}

/** Position d'une pièce sur le mannequin (unités du mannequin : boîte 400 × 1000). */
export interface FittingLayer {
  itemId: string;
  zone: string;
  x: number;
  y: number;
  w: number;
  rot: number;
  z: number;
}

/**
 * Tenue composée en cabine. Version 2 (« style » présent) : personnage à grosse tête.
 * Les tenues de la 1re version (mannequin réaliste, « morph ») sont replacées automatiquement.
 */
export interface FittingLook {
  /** Ancienne cabine (mannequin réaliste). */
  morph?: "fine" | "medium" | "curvy";
  style?: "photo" | "stick" | "doll";
  /** Corps photo et teinte de peau (style « photo » ; sans teinte : couleur d'origine). */
  photoBody?: string;
  tone?: number;
  /** La tête affichée était celle du corps photo (pas une photo de visage). */
  ownHead?: boolean;
  characterId?: string;
  pose: "relaxed" | "open";
  skin: string;
  withFace: boolean;
  head?: { x: number; y: number; w: number; rot: number };
  layers: FittingLayer[];
}
