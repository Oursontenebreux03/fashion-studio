/**
 * Calendrier : tenues planifiées par date (stockées localement).
 * Une date planifiée garde la liste de ses pièces, même si la tenue d'origine est supprimée.
 */
import { getDB, type CalendarEntry } from "@/lib/db";
import { uuid } from "@/lib/utils";
import { wearOn } from "../outfits/repository";

export async function planEntry(input: { date: string; itemIds: string[]; outfitId?: string; event?: string }): Promise<string> {
  const now = new Date().toISOString();
  const entry: CalendarEntry = {
    id: uuid(),
    date: input.date,
    outfitId: input.outfitId,
    itemIds: input.itemIds,
    event: input.event?.trim() || undefined,
    worn: false,
    createdAt: now,
    updatedAt: now,
  };
  await getDB().calendar.add(entry);
  return entry.id;
}

export async function updateEntry(id: string, patch: Partial<Pick<CalendarEntry, "event" | "itemIds" | "outfitId" | "date">>): Promise<void> {
  const clean = { ...patch };
  if (clean.event !== undefined) clean.event = clean.event.trim() || undefined;
  await getDB().calendar.update(id, { ...clean, updatedAt: new Date().toISOString() });
}

export async function deleteEntry(id: string): Promise<void> {
  await getDB().calendar.delete(id);
}

/** La tenue planifiée a été portée : historique + compteurs. */
export async function markEntryWorn(entry: CalendarEntry): Promise<void> {
  await wearOn(entry.date, entry.itemIds, entry.outfitId);
  await getDB().calendar.update(entry.id, { worn: true, updatedAt: new Date().toISOString() });
}

/** Dates (AAAA-MM-JJ) d'une semaine du lundi au dimanche. */
export function weekDates(anyDay: Date): string[] {
  const d = new Date(anyDay);
  const day = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return isoDate(x);
  });
}

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseISODate(s: string): Date {
  return new Date(`${s}T12:00:00`);
}
