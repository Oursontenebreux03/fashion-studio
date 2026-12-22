"use client";

import { CloudOff } from "lucide-react";
import type { ReactNode } from "react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { tr } from "@/lib/i18n";

/** En-tête de page : sur-titre, grand titre éditorial, action, indicateur hors ligne. */
export function PageHeader({ eyebrow, title, action }: { eyebrow?: string; title: ReactNode; action?: ReactNode }) {
  const online = useOnlineStatus();
  return (
    <header className="px-5 pt-[calc(1.25rem+var(--safe-top))] pb-4">
      <div className="flex min-h-7 items-center justify-between gap-2">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : <span />}
        {!online && (
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-sand px-2.5 py-1 text-[11px] text-mocha"
            title={tr("Aucune connexion — toutes les fonctions locales restent disponibles")}
          >
            <CloudOff className="size-3.5" strokeWidth={1.7} />
            {tr("Hors ligne")}
          </span>
        )}
      </div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <h1 className="font-display text-[2.4rem] leading-[1.02]">{title}</h1>
        {action}
      </div>
    </header>
  );
}
