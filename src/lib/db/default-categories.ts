import type { Category, OutfitSlot } from "./types";

/**
 * Catégories livrées par défaut. Les identifiants sont fixes ("cat-…") pour que
 * deux sauvegardes faites sur des téléphones différents restent compatibles.
 * L'utilisatrice pourra les renommer, en ajouter et modifier les sous-catégories (phase 2).
 */
const DEFAULTS: Array<{ id: string; name: string; slot: OutfitSlot; subcategories: string[] }> = [
  {
    id: "cat-hauts",
    name: "Hauts",
    slot: "top",
    subcategories: ["T-shirt", "Chemise", "Top", "Pull", "Gilet", "Débardeur"],
  },
  { id: "cat-bas", name: "Bas", slot: "bottom", subcategories: ["Jean", "Pantalon", "Short", "Jupe"] },
  { id: "cat-robes", name: "Robes & combinaisons", slot: "onepiece", subcategories: ["Robe", "Combinaison"] },
  { id: "cat-vestes", name: "Vestes & manteaux", slot: "outerwear", subcategories: ["Veste", "Blazer", "Manteau", "Trench", "Doudoune"] },
  { id: "cat-chaussures", name: "Chaussures", slot: "shoes", subcategories: ["Baskets", "Escarpins", "Bottes", "Bottines", "Sandales", "Ballerines", "Mocassins"] },
  { id: "cat-sacs", name: "Sacs", slot: "bag", subcategories: ["Sac à main", "Pochette", "Sac bandoulière", "Cabas", "Sac à dos"] },
  {
    id: "cat-accessoires",
    name: "Accessoires",
    slot: "accessory",
    subcategories: ["Bijoux", "Ceinture", "Lunettes", "Foulard", "Chapeau", "Montre"],
  },
];

export function buildDefaultCategories(now: string): Category[] {
  return DEFAULTS.map((c, i) => ({ ...c, order: i, isDefault: true, createdAt: now, updatedAt: now }));
}
