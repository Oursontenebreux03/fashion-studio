"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { tr } from "@/lib/i18n";

/** En-tête des sous-pages : retour, titre court, action à droite. */
export function SubHeader({ backHref, backLabel = tr("Retour"), title, action }: { backHref: string; backLabel?: string; title?: string; action?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-cream/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-lg items-center gap-2 px-3 pt-[var(--safe-top)] box-content">
        <Link href={backHref} className="flex h-10 items-center gap-0.5 rounded-full pr-3 pl-1 text-sm font-medium text-mocha" aria-label={backLabel}>
          <ChevronLeft className="size-5" strokeWidth={1.8} />
          {backLabel}
        </Link>
        <p className="min-w-0 flex-1 truncate text-center font-display text-xl">{title}</p>
        <div className="flex min-w-16 justify-end">{action}</div>
      </div>
    </header>
  );
}
