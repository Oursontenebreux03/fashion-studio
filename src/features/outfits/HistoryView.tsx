"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { History, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { getDB, type WearLogEntry } from "@/lib/db";
import { LookCollage } from "./LookCollage";
import { removeWearEntry } from "./repository";
import { useOutfitLibrary } from "./useOutfitLibrary";
import { locale, tr } from "@/lib/i18n";

/** Historique des tenues portées, par mois. */
export function HistoryView() {
  const toast = useToast();
  const lib = useOutfitLibrary();
  const log = useLiveQuery(() => getDB().wearLog.orderBy("date").reverse().toArray());
  const [toRemove, setToRemove] = useState<WearLogEntry | null>(null);

  const groups = new Map<string, WearLogEntry[]>();
  for (const e of log ?? []) {
    const key = e.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }

  return (
    <>
      <SubHeader backHref="/tenues/" backLabel={tr("Tenues")} title={tr("Historique")} />
      <main className="page-in mx-auto max-w-lg px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {log && log.length === 0 ? (
          <EmptyState
            icon={<History className="size-7" strokeWidth={1.4} />}
            title={tr("Aucune tenue portée")}
            action={<ButtonLink href="/generateur/">{tr("Composer une tenue")}</ButtonLink>}
          >
            {tr("Touchez « Je la porte » sur une tenue, ou « Porté aujourd'hui » sur un vêtement : elle apparaîtra ici.")}
          </EmptyState>
        ) : (
          <div className="space-y-8" data-testid="history">
            {[...groups.entries()].map(([month, entries]) => (
              <section key={month}>
                <h2 className="font-display mb-3 text-2xl capitalize">
                  {new Date(`${month}-15T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" })}
                  <span className="ml-2 font-sans text-xs text-muted">
                    {tr("{0} tenue{1}", entries.length, entries.length > 1 ? "s" : "")}
                  </span>
                </h2>
                <div className="space-y-3">
                  {entries.map((e) => {
                    const pieces = lib?.piecesOf(e.itemIds) ?? [];
                    const outfit = e.outfitId ? lib?.byId.get(e.outfitId)?.outfit : undefined;
                    return (
                      <Card key={e.id} className="flex items-center gap-3 p-2.5" data-testid="history-entry">
                        <LookCollage pieces={pieces} className="w-20 shrink-0 rounded-xl" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium capitalize text-mocha">
                            {new Date(`${e.date}T12:00:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}
                          </p>
                          {outfit ? (
                            <Link href={`/tenues/detail/?id=${outfit.id}`} className="block truncate text-sm font-medium">
                              {outfit.name}
                            </Link>
                          ) : (
                            <p className="truncate text-sm font-medium">{pieces.length === 1 ? pieces[0].name : tr("{0} pièces", pieces.length)}</p>
                          )}
                          <p className="truncate text-[11.5px] text-muted">{pieces.map((p) => p.name).join(" · ")}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={tr("Retirer de l'historique")}
                          onClick={() => setToRemove(e)}
                          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sand"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <ConfirmSheet
        open={toRemove !== null}
        title={tr("Retirer de l'historique ?")}
        confirmLabel={tr("Retirer")}
        onCancel={() => setToRemove(null)}
        onConfirm={async () => {
          if (toRemove) await removeWearEntry(toRemove.id);
          setToRemove(null);
          toast.show(tr("Retiré de l'historique. Les compteurs ont été recalculés."));
        }}
      >
        {tr("Utile en cas d'erreur : les compteurs « porté » et les dates de dernière utilisation des pièces seront recalculés.")}
      </ConfirmSheet>
    </>
  );
}
