"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { CalendarCheck, CalendarPlus, Heart, Pencil, PersonStanding, Shirt, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { ChoiceChip, Field, TextArea, TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { getDB } from "@/lib/db";
import { cn, todayISODate } from "@/lib/utils";
import { planEntry } from "../calendar/repository";
import { SLOT_NAMES, SLOT_ORDER } from "../generator/engine";
import { learnFromItemIds } from "../style/dna";
import { PieceImage } from "./PieceImage";
import { deleteOutfit, toggleOutfitFavorite, updateOutfit, wearToday } from "./repository";
import { useOutfitLibrary } from "./useOutfitLibrary";
import { locale, tr } from "@/lib/i18n";

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "long" });

/** Fiche d'une tenue : pièces, collections, notes, planification, historique. */
export function OutfitDetail({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const lib = useOutfitLibrary();
  const entry = lib?.byId.get(id);
  const history = useLiveQuery(
    async () => {
      const db = getDB();
      const [worn, planned] = await Promise.all([db.wearLog.where("outfitId").equals(id).toArray(), db.calendar.where("outfitId").equals(id).toArray()]);
      const today = todayISODate();
      return {
        worn: worn.map((w) => w.date).sort().reverse(),
        planned: planned.filter((p) => p.date >= today && !p.worn).map((p) => p.date).sort(),
      };
    },
    [id],
  );

  const [editOpen, setEditOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState({ name: "", notes: "", collectionIds: [] as string[] });
  const [planDate, setPlanDate] = useState(todayISODate());
  const [planEvent, setPlanEvent] = useState("");

  if (lib && !entry) {
    return (
      <>
        <SubHeader backHref="/tenues/" backLabel={tr("Tenues")} />
        <p className="px-6 py-16 text-center text-muted">{tr("Cette tenue n'existe plus.")}</p>
      </>
    );
  }
  const outfit = entry?.outfit;
  const pieces = entry ? [...entry.pieces].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)) : [];
  const collectionNames = outfit ? lib!.collections.filter((c) => outfit.collectionIds.includes(c.id)) : [];

  return (
    <>
      <SubHeader
        backHref="/tenues/"
        backLabel={tr("Tenues")}
        action={
          outfit && (
            <button
              type="button"
              aria-label={outfit.favorite ? tr("Retirer des favoris") : tr("Ajouter aux favoris")}
              aria-pressed={outfit.favorite}
              onClick={async () => {
                await toggleOutfitFavorite(outfit.id);
                if (!outfit.favorite) await learnFromItemIds(outfit.itemIds, "favorite");
              }}
              className={cn("grid size-10 place-items-center rounded-full", outfit.favorite ? "text-blush-deep" : "text-mocha")}
            >
              <Heart className={cn("size-5", outfit.favorite && "fill-current")} strokeWidth={1.7} />
            </button>
          )
        }
      />
      {outfit && (
        <main className="page-in mx-auto max-w-lg px-5 pt-4 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
          <p className="eyebrow">
            {tr("{0} pièce{1} · créée le {2}", pieces.length, pieces.length > 1 ? "s" : "", new Date(outfit.createdAt).toLocaleDateString(locale()))}
          </p>
          <h1 className="font-display mt-1 text-[2.1rem] leading-tight" data-testid="outfit-name">
            {outfit.name}
          </h1>
          {collectionNames.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5" data-testid="outfit-collections">
              {collectionNames.map((c) => (
                <span key={c.id} className="rounded-full bg-blush/60 px-2.5 py-1 text-[11.5px] font-medium">
                  {tr(c.name)}
                </span>
              ))}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3">
            {pieces.map((p) => (
              <Link key={p.id} href={`/dressing/article/?id=${p.id}`} className="rounded-[1.2rem] border border-line bg-ivory p-1.5">
                <PieceImage thumbId={p.imageThumbId} cutout={Boolean(p.imageCutoutId)} alt={p.name} className="aspect-square rounded-[0.9rem]" />
                <p className="eyebrow mt-2 px-1.5 !text-[10px]">{tr(SLOT_NAMES[p.slot])}</p>
                <p className="truncate px-1.5 pb-1 text-[13px] font-medium">{p.name}</p>
              </Link>
            ))}
            {pieces.length === 0 && (
              <p className="col-span-2 flex items-center gap-2 py-6 text-sm text-muted">
                <Shirt className="size-4" />{" "}{tr("Les pièces de cette tenue ont été retirées du dressing.")}
              </p>
            )}
          </div>

          {outfit.notes && (
            <Card className="mt-4 p-4">
              <p className="eyebrow mb-1">{tr("Notes")}</p>
              <p className="text-sm whitespace-pre-line">{outfit.notes}</p>
            </Card>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button
              variant="blush"
              icon={<CalendarCheck className="size-4" />}
              onClick={async () => {
                await wearToday(outfit.itemIds, outfit.id);
                await learnFromItemIds(outfit.itemIds, "wear");
                toast.show(tr("Tenue notée pour aujourd'hui."));
              }}
            >
              {tr("Je la porte")}
            </Button>
            <Button variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => setPlanOpen(true)}>
              {tr("Planifier")}
            </Button>
            <Button
              variant="secondary"
              icon={<Pencil className="size-4" />}
              onClick={() => {
                setDraft({ name: outfit.name, notes: outfit.notes ?? "", collectionIds: outfit.collectionIds });
                setEditOpen(true);
              }}
            >
              {tr("Modifier")}
            </Button>
            <ButtonLink href={`/generateur/?modifier=${outfit.id}`} variant="secondary" className="whitespace-nowrap !px-3">
              {tr("Changer les pièces")}
            </ButtonLink>
          </div>
          <ButtonLink href={`/cabine/?tenue=${outfit.id}`} variant="ghost" className="mt-3 w-full" icon={<PersonStanding className="size-4" />}>
            {outfit.fitting ? tr("Ouvrir en cabine") : tr("Essayer en cabine")}
          </ButtonLink>

          <Card className="mt-6 divide-y divide-line text-sm">
            <div className="px-4 py-3">
              <p className="eyebrow mb-1">{tr("Planifiée")}</p>
              <p data-testid="outfit-planned">{history?.planned.length ? history.planned.map(fmt).join(" · ") : tr("Pas de date prévue")}</p>
            </div>
            <div className="px-4 py-3">
              <p className="eyebrow mb-1">{tr("Portée")}</p>
              <p data-testid="outfit-worn">
                {history?.worn.length ? tr("{0} fois — dernière : {1}", history.worn.length, fmt(history.worn[0])) : tr("Pas encore portée")}
              </p>
            </div>
          </Card>

          <Button variant="ghost" className="mt-6 w-full text-danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
            {tr("Supprimer cette tenue")}
          </Button>
        </main>
      )}

      <BottomSheet open={editOpen} onClose={() => setEditOpen(false)} title={tr("Modifier la tenue")}>
        <form
          className="-mx-5 max-h-[64dvh] space-y-5 overflow-y-auto px-5 pb-1"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateOutfit(id, draft);
            setEditOpen(false);
            toast.show(tr("Tenue mise à jour."));
          }}
        >
          <Field label={tr("Nom")} htmlFor="outfit-name-input">
            <TextInput id="outfit-name-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={60} />
          </Field>
          <Field label={tr("Collections")}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Collections de la tenue")}>
              {lib?.collections.map((c) => (
                <ChoiceChip
                  key={c.id}
                  selected={draft.collectionIds.includes(c.id)}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      collectionIds: draft.collectionIds.includes(c.id) ? draft.collectionIds.filter((x) => x !== c.id) : [...draft.collectionIds, c.id],
                    })
                  }
                >
                  {tr(c.name)}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label={tr("Notes")} htmlFor="outfit-notes">
            <TextArea id="outfit-notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} maxLength={400} placeholder={tr("Occasion, accessoires à ajouter…")} />
          </Field>
          <div className="flex gap-3 border-t border-line pt-4">
            <Button variant="ghost" className="flex-1" onClick={() => setEditOpen(false)}>
              {tr("Annuler")}
            </Button>
            <Button type="submit" className="flex-1">
              {tr("Enregistrer")}
            </Button>
          </div>
        </form>
      </BottomSheet>

      <BottomSheet open={planOpen} onClose={() => setPlanOpen(false)} title={tr("Planifier la tenue")}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!outfit) return;
            await planEntry({ date: planDate, itemIds: outfit.itemIds, outfitId: outfit.id, event: planEvent });
            setPlanOpen(false);
            setPlanEvent("");
            toast.show(tr("Tenue planifiée le {0}.", fmt(planDate)));
          }}
        >
          <Field label={tr("Date")} htmlFor="plan-date">
            <TextInput id="plan-date" type="date" value={planDate} min={todayISODate()} onChange={(e) => setPlanDate(e.target.value)} required />
          </Field>
          <Field label={tr("Événement (facultatif)")} htmlFor="plan-event">
            <TextInput id="plan-event" value={planEvent} onChange={(e) => setPlanEvent(e.target.value)} maxLength={60} placeholder={tr("Dîner, réunion, mariage…")} />
          </Field>
          <Button type="submit" className="w-full">
            {tr("Planifier")}
          </Button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={confirmDelete}
        title={tr("Supprimer cette tenue ?")}
        confirmLabel={tr("Supprimer")}
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteOutfit(id);
          setConfirmDelete(false);
          toast.show(tr("Tenue supprimée."));
          router.replace("/tenues/");
        }}
      >
        {tr("« {0} » sera retirée de vos tenues. Les vêtements restent dans votre dressing, et les dates déjà planifiées gardent leurs pièces.", outfit?.name)}
      </ConfirmSheet>
    </>
  );
}
