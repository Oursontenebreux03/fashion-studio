"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SLOT_NAMES, SLOT_ORDER, type Proposal } from "../generator/engine";
import { LookCollage } from "./LookCollage";
import { tr } from "@/lib/i18n";

/** Carte d'une proposition de tenue : mosaïque, pièces, raisons, actions. */
export function ProposalCard({ title, proposal, actions }: { title: string; proposal: Proposal; actions?: ReactNode }) {
  const pieces = SLOT_ORDER.filter((s) => proposal.look[s]).map((s) => ({ ...proposal.look[s]!, slot: s }));
  return (
    <Card className="p-3" data-testid="proposal-card">
      <div className="flex gap-4">
        <LookCollage pieces={pieces} className="w-32 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow !text-[10px]">{title}</p>
          <ul className="mt-1 space-y-0.5 text-[12.5px]">
            {pieces.map((p) => (
              <li key={p.id} className="truncate">
                <span className="text-muted">{tr(SLOT_NAMES[p.slot])} · </span>
                {p.name}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {proposal.reasons.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[12px] text-mocha">
          {proposal.reasons.slice(0, 3).map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-1.5 size-1 shrink-0 rounded-full bg-blush-deep" />
              {r}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ButtonLink href={`/generateur/?tenue=${pieces.map((p) => p.id).join(",")}`} size="sm" variant="secondary">
          {tr("Ajuster")}{" "}<ArrowRight className="size-3.5" />
        </ButtonLink>
        {actions}
      </div>
    </Card>
  );
}
