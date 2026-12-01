import type { ReactNode } from "react";

/**
 * Apparition douce du contenu d'une page.
 * Animation en CSS pur : le contenu reste visible même si le JavaScript
 * n'est pas (encore) chargé — jamais de page blanche.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <main className="page-in mx-auto w-full max-w-lg pb-[calc(var(--nav-height)+var(--safe-bottom)+24px)]">
      {children}
    </main>
  );
}
