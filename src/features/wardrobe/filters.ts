import type { Season, WardrobeItem } from "@/lib/db";
import { tr } from "@/lib/i18n";

export type SortKey = "recent" | "name" | "most-worn" | "least-worn";

export interface WardrobeFilters {
  query: string;
  categoryId: string | null;
  subcategory: string | null;
  colors: string[];
  seasons: Season[];
  styles: string[];
  favoritesOnly: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: WardrobeFilters = {
  query: "",
  categoryId: null,
  subcategory: null,
  colors: [],
  seasons: [],
  styles: [],
  favoritesOnly: false,
  sort: "recent",
};

/** Nombre de filtres actifs dans le panneau « Filtres » (hors catégorie et recherche). */
export function countAdvanced(f: WardrobeFilters): number {
  return f.colors.length + f.seasons.length + f.styles.length + (f.favoritesOnly ? 1 : 0) + (f.subcategory ? 1 : 0);
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

export function applyFilters(items: WardrobeItem[], f: WardrobeFilters): WardrobeItem[] {
  const q = normalize(f.query.trim());
  const out = items.filter((it) => {
    if (f.categoryId && it.categoryId !== f.categoryId) return false;
    if (f.subcategory && it.subcategory !== f.subcategory) return false;
    if (f.favoritesOnly && !it.favorite) return false;
    if (f.colors.length && !f.colors.some((c) => c === it.primaryColor || it.secondaryColors.includes(c))) return false;
    if (f.seasons.length && !f.seasons.some((s) => it.seasons.includes(s))) return false;
    if (f.styles.length && !f.styles.some((s) => it.styles.includes(s))) return false;
    if (q) {
      const hay = normalize([it.name, it.brand, it.material, tr(it.material), it.subcategory, tr(it.subcategory), it.notes].filter(Boolean).join(" "));
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const byName = (a: WardrobeItem, b: WardrobeItem) => a.name.localeCompare(b.name, "fr");
  switch (f.sort) {
    case "name":
      return out.sort(byName);
    case "most-worn":
      return out.sort((a, b) => b.wearCount - a.wearCount || byName(a, b));
    case "least-worn":
      return out.sort((a, b) => a.wearCount - b.wearCount || byName(a, b));
    default:
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

const KEY = "fs-wardrobe-filters";

/** Filtres conservés le temps de la session (retour depuis une fiche). */
export function loadFilters(): WardrobeFilters {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
  } catch {
    // stockage indisponible : filtres par défaut
  }
  return DEFAULT_FILTERS;
}

export function saveFilters(f: WardrobeFilters): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    // sans conséquence
  }
}
