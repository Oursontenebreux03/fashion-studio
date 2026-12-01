"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Ban, CalendarCheck, Heart, Pencil, Shirt, Trash2, WandSparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { useToast } from "@/components/ui/Toast";
import { useImageUrl } from "@/hooks/useImageUrl";
import { getColor } from "@/lib/colors";
import { getDB } from "@/lib/db";
import { cn } from "@/lib/utils";
import { ColorDot } from "./ColorPicker";
import { learnFromItemIds } from "../style/dna";
import { deleteItem, markWornToday, toggleFavorite } from "./repository";
import { seasonLabel } from "./vocabulary";

const fmtDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const fmtPrice = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** Fiche d'un vêtement. */
export function ItemDetail({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const data = useLiveQuery(async () => {
    const db = getDB();
    const item = await db.items.get(id);
    if (!item) return { item: null, category: null };
    return { item, category: (await db.categories.get(item.categoryId)) ?? null };
  }, [id]);
  const [showOriginal, setShowOriginal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const item = data?.item;
  const imageId = item ? (showOriginal || !item.imageCutoutId ? item.imageOriginalId : item.imageCutoutId) : undefined;
  const url = useImageUrl(imageId);

  if (data && !item) {
    return (
      <>
        <SubHeader backHref="/dressing/" backLabel="Dressing" />
        <p className="px-6 py-16 text-center text-muted">Ce vêtement n&apos;existe plus.</p>
      </>
    );
  }

  const isCutoutShown = Boolean(item?.imageCutoutId) && !showOriginal;

  return (
    <>
      <SubHeader
        backHref="/dressing/"
        backLabel="Dressing"
        action={
          item && (
            <button
              type="button"
              aria-label={item.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              aria-pressed={item.favorite}
              onClick={() => toggleFavorite(item.id)}
              className={cn("grid size-10 place-items-center rounded-full", item.favorite ? "text-blush-deep" : "text-mocha")}
            >
              <Heart className={cn("size-5", item.favorite && "fill-current")} strokeWidth={1.7} />
            </button>
          )
        }
      />

      <main className="page-in mx-auto max-w-lg px-5 pt-4 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {/* Photo sur fond uniforme */}
        <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-[var(--radius-card)] border border-line bg-sand/60">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
            <img src={url} alt={item?.name ?? ""} className={isCutoutShown ? "size-full object-contain p-8 drop-shadow-xl" : "size-full object-contain"} />
          ) : (
            <Shirt className="size-14 text-taupe" strokeWidth={1.1} />
          )}
          {item?.imageCutoutId && item.imageOriginalId && (
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              className="absolute right-3 bottom-3 rounded-full bg-ivory/90 px-3 py-1.5 text-[11.5px] font-medium text-mocha"
            >
              {showOriginal ? "Voir détouré" : "Photo d'origine"}
            </button>
          )}
        </div>

        {item && (
          <>
            <div className="mt-5">
              <p className="eyebrow">
                {data?.category?.name}
                {item.subcategory ? ` · ${item.subcategory}` : ""}
              </p>
              <h1 className="font-display mt-1 text-[2.1rem] leading-tight" data-testid="item-name">
                {item.name}
              </h1>
              {item.excluded && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <Ban className="size-3.5" /> Exclu des propositions de tenues
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {[item.primaryColor, ...item.secondaryColors].map((c) => (
                <Chip key={c}>
                  <ColorDot id={c} />
                  {getColor(c)?.name ?? c}
                </Chip>
              ))}
              {item.seasons.length === 4 ? <Chip tone="blush">Toutes saisons</Chip> : item.seasons.map((s) => <Chip key={s} tone="blush">{seasonLabel(s)}</Chip>)}
              {item.styles.map((s) => (
                <Chip key={s}>{s}</Chip>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button
                variant="blush"
                icon={<CalendarCheck className="size-4" />}
                onClick={async () => {
                  const { already } = await markWornToday(item.id);
                  if (!already) await learnFromItemIds([item.id], "wear");
                  toast.show(already ? "Déjà noté pour aujourd'hui." : "Noté : porté aujourd'hui.");
                }}
              >
                Porté aujourd&apos;hui
              </Button>
              <ButtonLink href={`/dressing/modifier/?id=${item.id}`} variant="secondary" icon={<Pencil className="size-4" />}>
                Modifier
              </ButtonLink>
            </div>

            <ButtonLink
              href={`/generateur/?autour=${item.id}`}
              variant="ghost"
              className="mt-3 w-full"
              icon={<WandSparkles className="size-4" />}
            >
              Créer une tenue avec cette pièce
            </ButtonLink>

            <Card className="mt-4 divide-y divide-line text-sm">
              <Info label="Porté" value={`${item.wearCount} fois`} />
              <Info label="Dernière fois" value={item.lastWornAt ? fmtDate(item.lastWornAt) : "Jamais"} />
              {item.price !== undefined && <Info label="Prix d'achat" value={fmtPrice(item.price)} />}
              {item.price !== undefined && item.wearCount > 0 && <Info label="Coût par utilisation" value={fmtPrice(item.price / item.wearCount)} />}
              {item.material && <Info label="Matière" value={item.material} />}
              {item.brand && <Info label="Marque" value={item.brand} />}
              {item.size && <Info label="Taille" value={item.size} />}
              <Info label="Ajouté le" value={fmtDate(item.createdAt)} />
            </Card>

            {item.notes && (
              <Card className="mt-4 p-4">
                <p className="eyebrow mb-1.5">Mes notes</p>
                <p className="text-sm leading-relaxed whitespace-pre-line">{item.notes}</p>
              </Card>
            )}

            <Button variant="ghost" className="mt-6 w-full text-danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
              Supprimer ce vêtement
            </Button>
          </>
        )}
      </main>

      <ConfirmSheet
        open={confirmDelete}
        title="Supprimer ce vêtement ?"
        confirmLabel="Supprimer"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteItem(id);
          setConfirmDelete(false);
          toast.show("Vêtement supprimé.");
          router.replace("/dressing/");
        }}
      >
        « {item?.name} » et ses photos seront définitivement retirés de ce téléphone. Il sera aussi retiré des tenues où il
        apparaît.
      </ConfirmSheet>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
