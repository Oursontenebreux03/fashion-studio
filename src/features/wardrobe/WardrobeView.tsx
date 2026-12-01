"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Search, Settings2, SlidersHorizontal, Shirt, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChoiceChip } from "@/components/ui/Form";
import { useCategories } from "@/hooks/useCategories";
import { getDB, type Season } from "@/lib/db";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./ColorPicker";
import { applyFilters, countAdvanced, DEFAULT_FILTERS, loadFilters, saveFilters, type SortKey, type WardrobeFilters } from "./filters";
import { ItemCard } from "./ItemCard";
import { SEASONS, STYLES } from "./vocabulary";

const SORTS: Array<{ id: SortKey; label: string }> = [
  { id: "recent", label: "Récents" },
  { id: "name", label: "Nom" },
  { id: "most-worn", label: "Plus portés" },
  { id: "least-worn", label: "Moins portés" },
];

/** Mon dressing : galerie, recherche, filtres par catégorie, couleur, saison, style. */
export function WardrobeView() {
  const items = useLiveQuery(() => getDB().items.toArray());
  const categories = useCategories();
  const [filters, setFilters] = useState<WardrobeFilters>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Filtres de la session (sessionStorage n'existe qu'après le montage).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture d'un stockage navigateur
    setFilters(loadFilters());
  }, []);

  const update = (patch: Partial<WardrobeFilters>) =>
    setFilters((f) => {
      const next = { ...f, ...patch };
      saveFilters(next);
      return next;
    });

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of items ?? []) m.set(it.categoryId, (m.get(it.categoryId) ?? 0) + 1);
    return m;
  }, [items]);

  const visible = useMemo(() => (items ? applyFilters(items, filters) : undefined), [items, filters]);
  const advanced = countAdvanced(filters);
  const activeCategory = categories?.find((c) => c.id === filters.categoryId);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <PageTransition>
      <PageHeader
        eyebrow={items ? `${items.length} pièce${items.length > 1 ? "s" : ""}` : " "}
        title="Mon dressing"
        action={
          <ButtonLink href="/dressing/nouveau/" size="sm" icon={<Plus className="size-4" />} aria-label="Ajouter un vêtement">
            Ajouter
          </ButtonLink>
        }
      />

      {items && items.length === 0 ? (
        <EmptyState
          icon={<Shirt className="size-7" strokeWidth={1.4} />}
          title="Commencez votre dressing"
          action={
            <div className="flex flex-col items-center gap-3">
              <ButtonLink href="/dressing/nouveau/" icon={<Plus className="size-4" />}>
                Ajouter un premier vêtement
              </ButtonLink>
              <Link href="/dressing/categories/" className="text-xs font-medium text-mocha underline-offset-4 hover:underline">
                Personnaliser les catégories
              </Link>
            </div>
          }
        >
          Photographiez vos vêtements un par un : ils seront enregistrés uniquement sur ce téléphone.
        </EmptyState>
      ) : (
        <>
          {/* Recherche + filtres */}
          <div className="flex gap-2 px-5">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-taupe" />
              <input
                type="search"
                value={filters.query}
                onChange={(e) => update({ query: e.target.value })}
                placeholder="Rechercher un nom, une marque…"
                aria-label="Rechercher"
                className="h-11 w-full rounded-full border border-linen bg-ivory pr-4 pl-10 text-sm outline-none placeholder:text-taupe focus:border-mocha"
              />
            </label>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label="Filtres"
              className={cn(
                "relative grid size-11 shrink-0 place-items-center rounded-full border transition-colors",
                advanced ? "border-ink bg-ink text-ivory" : "border-linen bg-ivory text-mocha",
              )}
            >
              <SlidersHorizontal className="size-[18px]" strokeWidth={1.7} />
              {advanced > 0 && (
                <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-blush-deep text-[10px] font-semibold text-white">
                  {advanced}
                </span>
              )}
            </button>
          </div>

          {/* Catégories */}
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Catégories">
            <ChoiceChip selected={!filters.categoryId} onClick={() => update({ categoryId: null, subcategory: null })}>
              Tout
            </ChoiceChip>
            {categories?.map((c) => (
              <ChoiceChip key={c.id} selected={filters.categoryId === c.id} onClick={() => update({ categoryId: filters.categoryId === c.id ? null : c.id, subcategory: null })}>
                {c.name}
                <span className="opacity-60">{counts.get(c.id) ?? 0}</span>
              </ChoiceChip>
            ))}
            <Link href="/dressing/categories/" aria-label="Gérer les catégories" className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-linen text-mocha">
              <Settings2 className="size-4" strokeWidth={1.6} />
            </Link>
          </div>

          {/* Types de la catégorie choisie */}
          {activeCategory && activeCategory.subcategories.length > 0 && (
            <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-5 pb-1">
              {activeCategory.subcategories.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => update({ subcategory: filters.subcategory === s ? null : s })}
                  className={cn(
                    "h-8 shrink-0 rounded-full px-3 text-xs font-medium transition-colors",
                    filters.subcategory === s ? "bg-blush text-ink" : "text-mocha hover:bg-sand/60",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Galerie */}
          <section className="mt-4 px-5" aria-label="Vêtements">
            {visible && visible.length === 0 ? (
              <EmptyState
                icon={<Search className="size-6" strokeWidth={1.5} />}
                title="Aucun résultat"
                action={
                  <Button variant="secondary" size="sm" onClick={() => update({ ...DEFAULT_FILTERS, sort: filters.sort })}>
                    Effacer les filtres
                  </Button>
                }
              >
                Aucun vêtement ne correspond à ces critères.
              </EmptyState>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3" data-testid="item-grid">
                {visible?.map((it) => <ItemCard key={it.id} item={it} />)}
                {!visible && [0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-[1.1rem] bg-sand/50" />)}
              </div>
            )}
          </section>
        </>
      )}

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filtres">
        <div className="-mx-5 max-h-[62dvh] space-y-6 overflow-y-auto px-5 pb-2">
          <div>
            <p className="eyebrow mb-2">Trier par</p>
            <div className="flex flex-wrap gap-2">
              {SORTS.map((s) => (
                <ChoiceChip key={s.id} selected={filters.sort === s.id} onClick={() => update({ sort: s.id })}>
                  {s.label}
                </ChoiceChip>
              ))}
            </div>
          </div>
          <div>
            <p className="eyebrow mb-2">Favoris</p>
            <ChoiceChip selected={filters.favoritesOnly} onClick={() => update({ favoritesOnly: !filters.favoritesOnly })}>
              Uniquement mes favoris
            </ChoiceChip>
          </div>
          <div>
            <p className="eyebrow mb-3">Couleurs</p>
            <ColorPicker label="Filtrer par couleur" value={filters.colors} onToggle={(id) => update({ colors: toggle(filters.colors, id) })} />
          </div>
          <div>
            <p className="eyebrow mb-2">Saisons</p>
            <div className="flex flex-wrap gap-2">
              {SEASONS.map((s) => (
                <ChoiceChip key={s.id} selected={filters.seasons.includes(s.id)} onClick={() => update({ seasons: toggle<Season>(filters.seasons, s.id) })}>
                  {s.label}
                </ChoiceChip>
              ))}
            </div>
          </div>
          <div>
            <p className="eyebrow mb-2">Styles</p>
            <div className="flex flex-wrap gap-2">
              {STYLES.map((s) => (
                <ChoiceChip key={s} selected={filters.styles.includes(s)} onClick={() => update({ styles: toggle(filters.styles, s) })}>
                  {s}
                </ChoiceChip>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 flex gap-3 border-t border-line pt-4">
          <Button
            variant="ghost"
            className="flex-1"
            onClick={() => update({ colors: [], seasons: [], styles: [], favoritesOnly: false, subcategory: null })}
            icon={<X className="size-4" />}
          >
            Réinitialiser
          </Button>
          <Button className="flex-1" onClick={() => setSheetOpen(false)}>
            Voir {visible?.length ?? 0} pièce{(visible?.length ?? 0) > 1 ? "s" : ""}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
}
