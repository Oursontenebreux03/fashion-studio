"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Luggage, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChoiceChip, Field, TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { getDB, type Season } from "@/lib/db";
import { missingForOutfit } from "../generator/engine";
import { currentSeason } from "../generator/rules";
import { useEngineItems } from "../generator/useEngineItems";
import { useStyleDNA } from "../style/useStyleDNA";
import { SEASONS } from "../wardrobe/vocabulary";
import { ACTIVITIES, TRIP_TYPES } from "./plan";
import { createTrip } from "./repository";
import { locale, tr } from "@/lib/i18n";

/** Mes valises : liste et création. */
export function SuitcaseListView() {
  const router = useRouter();
  const toast = useToast();
  const trips = useLiveQuery(() => getDB().trips.orderBy("createdAt").reverse().toArray());
  const engine = useEngineItems();
  const dna = useStyleDNA();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ destination: "", startDate: "", days: "4", season: null as Season | null, tripType: tr("Loisirs"), activities: [] as string[] });
  const [busy, setBusy] = useState(false);

  const missing = engine ? missingForOutfit(engine.items) : [];
  const season: Season = form.season ?? (form.startDate ? currentSeason(new Date(`${form.startDate}T12:00:00`)) : currentSeason());

  const submit = async () => {
    if (!engine) return;
    setBusy(true);
    try {
      const id = await createTrip(
        { destination: form.destination, startDate: form.startDate || undefined, days: Number(form.days) || 1, season, tripType: form.tripType, activities: form.activities },
        engine.items,
        dna?.preferences,
      );
      setOpen(false);
      toast.show(tr("Valise préparée."));
      router.push(`/valise/detail/?id=${id}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SubHeader backHref="/" backLabel={tr("Accueil")} title={tr("Valise")} action={<Button size="sm" onClick={() => setOpen(true)} disabled={!engine || missing.length > 0} icon={<Plus className="size-4" />} aria-label={tr("Nouvelle valise")} />} />
      <main className="page-in mx-auto max-w-lg px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {missing.length > 0 ? (
          <EmptyState icon={<Luggage className="size-7" strokeWidth={1.4} />} title={tr("Encore quelques pièces")}>
            {tr("Ajoutez {0} à votre dressing pour préparer une valise.", missing.join(", "))}
          </EmptyState>
        ) : trips && trips.length === 0 ? (
          <EmptyState
            icon={<Luggage className="size-7" strokeWidth={1.4} />}
            title={tr("Préparez votre prochaine valise")}
            action={
              <Button onClick={() => setOpen(true)} icon={<Plus className="size-4" />}>
                {tr("Nouvelle valise")}
              </Button>
            }
          >
            {tr("Indiquez la destination, la durée et vos activités : l'app choisit les pièces de votre dressing, compose une tenue par jour et vous donne la liste à cocher.")}
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {trips?.map((t) => {
              const packed = t.packedItemIds.length;
              return (
                <Link key={t.id} href={`/valise/detail/?id=${t.id}`} className="block" data-testid="trip-card">
                  <Card className="flex items-center gap-4 p-4">
                    <div className="grid size-12 shrink-0 place-items-center rounded-full bg-blush/60 text-ink">
                      <Luggage className="size-5" strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{t.destination}</p>
                      <p className="text-xs text-muted">
                        {tr("{0} jour{1}{2} · {3}/{4} pièces", t.days, t.days > 1 ? "s" : "", t.startDate ? tr(" · dès le {0}", new Date(`${t.startDate}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" })) : "", packed, t.itemIds.length)}
                      </p>
                    </div>
                  </Card>
                </Link>
              );
            })}
            <Button variant="secondary" className="w-full" onClick={() => setOpen(true)} icon={<Plus className="size-4" />}>
              {tr("Nouvelle valise")}
            </Button>
          </div>
        )}
      </main>

      <BottomSheet open={open} onClose={() => setOpen(false)} title={tr("Nouvelle valise")}>
        <form
          className="-mx-5 max-h-[66dvh] space-y-5 overflow-y-auto px-5 pb-1"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label={tr("Destination")} htmlFor="trip-dest">
            <TextInput id="trip-dest" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} maxLength={60} placeholder={tr("Lisbonne, Annecy…")} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr("Départ")} htmlFor="trip-start">
              <TextInput id="trip-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </Field>
            <Field label={tr("Durée (jours)")} htmlFor="trip-days">
              <TextInput id="trip-days" type="number" inputMode="numeric" min={1} max={21} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} required />
            </Field>
          </div>
          <Field label={tr("Saison")}>
            <div className="flex flex-wrap gap-2">
              {SEASONS.map((s) => (
                <ChoiceChip key={s.id} selected={season === s.id} onClick={() => setForm({ ...form, season: s.id })}>
                  {tr(s.label)}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label={tr("Type de voyage")}>
            <div className="flex flex-wrap gap-2">
              {TRIP_TYPES.map((t) => (
                <ChoiceChip key={t} selected={form.tripType === t} onClick={() => setForm({ ...form, tripType: t })}>
                  {tr(t)}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label={tr("Activités prévues")}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Activités prévues")}>
              {ACTIVITIES.map((a) => (
                <ChoiceChip
                  key={a}
                  selected={form.activities.includes(a)}
                  onClick={() => setForm({ ...form, activities: form.activities.includes(a) ? form.activities.filter((x) => x !== a) : [...form.activities, a] })}
                >
                  {tr(a)}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Button type="submit" className="w-full" disabled={busy || !form.destination.trim()}>
            {busy ? tr("Préparation…") : tr("Préparer ma valise")}
          </Button>
        </form>
      </BottomSheet>
    </>
  );
}
