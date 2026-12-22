"use client";

import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { tr } from "@/lib/i18n";

/**
 * Rubrique pas encore développée : on le dit clairement, avec la phase
 * prévue et la liste de ce qui arrivera. Aucun faux bouton.
 */
export function ComingSoon({ icon, phase, intro, features }: { icon: ReactNode; phase: number; intro: string; features: string[] }) {
  return (
    <div className="px-5">
      <Card className="overflow-hidden">
        <div className="flex items-center gap-4 border-b border-line bg-sand/40 px-5 py-5">
          <div className="grid size-12 shrink-0 place-items-center rounded-full bg-ivory text-mocha">{icon}</div>
          <div>
            <p className="eyebrow">{tr("En préparation · Phase {0}", phase)}</p>
            <p className="mt-1 text-sm leading-snug text-ink">{intro}</p>
          </div>
        </div>
        <ul className="divide-y divide-line px-5">
          {features.map((f) => (
            <li key={f} className="flex items-center gap-3 py-3 text-sm text-mocha">
              <span className="size-1.5 shrink-0 rounded-full bg-blush-deep" />
              {f}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
