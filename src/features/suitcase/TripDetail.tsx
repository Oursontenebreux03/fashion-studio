"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Check, CloudSun, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { getDB } from "@/lib/db";
import { cn } from "@/lib/utils";
import { SLOT_NAMES, SLOT_ORDER } from "../generator/engine";
import { ItemPickerSheet } from "../generator/ItemPickerSheet";
import { useEngineItems } from "../generator/useEngineItems";
import { LookCollage } from "../outfits/LookCollage";
import { PieceImage } from "../outfits/PieceImage";
import { useStyleDNA } from "../style/useStyleDNA";
import { seasonLabel } from "../wardrobe/vocabulary";
import { countCombinations } from "./plan";
import { addTripItem, deleteTrip, fetchTripWeather, regenerateTrip, removeTripItem, setExtras, togglePacked } from "./repository";

/** Une valise : liste à cocher, autres affaires, tenues du séjour. */
export function TripDetail({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const online = useOnlineStatus();
  const trip = useLiveQuery(async () => (await getDB().trips.get(id)) ?? null, [id]);
  const engine = useEngineItems();
  const dna = useStyleDNA();
  const [newExtra, setNewExtra] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (trip === null) {
    return (
      <>
        <SubHeader backHref="/valise/" backLabel="Valises" />
        <p className="px-6 py-16 text-center text-muted">Cette valise n&apos;existe plus.</p>
      </>
    );
  }

  const pieces = trip && engine ? trip.itemIds.map((i) => engine.byId.get(i)).filter((x): x is NonNullable<typeof x> => Boolean(x)) : [];
  const bySlot = SLOT_ORDER.map((s) => ({ slot: s, items: pieces.filter((p) => p.slot === s) })).filter((g) => g.items.length);
  const packedCount = trip ? trip.packedItemIds.filter((i) => trip.itemIds.includes(i)).length : 0;
  const extras = trip?.extras ?? [];
  const extrasPacked = extras.filter((e) => e.packed).length;

  return (
    <>
      <SubHeader backHref="/valise/" backLabel="Valises" title={trip?.destination} />
      {trip && (
        <main className="page-in mx-auto max-w-lg space-y-7 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
          <div>
            <p className="eyebrow">
              {trip.days} jour{trip.days > 1 ? "s" : ""}
              {trip.startDate ? ` · dès le ${new Date(`${trip.startDate}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}` : ""}
              {trip.season ? ` · ${seasonLabel(trip.season)}` : ""}
            </p>
            <h1 className="font-display mt-1 text-[2.1rem] leading-tight" data-testid="trip-name">
              {trip.destination}
            </h1>
            <p className="mt-1 text-sm text-muted">{[trip.tripType, ...trip.activities].filter(Boolean).join(" · ")}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center" data-testid="trip-summary">
            <Mini value={`${packedCount}/${trip.itemIds.length}`} label="pièces prêtes" />
            <Mini value={String(trip.looks?.length ?? 0)} label="tenues" />
            <Mini value={`≈ ${countCombinations(pieces)}`} label="combinaisons" />
          </div>

          {/* Météo de la destination (facultative) */}
          <Card className="flex items-center gap-3 p-3 text-sm">
            <CloudSun className="size-5 shrink-0 text-mocha" strokeWidth={1.5} />
            <p className="flex-1" data-testid="trip-weather">
              {trip.weather
                ? `${trip.weather.place.split(",")[0]} : ${trip.weather.tmin}° à ${trip.weather.tmax}°${trip.weather.rain >= 50 ? `, pluie possible (${trip.weather.rain} %)` : ""}`
                : "Météo de la destination non consultée."}
            </p>
            <Button
              size="sm"
              variant="secondary"
              disabled={!online || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const w = await fetchTripWeather(trip);
                  if (!w) toast.show("Prévisions indisponibles pour ces dates (16 jours maximum).");
                  else if (engine) {
                    await regenerateTrip({ ...trip, weather: w }, engine.items, dna?.preferences);
                    toast.show("Valise ajustée à la météo.");
                  }
                } catch {
                  toast.show("Météo indisponible pour le moment.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {trip.weather ? "Actualiser" : "Consulter"}
            </Button>
          </Card>

          {/* Liste des vêtements */}
          <section>
            <SectionTitle
              eyebrow="À emporter"
              title="Vêtements"
              action={
                <button type="button" onClick={() => setPickerOpen(true)} className="flex items-center gap-1 text-xs font-medium text-mocha">
                  <Plus className="size-3.5" /> Ajouter
                </button>
              }
            />
            <Card className="divide-y divide-line" data-testid="packing-list">
              {bySlot.map((g) => (
                <div key={g.slot} className="px-3 py-2">
                  <p className="eyebrow px-1 py-1 !text-[10px]">{SLOT_NAMES[g.slot]}</p>
                  {g.items.map((it) => {
                    const done = trip.packedItemIds.includes(it.id);
                    return (
                      <div key={it.id} className="flex items-center gap-3 py-1.5">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={`${it.name} dans la valise`}
                          onClick={() => togglePacked(trip, it.id)}
                          className={cn("grid size-6 shrink-0 place-items-center rounded-md border", done ? "border-ink bg-ink text-ivory" : "border-linen")}
                        >
                          {done && <Check className="size-4" />}
                        </button>
                        <PieceImage thumbId={it.imageThumbId} cutout={Boolean(it.imageCutoutId)} className="size-10 shrink-0 rounded-lg" padding="p-1" />
                        <span className={cn("flex-1 truncate text-sm", done && "text-muted line-through")}>{it.name}</span>
                        <button type="button" aria-label={`Retirer ${it.name} de la valise`} onClick={() => removeTripItem(trip, it.id)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-sand">
                          <X className="size-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
              {bySlot.length === 0 && <p className="p-4 text-sm text-muted">Aucune pièce sélectionnée.</p>}
            </Card>
          </section>

          {/* Autres affaires */}
          <section>
            <SectionTitle eyebrow={`${extrasPacked}/${extras.length}`} title="Autres affaires" />
            <Card className="divide-y divide-line">
              {extras.map((e, i) => (
                <div key={`${e.label}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={e.packed}
                    aria-label={e.label}
                    onClick={() => setExtras(trip, extras.map((x, j) => (j === i ? { ...x, packed: !x.packed } : x)))}
                    className={cn("grid size-6 shrink-0 place-items-center rounded-md border", e.packed ? "border-ink bg-ink text-ivory" : "border-linen")}
                  >
                    {e.packed && <Check className="size-4" />}
                  </button>
                  <span className={cn("flex-1 text-sm", e.packed && "text-muted line-through")}>{e.label}</span>
                  <button type="button" aria-label={`Retirer ${e.label}`} onClick={() => setExtras(trip, extras.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-full text-muted hover:bg-sand">
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              <form
                className="flex gap-2 p-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newExtra.trim()) return;
                  await setExtras(trip, [...extras, { label: newExtra.trim(), packed: false }]);
                  setNewExtra("");
                }}
              >
                <TextInput aria-label="Autre affaire" value={newExtra} onChange={(e) => setNewExtra(e.target.value)} placeholder="Ajouter (parapluie, livre…)" className="h-10" maxLength={50} />
                <Button type="submit" size="sm" aria-label="Ajouter l'affaire" icon={<Plus className="size-4" />} />
              </form>
            </Card>
          </section>

          {/* Tenues du séjour */}
          <section>
            <SectionTitle eyebrow="Une par jour" title="Tenues du séjour" />
            <div className="grid grid-cols-2 gap-3" data-testid="trip-looks">
              {(trip.looks ?? []).map((l) => {
                const lp = l.itemIds.map((i) => engine?.byId.get(i)).filter((x): x is NonNullable<typeof x> => Boolean(x));
                return (
                  <div key={l.label}>
                    <LookCollage pieces={lp} />
                    <p className="mt-1 truncate text-xs font-medium">{l.label}</p>
                    <p className="truncate text-[11px] text-muted">{lp.map((p) => p.name).join(" · ")}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="space-y-2">
            <Button
              variant="secondary"
              className="w-full"
              icon={<RefreshCw className="size-4" />}
              disabled={!engine}
              onClick={async () => {
                if (!engine) return;
                await regenerateTrip(trip, engine.items, dna?.preferences);
                toast.show("Nouvelle sélection proposée.");
              }}
            >
              Proposer une autre sélection
            </Button>
            <Button variant="ghost" className="w-full text-danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
              Supprimer cette valise
            </Button>
          </div>
        </main>
      )}

      <ItemPickerSheet
        open={pickerOpen}
        items={engine?.items.filter((i) => !trip?.itemIds.includes(i.id)) ?? []}
        onClose={() => setPickerOpen(false)}
        onPick={async (it) => {
          if (trip) await addTripItem(trip, it.id);
          setPickerOpen(false);
        }}
      />

      <ConfirmSheet
        open={confirmDelete}
        title="Supprimer cette valise ?"
        confirmLabel="Supprimer"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteTrip(id);
          setConfirmDelete(false);
          router.replace("/valise/");
        }}
      >
        La liste et les tenues de ce séjour seront supprimées. Vos vêtements ne sont pas touchés.
      </ConfirmSheet>
    </>
  );
}

function Mini({ value, label }: { value: string; label: string }) {
  return (
    <Card className="px-2 py-3">
      <p className="font-display text-2xl leading-none">{value}</p>
      <p className="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-muted">{label}</p>
    </Card>
  );
}
