import type { Season } from "@/lib/db";

/** Vocabulaire proposé dans les formulaires (l'utilisatrice peut saisir librement). */

export const SEASONS: Array<{ id: Season; label: string }> = [
  { id: "printemps", label: "Printemps" },
  { id: "ete", label: "Été" },
  { id: "automne", label: "Automne" },
  { id: "hiver", label: "Hiver" },
];

export const STYLES = [
  "Décontracté",
  "Chic",
  "Élégant",
  "Classique",
  "Travail",
  "Soirée",
  "Sport",
  "Bohème",
  "Romantique",
  "Minimaliste",
  "Streetwear",
  "Rock",
];

export const MATERIALS = [
  "Coton",
  "Lin",
  "Laine",
  "Cachemire",
  "Soie",
  "Satin",
  "Denim",
  "Maille",
  "Cuir",
  "Similicuir",
  "Daim",
  "Velours",
  "Viscose",
  "Polyester",
  "Tweed",
  "Dentelle",
];

export function seasonLabel(id: Season): string {
  return SEASONS.find((s) => s.id === id)?.label ?? id;
}
