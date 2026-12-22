import { getDB, type Season, type Trip } from "@/lib/db";
import { uuid } from "@/lib/utils";
import { fetchForecast, searchCity } from "@/lib/weather";
import type { EngineItem } from "../generator/engine";
import type { Preferences } from "../generator/personal";
import { defaultExtras, planSuitcase } from "./plan";
import { tr } from "@/lib/i18n";

export interface NewTrip {
  destination: string;
  startDate?: string;
  days: number;
  season: Season;
  tripType?: string;
  activities: string[];
}

function computeLooks(trip: Pick<Trip, "days" | "season" | "tripType" | "activities" | "weather">, items: EngineItem[], prefs?: Preferences) {
  const plan = planSuitcase(items, { days: trip.days, season: trip.season ?? "printemps", tripType: trip.tripType, activities: trip.activities, weather: trip.weather }, prefs);
  return {
    itemIds: plan.itemIds,
    looks: plan.looks.map((l) => ({ label: l.label, itemIds: Object.values(l.proposal.look).map((i) => i!.id) })),
  };
}

export async function createTrip(input: NewTrip, items: EngineItem[], prefs?: Preferences): Promise<string> {
  const now = new Date().toISOString();
  const base = { ...input, days: Math.max(1, Math.min(21, Math.round(input.days))) };
  const { itemIds, looks } = computeLooks(base, items, prefs);
  const trip: Trip = {
    id: uuid(),
    destination: input.destination.trim() || tr("Mon voyage"),
    startDate: input.startDate || undefined,
    days: base.days,
    season: input.season,
    tripType: input.tripType,
    activities: input.activities,
    itemIds,
    packedItemIds: [],
    outfitIds: [],
    looks,
    extras: defaultExtras(base.days, input.tripType, input.activities),
    createdAt: now,
    updatedAt: now,
  };
  await getDB().trips.add(trip);
  return trip.id;
}

/** Recalcule la sélection ; les pièces déjà cochées restent cochées si elles sont encore prévues. */
export async function regenerateTrip(trip: Trip, items: EngineItem[], prefs?: Preferences): Promise<void> {
  const { itemIds, looks } = computeLooks(trip, items, prefs);
  await getDB().trips.update(trip.id, {
    itemIds,
    looks,
    packedItemIds: trip.packedItemIds.filter((id) => itemIds.includes(id)),
    updatedAt: new Date().toISOString(),
  });
}

export async function togglePacked(trip: Trip, itemId: string): Promise<void> {
  const packed = trip.packedItemIds.includes(itemId) ? trip.packedItemIds.filter((i) => i !== itemId) : [...trip.packedItemIds, itemId];
  await getDB().trips.update(trip.id, { packedItemIds: packed, updatedAt: new Date().toISOString() });
}

export async function addTripItem(trip: Trip, itemId: string): Promise<void> {
  if (trip.itemIds.includes(itemId)) return;
  await getDB().trips.update(trip.id, { itemIds: [...trip.itemIds, itemId], updatedAt: new Date().toISOString() });
}

/** Retire une pièce de la valise (et des tenues du séjour qui l'utilisaient). */
export async function removeTripItem(trip: Trip, itemId: string): Promise<void> {
  await getDB().trips.update(trip.id, {
    itemIds: trip.itemIds.filter((i) => i !== itemId),
    packedItemIds: trip.packedItemIds.filter((i) => i !== itemId),
    looks: (trip.looks ?? []).filter((l) => !l.itemIds.includes(itemId)),
    updatedAt: new Date().toISOString(),
  });
}

export async function setExtras(trip: Trip, extras: NonNullable<Trip["extras"]>): Promise<void> {
  await getDB().trips.update(trip.id, { extras, updatedAt: new Date().toISOString() });
}

export async function deleteTrip(id: string): Promise<void> {
  await getDB().trips.delete(id);
}

/**
 * Météo de la destination (Open-Meteo, facultatif, nécessite une connexion).
 * Moyenne des jours du séjour présents dans les prévisions (16 jours maximum).
 */
export async function fetchTripWeather(trip: Trip): Promise<Trip["weather"] | null> {
  const [place] = await searchCity(trip.destination);
  if (!place) return null;
  const f = await fetchForecast(place, 16);
  const start = trip.startDate ?? f.daily[0]?.date;
  const days = f.daily.filter((d) => start && d.date >= start).slice(0, trip.days);
  if (!days.length) return null;
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  const weather = {
    tmin: Math.min(...days.map((d) => d.tmin)),
    tmax: avg(days.map((d) => d.tmax)),
    rain: Math.max(...days.map((d) => d.rain)),
    wind: avg(days.map((d) => d.wind)),
    place: place.name,
    fetchedAt: new Date().toISOString(),
  };
  await getDB().trips.update(trip.id, { weather, updatedAt: new Date().toISOString() });
  return weather;
}
