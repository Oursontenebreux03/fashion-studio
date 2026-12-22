/**
 * Mode valise : choisit les vêtements à emporter et compose une tenue par jour,
 * en RÉUTILISANT au maximum les mêmes pièces (valise légère) sans répéter les tenues.
 * Calcul 100 % local, à partir du générateur de tenues.
 */
import type { OutfitSlot, Season } from "@/lib/db";
import { generateOutfits, type EngineItem, type Proposal } from "../generator/engine";
import type { Preferences, WeatherLike } from "../generator/personal";
import { OCCASIONS, type OccasionProfile } from "../style/occasions";
import { tr } from "@/lib/i18n";

export const TRIP_TYPES = ["Loisirs", "Ville", "Plage", "Montagne", "Travail", "Week-end", "Cérémonie"];
export const ACTIVITIES = ["Visites", "Restaurant", "Soirée", "Réunions", "Sport", "Plage", "Randonnée"];

export interface TripInput {
  days: number;
  season: Season;
  tripType?: string;
  activities: string[];
  weather?: WeatherLike | null;
}

/** Occasion du jour n°i : on alterne selon les activités prévues. */
export function occasionsForTrip(input: TripInput): Array<OccasionProfile | null> {
  const rotation: Array<OccasionProfile | null> = [];
  const a = new Set(input.activities);
  if (input.tripType === "Travail" || a.has("Réunions")) rotation.push(OCCASIONS.work);
  if (input.tripType === "Cérémonie" || a.has("Soirée")) rotation.push(OCCASIONS.evening);
  if (a.has("Restaurant")) rotation.push(OCCASIONS.date);
  rotation.push(OCCASIONS.casual);
  if (input.tripType !== "Travail") rotation.push(null); // journée libre, sans contrainte
  const days = Math.max(1, Math.min(21, input.days));
  // Les occasions particulières (soirée, travail) n'occupent pas tous les jours.
  const out: Array<OccasionProfile | null> = [];
  for (let i = 0; i < days; i++) out.push(rotation[i % rotation.length]);
  return out;
}

export interface PackingPlan {
  looks: Array<{ label: string; proposal: Proposal }>;
  itemIds: string[];
}

export function planSuitcase(items: EngineItem[], input: TripInput, preferences?: Preferences, rng: () => number = Math.random): PackingPlan {
  const occasions = occasionsForTrip(input);
  const packed = new Map<string, number>();
  const signatures = new Set<string>();
  const looks: PackingPlan["looks"] = [];

  occasions.forEach((occasion, i) => {
    // Bonus pour les pièces déjà dans la valise : on les réutilise plutôt que d'en ajouter.
    const itemScore = new Map(preferences?.itemScore ?? []);
    for (const [id, n] of packed) itemScore.set(id, (itemScore.get(id) ?? 0) + 6 + n);
    const prefs: Preferences = preferences
      ? { ...preferences, itemScore }
      : {
          favoriteColors: new Set(),
          avoidedColors: new Set(),
          favoriteStyles: new Set(),
          avoidedStyles: new Set(),
          comfortFirst: false,
          colorScore: new Map(),
          styleScore: new Map(),
          itemScore,
          pairScore: new Map(),
        };
    const [p] = generateOutfits({
      items,
      season: input.season,
      occasion,
      weather: input.weather ?? null,
      preferences: prefs,
      recentSignatures: signatures,
      optional: { accessory: "off" },
      rng,
    });
    if (!p) return;
    signatures.add(p.signature);
    for (const it of Object.values(p.look)) packed.set(it!.id, (packed.get(it!.id) ?? 0) + 1);
    looks.push({ label: tr("Jour {0}{1}", i + 1, occasion && occasion.id !== "today" ? ` · ${tr(occasion.label)}` : ""), proposal: p });
  });

  return { looks, itemIds: [...packed.keys()] };
}

/** Nombre approximatif de tenues différentes réalisables avec les pièces emportées. */
export function countCombinations(items: Array<{ slot: OutfitSlot }>): number {
  const n = (s: OutfitSlot) => items.filter((i) => i.slot === s).length;
  const bases = n("top") * n("bottom") + n("onepiece");
  const shoes = Math.max(1, n("shoes"));
  const outer = n("outerwear") + 1; // avec ou sans veste
  return n("shoes") === 0 ? 0 : bases * shoes * outer;
}

/** Affaires conseillées en plus des vêtements, selon la durée et le type de séjour. */
export function defaultExtras(days: number, tripType?: string, activities: string[] = []): Array<{ label: string; packed: boolean }> {
  const n = Math.min(days + 1, 8);
  const list = [
    tr("Sous-vêtements ({0})", n),
    tr("Chaussettes ({0})", n),
    tr("Pyjama"),
    tr("Trousse de toilette"),
    tr("Chargeur de téléphone"),
    tr("Papiers d'identité"),
    tr("Médicaments habituels"),
  ];
  if (tripType === "Plage" || activities.includes("Plage")) list.push(tr("Maillot de bain"), tr("Crème solaire"), tr("Lunettes de soleil"));
  if (tripType === "Montagne" || activities.includes("Randonnée")) list.push(tr("Chaussures de marche"), tr("Gourde"));
  if (activities.includes("Sport")) list.push(tr("Tenue de sport"));
  return list.map((label) => ({ label, packed: false }));
}
