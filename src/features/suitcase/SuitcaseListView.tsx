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

/** Mes valises : liste et création. */
export function SuitcaseListView() {
  const router = useRouter();
  const toast = useToast();
  const trips = useLiveQuery(() => getDB().trips.orderBy("createdAt").reverse().toArray());
  const engine = useEngineItems();
  const dna = useStyleDNA();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ destination: "", startDate: "", days: "4", season: null as Season | null, tripType: "Loisirs", activities: [] as string[] });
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
      toast.show("Valise préparée.");
      router.push(`/valise/detail/?id=${id}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SubHeader backHref="/" backLabel="Accueil" title="Valise" action={<Button size="sm" onClick={() => setOpen(true)} disabled={!engine || missing.length > 0} icon={<Plus className="size-4" />} aria-label="Nouvelle valise" />} />
      <main className="page-in mx-auto max-w-lg px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {missing.length > 0 ? (
          <EmptyState icon={<Luggage className="size-7" strokeWidth={1.4} />} title="Encore quelques pièces">
            Ajoutez {missing.join(", ")} à votre dressing pour préparer une valise.
          </EmptyState>
        ) : trips && trips.length === 0 ? (
          <EmptyState
            icon={<Luggage className="size-7" strokeWidth={1.4} />}
            title="Préparez votre prochaine valise"
            action={
              <Button onClick={() => setOpen(true)} icon={<Plus className="size-4" />}>
                Nouvelle valise
              </Button>
            }
          >
            Indiquez la destination, la durée et vos activités : l&apos;app choisit les pièces de votre dressing, compose une tenue par jour
            et vous donne la liste à cocher.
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
                        {t.days} jour{t.days > 1 ? "s" : ""}
                        {t.startDate ? ` · dès le ${new Date(`${t.startDate}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : ""} · {packed}/{t.itemIds.length} pièces
                      </p>
                    </div>
                  </Card>
                </Link>
              );
            })}
            <Button variant="secondary" className="w-full" onClick={() => setOpen(true)} icon={<Plus className="size-4" />}>
              Nouvelle valise
            </Button>
          </div>
        )}
      </main>

      <BottomSheet open={open} onClose={() => setOpen(false)} title="Nouvelle valise">
        <form
          className="-mx-5 max-h-[66dvh] space-y-5 overflow-y-auto px-5 pb-1"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label="Destination" htmlFor="trip-dest">
            <TextInput id="trip-dest" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} maxLength={60} placeholder="Lisbonne, Annecy…" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Départ" htmlFor="trip-start">
              <TextInput id="trip-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </Field>
            <Field label="Durée (jours)" htmlFor="trip-days">
              <TextInput id="trip-days" type="number" inputMode="numeric" min={1} max={21} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} required />
            </Field>
          </div>
          <Field label="Saison">
            <div className="flex flex-wrap gap-2">
              {SEASONS.map((s) => (
                <ChoiceChip key={s.id} selected={season === s.id} onClick={() => setForm({ ...form, season: s.id })}>
                  {s.label}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label="Type de voyage">
            <div className="flex flex-wrap gap-2">
              {TRIP_TYPES.map((t) => (
                <ChoiceChip key={t} selected={form.tripType === t} onClick={() => setForm({ ...form, tripType: t })}>
                  {t}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label="Activités prévues">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Activités prévues">
              {ACTIVITIES.map((a) => (
                <ChoiceChip
                  key={a}
                  selected={form.activities.includes(a)}
                  onClick={() => setForm({ ...form, activities: form.activities.includes(a) ? form.activities.filter((x) => x !== a) : [...form.activities, a] })}
                >
                  {a}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Button type="submit" className="w-full" disabled={busy || !form.destination.trim()}>
            {busy ? "Préparation…" : "Préparer ma valise"}
          </Button>
        </form>
      </BottomSheet>
    </>
  );
}
