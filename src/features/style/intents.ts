/**
 * Compréhension des demandes du styliste — par mots-clés, sans IA.
 *
 * Exemples compris :
 *  « Trouve-moi une tenue pour un rendez-vous »      → occasion rendez-vous
 *  « Je veux quelque chose de chic mais confortable » → occasion chic & confortable
 *  « Propose-moi trois tenues avec mes baskets blanches » → 3 tenues autour de la pièce
 *  « Comment porter cette veste ? »                    → conseils + tenues autour d'une veste
 *  « Je ne sais pas quoi mettre aujourd'hui »          → tenues du jour
 * Le résultat dit toujours ce qui a été compris (et rien de plus).
 */
import type { Season } from "@/lib/db";
import { isEnglish } from "@/lib/i18n";
import { requestToFrench } from "@/lib/i18n/understand";

export type IntentKind = "occasion" | "with-item" | "how-to-wear" | "today" | "unknown";

export interface ParsedRequest {
  kind: IntentKind;
  occasionId?: string;
  /** Pièce du dressing reconnue dans la phrase. */
  itemId?: string;
  /** Type de pièce mentionné sans pièce précise (« cette veste ») : à choisir. */
  itemHint?: string;
  season?: Season;
  colors: string[];
  count: number;
}

export interface MatchableItem {
  id: string;
  name: string;
  subcategory?: string;
  primaryColor: string;
}

const base = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Texte simplifié ; en anglais, les mots connus deviennent leurs équivalents français. */
export const norm = (s: string) => (isEnglish() ? requestToFrench(base(s)) : base(s));

const has = (text: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}`).test(text));

const OCCASION_WORDS: Array<[string, string[]]> = [
  ["evening", ["soiree", "gala", "mariage", "cocktail", "fete", "ceremonie", "elegante pour"]],
  ["date", ["rendez-vous", "rendez vous", "rdv", "date", "diner romantique", "romantique", "amoureux"]],
  ["work", ["travail", "bureau", "boulot", "reunion", "entretien", "professionnel", "pro "]],
  ["casual", ["decontract", "detente", "cool", "week-end", "weekend", "casual", "balade", "tranquille"]],
];

/** Couleurs reconnues, avec leurs accords (noire, blanches…). */
const COLOR_WORDS: Array<[string, string[]]> = [
  ["noir", ["noir"]],
  ["blanc", ["blanc"]],
  ["ecru", ["ecru", "creme"]],
  ["beige", ["beige"]],
  ["camel", ["camel"]],
  ["marron", ["marron", "chocolat"]],
  ["gris", ["gris"]],
  ["anthracite", ["anthracite"]],
  ["marine", ["marine"]],
  ["jean", ["denim"]],
  ["bleu-ciel", ["bleu ciel"]],
  ["bleu", ["bleu"]],
  ["vert", ["vert"]],
  ["kaki", ["kaki"]],
  ["rose-poudre", ["rose poudre", "poudre"]],
  ["rose", ["rose"]],
  ["rouge", ["rouge"]],
  ["bordeaux", ["bordeaux"]],
  ["violet", ["violet"]],
  ["jaune", ["jaune"]],
  ["orange", ["orange"]],
  ["dore", ["dore"]],
  ["argent", ["argent"]],
];

const SEASON_WORDS: Array<[Season, string[]]> = [
  ["hiver", ["hiver", "froid", "neige"]],
  ["ete", ["ete", "chaud", "chaleur", "plage", "canicule"]],
  ["printemps", ["printemps"]],
  ["automne", ["automne"]],
];

/** Types de pièces reconnus (« cette veste », « mes baskets »). */
const TYPE_WORDS = [
  "veste",
  "blazer",
  "manteau",
  "trench",
  "jupe",
  "robe",
  "jean",
  "pantalon",
  "short",
  "chemise",
  "pull",
  "gilet",
  "top",
  "t-shirt",
  "baskets",
  "basket",
  "bottes",
  "bottines",
  "escarpins",
  "sandales",
  "sac",
  "pochette",
  "foulard",
  "combinaison",
];

const stem = (w: string) => w.replace(/(es|s|e)$/, "");

/** Cherche la pièce du dressing la mieux désignée par la phrase. */
export function matchItem(text: string, items: MatchableItem[]): MatchableItem | undefined {
  const words = norm(text).split(" ").filter((w) => w.length >= 3);
  const stems = new Set(words.map(stem));
  const colorsInText = detectColors(text);
  let best: { it: MatchableItem; score: number } | undefined;
  let tie = false;
  for (const it of items) {
    const nameStems = norm(it.name)
      .split(" ")
      .filter((w) => w.length >= 3)
      .map(stem);
    let score = nameStems.filter((s) => stems.has(s)).length * 2;
    const sub = it.subcategory ? stem(norm(it.subcategory)) : "";
    if (sub && stems.has(sub) && !nameStems.includes(sub)) score += 2;
    if (colorsInText.includes(it.primaryColor)) score += 1;
    if (score < 2) continue;
    if (!best || score > best.score) {
      best = { it, score };
      tie = false;
    } else if (score === best.score) tie = true;
  }
  // Plusieurs pièces correspondent autant (« cette veste » alors qu'il y en a trois) : on demandera laquelle.
  return tie ? undefined : best?.it;
}

export function detectColors(text: string): string[] {
  let t = ` ${norm(text)} `;
  const found: string[] = [];
  for (const [id, words] of COLOR_WORDS) {
    for (const w of words) {
      const re = new RegExp(`\\s${w}(e|s|es|he|hes)?\\s`);
      if (re.test(t)) {
        found.push(id);
        t = t.replace(re, " ");
        break;
      }
    }
  }
  return found;
}

function detectCount(t: string): number {
  if (/(^|\s)(trois|3)\s/.test(`${t} `)) return 3;
  if (/(^|\s)(deux|2)\s/.test(`${t} `)) return 2;
  if (/(^|\s)(quatre|4)\s/.test(`${t} `)) return 4;
  if (/(une|1) (tenue|idee|look)/.test(t)) return 1;
  // En anglais, l'adjectif précède : « an elegant outfit ».
  if (isEnglish() && /(^|\s)une \S+ (tenue|idee)/.test(t)) return 1;
  return 3;
}

export function parseRequest(text: string, items: MatchableItem[]): ParsedRequest {
  const t = norm(text);
  const result: ParsedRequest = { kind: "unknown", colors: [], count: detectCount(t) };

  for (const [s, words] of SEASON_WORDS) if (has(t, words)) result.season = s;

  // « Comment porter … » / « avec mes … » : demande centrée sur une pièce.
  const howTo = /comment (porter|associer|assortir|mettre)/.test(t);
  const withItem = /(avec|autour d?e?) (mon|ma|mes|le|la|les|ce|cet|cette|ces) /.test(t);
  if (howTo || withItem) {
    const item = matchItem(text, items);
    const hint = TYPE_WORDS.find((w) => new RegExp(`(^|\\s)${w}`).test(t));
    result.kind = howTo ? "how-to-wear" : "with-item";
    if (item) result.itemId = item.id;
    else if (hint) result.itemHint = hint;
    // Les couleurs servent ici à désigner la pièce, pas à colorer la tenue.
    return result;
  }

  result.colors = detectColors(text);

  if (/chic/.test(t) && /confort/.test(t)) {
    result.kind = "occasion";
    result.occasionId = "chic-comfort";
    return result;
  }
  for (const [id, words] of OCCASION_WORDS) {
    if (has(t, words)) {
      result.kind = "occasion";
      result.occasionId = id;
      return result;
    }
  }
  if (/(quoi mettre|sais pas|aujourd hui|ce matin|demain|idee)/.test(t)) {
    result.kind = "today";
    result.occasionId = "today";
    return result;
  }
  if (/(elegant|habille|chic)/.test(t)) {
    result.kind = "occasion";
    result.occasionId = /(elegant|habille)/.test(t) ? "evening" : "chic-comfort";
    return result;
  }
  if (result.colors.length || result.season) {
    result.kind = "today";
    result.occasionId = "today";
  }
  return result;
}

/** Les demandes proposées en un toucher. */
export const SUGGESTED_REQUESTS = [
  "Trouve-moi une tenue pour un rendez-vous",
  "Je veux quelque chose de chic mais confortable",
  "Propose-moi trois tenues avec mes baskets blanches",
  "Comment porter cette veste ?",
  "Je ne sais pas quoi mettre aujourd'hui",
  "Propose-moi une tenue pour le travail",
  "Je veux un look décontracté",
  "Je veux une tenue élégante pour une soirée",
];
