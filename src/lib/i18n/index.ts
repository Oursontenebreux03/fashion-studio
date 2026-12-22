/**
 * Langue de l'interface : français (langue source) ou anglais.
 *
 * Les textes restent écrits en français dans le code et servent de clé : `tr("Ajouter")`.
 * Les données enregistrées (types, styles, identifiants…) restent en français : seul leur
 * affichage est traduit, pour que les règles et les sauvegardes restent compatibles.
 * Un texte absent du dictionnaire (saisi par l'utilisatrice) est rendu tel quel.
 */
import { EN } from "./en";

export type Language = "fr" | "en";

export const LANGUAGE_STORAGE_KEY = "fs-lang";

type Param = string | number | boolean | null | undefined;

// Français pendant le pré-rendu et l'hydratation ; la vraie langue est appliquée juste après.
let current: Language = "fr";
const listeners = new Set<() => void>();

export const getLanguage = (): Language => current;
export const isEnglish = (): boolean => current === "en";
/** Format des dates et des nombres. */
export const locale = (): string => (current === "en" ? "en-GB" : "fr-FR");

/** Choix enregistré, sinon langue du téléphone (français si elle est française, anglais sinon). */
export function detectLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === "fr" || saved === "en") return saved;
  } catch {
    // Stockage indisponible : on suit le téléphone.
  }
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

function apply(lang: Language) {
  document.documentElement.lang = lang;
  if (current === lang) return;
  current = lang;
  listeners.forEach((l) => l());
}

export function setLanguage(lang: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Navigation privée : le choix vaut pour cette visite.
  }
  apply(lang);
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  apply(detectLanguage());
  return () => listeners.delete(listener);
}

/**
 * Traduit un texte. `{0}`, `{1}`… sont remplacés par les paramètres.
 * En anglais, `{0|item|items}` choisit le singulier quand le paramètre 0 vaut 1.
 */
export function tr(text: string, ...params: Param[]): string;
export function tr(text: string | undefined, ...params: Param[]): string | undefined;
export function tr(text: string | undefined, ...params: Param[]): string | undefined {
  if (text === undefined) return undefined;
  const pattern = current === "en" && Object.hasOwn(EN, text) ? EN[text] : text;
  if (!params.length) return pattern;
  return pattern.replace(/\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, i: string, one?: string, many?: string) => {
    const v = params[Number(i)];
    if (one !== undefined) return (Number(v) === 1 ? one : many) ?? "";
    return v === null || v === undefined || typeof v === "boolean" ? "" : String(v);
  });
}

/** « a, b et c ». */
export function joinList(parts: string[]): string {
  return parts.join(", ").replace(/, ([^,]*)$/, tr(" et $1"));
}

/** Script exécuté dans <head> : évite d'afficher un instant la page en français à un téléphone anglais. */
export const LANGUAGE_BOOT_SCRIPT = `(function(){try{var l=localStorage.getItem("${LANGUAGE_STORAGE_KEY}");if(l!=="fr"&&l!=="en")l=navigator.language.toLowerCase().indexOf("fr")===0?"fr":"en";if(l==="en"){var d=document.documentElement;d.setAttribute("data-lang-pending","");setTimeout(function(){d.removeAttribute("data-lang-pending")},4000);}}catch(e){}})();`;
