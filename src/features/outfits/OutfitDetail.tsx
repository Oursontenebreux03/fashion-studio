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

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long" });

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
        <SubHeader backHref="/tenues/" backLabel="Tenues" />
        <p className="px-6 py-16 text-center text-muted">Cette tenue n&apos;existe plus.</p>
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
        backLabel="Tenues"
        action={
          outfit && (
            <button
              type="button"
              aria-label={outfit.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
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
            {pieces.length} pièce{pieces.length > 1 ? "s" : ""} · créée le {new Date(outfit.createdAt).toLocaleDateString("fr-FR")}
          </p>
          <h1 className="font-display mt-1 text-[2.1rem] leading-tight" data-testid="outfit-name">
            {outfit.name}
          </h1>
          {collectionNames.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5" data-testid="outfit-collections">
              {collectionNames.map((c) => (
                <span key={c.id} className="rounded-full bg-blush/60 px-2.5 py-1 text-[11.5px] font-medium">
                  {c.name}
                </span>
              ))}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3">
            {pieces.map((p) => (
              <Link key={p.id} href={`/dressing/article/?id=${p.id}`} className="rounded-[1.2rem] border border-line bg-ivory p-1.5">
                <PieceImage thumbId={p.imageThumbId} cutout={Boolean(p.imageCutoutId)} alt={p.name} className="aspect-square rounded-[0.9rem]" />
                <p className="eyebrow mt-2 px-1.5 !text-[10px]">{SLOT_NAMES[p.slot]}</p>
                <p className="truncate px-1.5 pb-1 text-[13px] font-medium">{p.name}</p>
              </Link>
            ))}
            {pieces.length === 0 && (
              <p className="col-span-2 flex items-center gap-2 py-6 text-sm text-muted">
                <Shirt className="size-4" /> Les pièces de cette tenue ont été retirées du dressing.
              </p>
            )}
          </div>

          {outfit.notes && (
            <Card className="mt-4 p-4">
              <p className="eyebrow mb-1">Notes</p>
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
                toast.show("Tenue notée pour aujourd'hui.");
              }}
            >
              Je la porte
            </Button>
            <Button variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => setPlanOpen(true)}>
              Planifier
            </Button>
            <Button
              variant="secondary"
              icon={<Pencil className="size-4" />}
              onClick={() => {
                setDraft({ name: outfit.name, notes: outfit.notes ?? "", collectionIds: outfit.collectionIds });
                setEditOpen(true);
              }}
            >
              Modifier
            </Button>
            <ButtonLink href={`/generateur/?modifier=${outfit.id}`} variant="secondary" className="whitespace-nowrap !px-3">
              Changer les pièces
            </ButtonLink>
          </div>
          <ButtonLink href={`/cabine/?tenue=${outfit.id}`} variant="ghost" className="mt-3 w-full" icon={<PersonStanding className="size-4" />}>
            {outfit.fitting ? "Ouvrir en cabine" : "Essayer en cabine"}
          </ButtonLink>

          <Card className="mt-6 divide-y divide-line text-sm">
            <div className="px-4 py-3">
              <p className="eyebrow mb-1">Planifiée</p>
              <p data-testid="outfit-planned">{history?.planned.length ? history.planned.map(fmt).join(" · ") : "Pas de date prévue"}</p>
            </div>
            <div className="px-4 py-3">
              <p className="eyebrow mb-1">Portée</p>
              <p data-testid="outfit-worn">
                {history?.worn.length ? `${history.worn.length} fois — dernière : ${fmt(history.worn[0])}` : "Pas encore portée"}
              </p>
            </div>
          </Card>

          <Button variant="ghost" className="mt-6 w-full text-danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
            Supprimer cette tenue
          </Button>
        </main>
      )}

      <BottomSheet open={editOpen} onClose={() => setEditOpen(false)} title="Modifier la tenue">
        <form
          className="-mx-5 max-h-[64dvh] space-y-5 overflow-y-auto px-5 pb-1"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateOutfit(id, draft);
            setEditOpen(false);
            toast.show("Tenue mise à jour.");
          }}
        >
          <Field label="Nom" htmlFor="outfit-name-input">
            <TextInput id="outfit-name-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={60} />
          </Field>
          <Field label="Collections">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Collections de la tenue">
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
                  {c.name}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label="Notes" htmlFor="outfit-notes">
            <TextArea id="outfit-notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} maxLength={400} placeholder="Occasion, accessoires à ajouter…" />
          </Field>
          <div className="flex gap-3 border-t border-line pt-4">
            <Button variant="ghost" className="flex-1" onClick={() => setEditOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" className="flex-1">
              Enregistrer
            </Button>
          </div>
        </form>
      </BottomSheet>

      <BottomSheet open={planOpen} onClose={() => setPlanOpen(false)} title="Planifier la tenue">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!outfit) return;
            await planEntry({ date: planDate, itemIds: outfit.itemIds, outfitId: outfit.id, event: planEvent });
            setPlanOpen(false);
            setPlanEvent("");
            toast.show(`Tenue planifiée le ${fmt(planDate)}.`);
          }}
        >
          <Field label="Date" htmlFor="plan-date">
            <TextInput id="plan-date" type="date" value={planDate} min={todayISODate()} onChange={(e) => setPlanDate(e.target.value)} required />
          </Field>
          <Field label="Événement (facultatif)" htmlFor="plan-event">
            <TextInput id="plan-event" value={planEvent} onChange={(e) => setPlanEvent(e.target.value)} maxLength={60} placeholder="Dîner, réunion, mariage…" />
          </Field>
          <Button type="submit" className="w-full">
            Planifier
          </Button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={confirmDelete}
        title="Supprimer cette tenue ?"
        confirmLabel="Supprimer"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteOutfit(id);
          setConfirmDelete(false);
          toast.show("Tenue supprimée.");
          router.replace("/tenues/");
        }}
      >
        « {outfit?.name} » sera retirée de vos tenues. Les vêtements restent dans votre dressing, et les dates déjà planifiées
        gardent leurs pièces.
      </ConfirmSheet>
    </>
  );
}
