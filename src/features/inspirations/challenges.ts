/**
 * Défis de style : propositions ludiques pour porter autrement ses vêtements
 * et redécouvrir les pièces oubliées. Suivi automatique à partir de l'historique
 * des tenues portées — tout reste sur le téléphone.
 */
import { getSetting, setSetting, type WearLogEntry } from "@/lib/db";
import { todayISODate, uuid } from "@/lib/utils";
import type { EngineItem } from "../generator/engine";
import { colorName, NEUTRALS } from "../generator/rules";
import { tr } from "@/lib/i18n";

export type ChallengeType = "forgotten" | "three-ways" | "five-looks" | "new-color" | "new-combos";

export interface ActiveChallenge {
  id: string;
  type: ChallengeType;
  itemId?: string;
  color?: string;
  /** Date de début (AAAA-MM-JJ). */
  startedAt: string;
  target: number;
}

export interface ChallengesState {
  active: ActiveChallenge[];
  completed: Array<{ id: string; type: ChallengeType; title: string; completedAt: string }>;
}

const KEY = "challenges";

export async function loadChallenges(): Promise<ChallengesState> {
  return (await getSetting<ChallengesState>(KEY)) ?? { active: [], completed: [] };
}
async function save(s: ChallengesState) {
  await setSetting(KEY, s);
}

export const CHALLENGE_INFO: Record<ChallengeType, { title: string; pitch: string }> = {
  forgotten: { title: "La pièce oubliée", pitch: "Portez une pièce délaissée depuis longtemps." },
  "three-ways": { title: "Une pièce, trois façons", pitch: "Portez la même pièce dans trois tenues différentes." },
  "five-looks": { title: "Cinq tenues, cinq styles", pitch: "Portez cinq tenues différentes en une semaine." },
  "new-color": { title: "Osez la couleur", pitch: "Portez une couleur que vous mettez rarement." },
  "new-combos": { title: "Associations inédites", pitch: "Portez trois combinaisons jamais essayées." },
};

/** Paramètres du défi selon le dressing (pièce à remettre en avant, couleur à oser). */
export function prepareChallenge(type: ChallengeType, items: EngineItem[], today: string): ActiveChallenge | null {
  const base = { id: uuid(), type, startedAt: today };
  const usable = items.filter((i) => !i.excluded);
  switch (type) {
    case "forgotten": {
      const pick = [...usable].sort((a, b) => (a.lastWornAt ?? "").localeCompare(b.lastWornAt ?? "") || a.wearCount - b.wearCount)[0];
      return pick ? { ...base, itemId: pick.id, target: 1 } : null;
    }
    case "three-ways": {
      const pick = usable.filter((i) => i.slot === "bottom" || i.slot === "top" || i.slot === "onepiece").sort((a, b) => b.wearCount - a.wearCount)[0];
      return pick ? { ...base, itemId: pick.id, target: 3 } : null;
    }
    case "five-looks":
      return { ...base, target: 5 };
    case "new-color": {
      const counts = new Map<string, number>();
      for (const i of usable) if (!NEUTRALS.has(i.primaryColor) && i.primaryColor !== "multi") counts.set(i.primaryColor, (counts.get(i.primaryColor) ?? 0) + i.wearCount);
      const pick = [...counts.entries()].sort((a, b) => a[1] - b[1])[0];
      return pick ? { ...base, color: pick[0], target: 1 } : null;
    }
    case "new-combos":
      return { ...base, target: 3 };
  }
}

export function describe(c: ActiveChallenge, byId: Map<string, EngineItem>): string {
  const item = c.itemId ? byId.get(c.itemId)?.name : undefined;
  switch (c.type) {
    case "forgotten":
      return tr("Portez « {0} » cette semaine.", item ?? "?");
    case "three-ways":
      return tr("Portez « {0} » dans 3 tenues différentes.", item ?? "?");
    case "five-looks":
      return tr("Portez 5 tenues différentes en 7 jours.");
    case "new-color":
      return tr("Portez une pièce {0}.", colorName(c.color ?? ""));
    case "new-combos":
      return tr("Portez 3 combinaisons que vous n'aviez jamais portées.");
  }
}

const sig = (ids: string[]) => [...ids].sort().join("|");

/** Progression calculée à partir de l'historique (entrées depuis le début du défi). */
export function progressOf(c: ActiveChallenge, log: WearLogEntry[], byId: Map<string, EngineItem>): number {
  const since = log.filter((e) => e.date >= c.startedAt);
  switch (c.type) {
    case "forgotten":
      return since.some((e) => e.itemIds.includes(c.itemId!)) ? 1 : 0;
    case "three-ways":
      return new Set(since.filter((e) => e.itemIds.includes(c.itemId!) && e.itemIds.length > 1).map((e) => sig(e.itemIds))).size;
    case "five-looks": {
      const end = new Date(`${c.startedAt}T12:00:00`);
      end.setDate(end.getDate() + 7);
      const endIso = todayISODate(end);
      return new Set(since.filter((e) => e.date < endIso && e.itemIds.length > 1).map((e) => sig(e.itemIds))).size;
    }
    case "new-color":
      return since.some((e) => e.itemIds.some((id) => byId.get(id)?.primaryColor === c.color)) ? 1 : 0;
    case "new-combos": {
      const before = new Set(log.filter((e) => e.date < c.startedAt).map((e) => sig(e.itemIds)));
      return new Set(since.filter((e) => e.itemIds.length > 1 && !before.has(sig(e.itemIds))).map((e) => sig(e.itemIds))).size;
    }
  }
}

export async function startChallenge(c: ActiveChallenge): Promise<void> {
  const s = await loadChallenges();
  await save({ ...s, active: [...s.active.filter((a) => a.type !== c.type), c] });
}

export async function abandonChallenge(id: string): Promise<void> {
  const s = await loadChallenges();
  await save({ ...s, active: s.active.filter((a) => a.id !== id) });
}

export async function completeChallenge(c: ActiveChallenge): Promise<void> {
  const s = await loadChallenges();
  await save({
    active: s.active.filter((a) => a.id !== c.id),
    completed: [{ id: c.id, type: c.type, title: CHALLENGE_INFO[c.type].title, completedAt: new Date().toISOString() }, ...s.completed].slice(0, 50),
  });
}
