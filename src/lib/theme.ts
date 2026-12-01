/**
 * Thème clair / sombre.
 *
 * Le choix est enregistré dans la base locale (il fait donc partie des sauvegardes)
 * et recopié dans localStorage : un petit script dans <head> l'applique avant
 * l'affichage, pour éviter tout « flash » blanc au démarrage.
 */
export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "fs-theme";

const THEME_COLORS = { light: "#f6f0e7", dark: "#16120f" } as const;

/** Script exécuté dans <head> avant le rendu (doit rester autonome). */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t);}}catch(e){}})();`;

export function applyTheme(pref: ThemePreference): void {
  const root = document.documentElement;
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);

  try {
    if (pref === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Navigation privée : le thème sera réappliqué au prochain démarrage depuis la base.
  }

  // Couleur de la barre d'état / du navigateur.
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((meta) => {
    if (pref === "system") {
      const media = meta.getAttribute("media") ?? "";
      meta.content = media.includes("dark") ? THEME_COLORS.dark : THEME_COLORS.light;
    } else {
      meta.content = THEME_COLORS[pref];
    }
  });
}

export { THEME_COLORS };
