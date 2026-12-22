"use client";

import { CalendarCheck, History, Heart, Layers, Settings2, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChoiceChip } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { learnFromItemIds } from "../style/dna";
import { CollectionsSheet } from "./CollectionsSheet";
import { LookCollage } from "./LookCollage";
import { ensureDefaultCollections, toggleOutfitFavorite, wearToday } from "./repository";
import { useOutfitLibrary } from "./useOutfitLibrary";
import { locale, tr } from "@/lib/i18n";

type Filter = "all" | "fav" | string;

/** Tenues enregistrées, par collection. */
export function OutfitsView() {
  const toast = useToast();
  const lib = useOutfitLibrary();
  const [filter, setFilter] = useState<Filter>("all");
  const [manage, setManage] = useState(false);

  useEffect(() => {
    ensureDefaultCollections().catch(() => {});
  }, []);

  const visible = lib?.outfits.filter(({ outfit }) =>
    filter === "all" ? true : filter === "fav" ? outfit.favorite : outfit.collectionIds.includes(filter),
  );
  const countIn = (id: string) => lib?.outfits.filter((o) => o.outfit.collectionIds.includes(id)).length ?? 0;

  return (
    <PageTransition>
      <PageHeader
        eyebrow={lib ? tr("{0} tenue{1}", lib.outfits.length, lib.outfits.length > 1 ? "s" : "") : " "}
        title={tr("Tenues")}
        action={
          <ButtonLink href="/generateur/" size="sm" icon={<WandSparkles className="size-4" />}>
            {tr("Créer")}
          </ButtonLink>
        }
      />

      <div className="px-5">
        <Link
          href="/tenues/historique/"
          className="mb-4 flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-ivory px-4 py-3 text-sm"
        >
          <History className="size-5 text-mocha" strokeWidth={1.5} />
          <span className="flex-1">
            <span className="font-medium">{tr("Historique")}</span>
            <span className="block text-xs text-muted">{tr("Les tenues que vous avez portées")}</span>
          </span>
        </Link>
      </div>

      {lib && lib.outfits.length === 0 ? (
        <EmptyState
          icon={<Layers className="size-7" strokeWidth={1.4} />}
          title={tr("Aucune tenue enregistrée")}
          action={
            <ButtonLink href="/generateur/" icon={<WandSparkles className="size-4" />}>
              {tr("Composer une tenue")}
            </ButtonLink>
          }
        >
          {tr("Composez une tenue avec le générateur ou le styliste, puis touchez « Enregistrer » pour la retrouver ici.")}
        </EmptyState>
      ) : (
        <div className="px-5">
          <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5" aria-label={tr("Collections")}>
            <ChoiceChip selected={filter === "all"} onClick={() => setFilter("all")}>
              {tr("Toutes")}
            </ChoiceChip>
            <ChoiceChip selected={filter === "fav"} onClick={() => setFilter("fav")}>
              {tr("Favorites")}
            </ChoiceChip>
            {lib?.collections.map((c) => (
              <ChoiceChip key={c.id} selected={filter === c.id} onClick={() => setFilter(c.id)}>
                {tr(c.name)}
                <span className="opacity-60">{countIn(c.id)}</span>
              </ChoiceChip>
            ))}
            <button
              type="button"
              aria-label={tr("Gérer les collections")}
              onClick={() => setManage(true)}
              className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-linen text-mocha"
            >
              <Settings2 className="size-4" strokeWidth={1.6} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-5" data-testid="outfit-grid">
            {visible?.map(({ outfit, pieces }) => (
              <div key={outfit.id} data-testid="outfit-card">
                <Link href={`/tenues/detail/?id=${outfit.id}`} aria-label={tr("Ouvrir {0}", outfit.name)}>
                  <LookCollage pieces={pieces} />
                </Link>
                <div className="mt-2 flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{outfit.name}</p>
                    <p className="text-[11px] text-muted">
                      {tr("{0} pièce{1} · {2}", pieces.length, pieces.length > 1 ? "s" : "", new Date(outfit.createdAt).toLocaleDateString(locale(), { day: "numeric", month: "short" }))}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={outfit.favorite ? tr("Retirer des favoris") : tr("Ajouter aux favoris")}
                    aria-pressed={outfit.favorite}
                    onClick={async () => {
                      await toggleOutfitFavorite(outfit.id);
                      // Mise en favori = signal positif pour le Style DNA.
                      if (!outfit.favorite) await learnFromItemIds(outfit.itemIds, "favorite");
                    }}
                    className={cn("grid size-8 shrink-0 place-items-center rounded-full", outfit.favorite ? "text-blush-deep" : "text-taupe")}
                  >
                    <Heart className={cn("size-4", outfit.favorite && "fill-current")} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await wearToday(outfit.itemIds, outfit.id);
                    await learnFromItemIds(outfit.itemIds, "wear");
                    toast.show(tr("Tenue notée pour aujourd'hui."));
                  }}
                  className="mt-1 inline-flex h-8 items-center gap-1 rounded-full bg-blush/70 px-3 text-[11.5px] font-medium"
                >
                  <CalendarCheck className="size-3.5" />{" "}{tr("Je la porte")}
                </button>
              </div>
            ))}
          </div>
          {visible?.length === 0 && (
            <p className="py-10 text-center text-sm text-muted">
              {filter === "fav" ? tr("Aucune tenue favorite pour l'instant.") : tr("Aucune tenue dans cette collection. Ajoutez-en depuis la fiche d'une tenue.")}
            </p>
          )}
        </div>
      )}

      <CollectionsSheet open={manage} collections={lib?.collections ?? []} onClose={() => setManage(false)} />
    </PageTransition>
  );
}
