/**
 * « Ai-je déjà quelque chose de similaire ? » — comparaison locale entre un article
 * de la wishlist et les pièces du dressing (catégorie, type, couleur, nom).
 */
import { colorDistance, getColor, hexToRgb } from "@/lib/colors";
import type { Category, WardrobeItem } from "@/lib/db";
import { tr } from "@/lib/i18n";
import { withFrenchWords } from "@/lib/i18n/understand";

export interface WishLike {
  name: string;
  categoryId?: string;
  color?: string;
}

export interface SimilarMatch {
  item: WardrobeItem;
  score: number;
  reasons: string[];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
const stems = (s: string) =>
  new Set(
    withFrenchWords(norm(s))
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3)
      .map((w) => w.replace(/(es|s|e)$/, "")),
  );

function colorsClose(a: string, b: string): boolean {
  const ca = getColor(a);
  const cb = getColor(b);
  if (!ca || !cb || a === "multi" || b === "multi") return false;
  return colorDistance(hexToRgb(ca.hex), hexToRgb(cb.hex)) < 120;
}

export function findSimilar(wish: WishLike, items: WardrobeItem[], categories: Category[]): SimilarMatch[] {
  const slotOf = new Map(categories.map((c) => [c.id, c.slot]));
  const wishSlot = wish.categoryId ? slotOf.get(wish.categoryId) : undefined;
  const wishWords = stems(wish.name);
  const out: SimilarMatch[] = [];

  for (const it of items) {
    let score = 0;
    const reasons: string[] = [];
    if (wish.categoryId && it.categoryId === wish.categoryId) {
      score += 3;
      reasons.push(tr("même catégorie"));
    } else if (wishSlot && slotOf.get(it.categoryId) === wishSlot) {
      score += 2;
      reasons.push(tr("même type de pièce"));
    }
    if (wish.color) {
      const colors = [it.primaryColor, ...it.secondaryColors];
      if (colors.includes(wish.color)) {
        score += 3;
        reasons.push(tr("même couleur"));
      } else if (colors.some((c) => colorsClose(c, wish.color!))) {
        score += 1.5;
        reasons.push(tr("couleur proche"));
      }
    }
    const itemWords = stems(`${it.name} ${it.subcategory ?? ""}`);
    const common = [...wishWords].filter((w) => itemWords.has(w));
    if (common.length) {
      score += 2 * common.length;
      reasons.push(tr("nom ou type semblable"));
    }
    // Il faut au moins deux indices concordants pour parler de pièce similaire.
    if (score >= 5) out.push({ item: it, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}
