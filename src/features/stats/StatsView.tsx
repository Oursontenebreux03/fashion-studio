"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChartPie, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { ButtonLink } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { getColor } from "@/lib/colors";
import { getDB, type WardrobeItem } from "@/lib/db";
import { cn } from "@/lib/utils";
import { ColorDot } from "../wardrobe/ColorPicker";
import { seasonLabel } from "../wardrobe/vocabulary";
import { computeStats } from "./compute";
import { locale, tr } from "@/lib/i18n";

const euro = (n: number) => n.toLocaleString(locale(), { style: "currency", currency: "EUR", maximumFractionDigits: n < 10 ? 2 : 0 });
const dateFr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });

/** Statistiques du dressing, calculées sur le téléphone. */
export function StatsView() {
  const stats = useLiveQuery(async () => {
    const db = getDB();
    const [items, categories, wearLog, outfits] = await Promise.all([db.items.toArray(), db.categories.orderBy("order").toArray(), db.wearLog.toArray(), db.outfits.count()]);
    return computeStats(items, categories, wearLog, outfits, new Date());
  });
  const [growthSel, setGrowthSel] = useState<number | null>(null);

  if (stats && stats.total === 0) {
    return (
      <>
        <SubHeader backHref="/" backLabel={tr("Accueil")} title={tr("Statistiques")} />
        <EmptyState
          icon={<ChartPie className="size-7" strokeWidth={1.4} />}
          title={tr("Pas encore de statistiques")}
          action={
            <ButtonLink href="/dressing/nouveau/" icon={<Plus className="size-4" />}>
              {tr("Ajouter un vêtement")}
            </ButtonLink>
          }
        >
          {tr("Les statistiques apparaîtront dès que votre dressing contiendra des pièces.")}
        </EmptyState>
      </>
    );
  }

  const maxCat = Math.max(1, ...(stats?.byCategory.map((c) => c.count) ?? [1]));
  const maxColor = Math.max(1, ...(stats?.byColor.map((c) => c.count) ?? [1]));
  const maxSeason = Math.max(1, ...(stats?.bySeason.map((c) => c.count) ?? [1]));
  const maxGrowth = Math.max(1, ...(stats?.growth.map((g) => g.count) ?? [1]));
  const sel = growthSel ?? (stats ? stats.growth.length - 1 : 0);

  return (
    <>
      <SubHeader backHref="/" backLabel={tr("Accueil")} title={tr("Statistiques")} />
      <main className="page-in mx-auto max-w-lg space-y-8 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {stats && (
          <>
            {/* Chiffres clés */}
            <div className="grid grid-cols-2 gap-3" data-testid="stat-tiles">
              <Tile value={String(stats.total)} label={tr("Pièces")} />
              <Tile value={String(stats.outfits)} label={tr("Tenues enregistrées")} />
              <Tile value={String(stats.wearsThisMonth)} label={tr("Jours habillés ce mois-ci")} />
              <Tile value={stats.pricedCount ? euro(stats.totalValue) : "—"} label={stats.pricedCount ? tr("Valeur ({0} prix saisis)", stats.pricedCount) : tr("Valeur : aucun prix saisi")} />
            </div>

            {/* Catégories */}
            <section>
              <SectionTitle eyebrow={tr("Répartition")} title={tr("Par catégorie")} />
              <Card className="space-y-2.5 p-4" data-testid="stat-categories">
                {stats.byCategory.map((c) => (
                  <BarRow key={c.id} label={tr(c.name)} value={c.count} ratio={c.count / maxCat} suffix={`${Math.round((c.count / stats.total) * 100)} %`} />
                ))}
              </Card>
            </section>

            {/* Couleurs */}
            <section>
              <SectionTitle eyebrow={tr("Palette")} title={tr("Couleurs dominantes")} />
              <Card className="space-y-2.5 p-4" data-testid="stat-colors">
                {stats.byColor.slice(0, 8).map((c) => (
                  <BarRow
                    key={c.id}
                    label={tr(getColor(c.id)?.name) ?? c.id}
                    dot={c.id}
                    value={c.count}
                    ratio={c.count / maxColor}
                    suffix={`${Math.round((c.count / stats.total) * 100)} %`}
                  />
                ))}
              </Card>
            </section>

            {/* Saisons */}
            <section>
              <SectionTitle eyebrow={tr("Couverture")} title={tr("Par saison")} />
              <Card className="space-y-2.5 p-4">
                {stats.bySeason.map((s) => (
                  <BarRow key={s.id} label={tr(seasonLabel(s.id))} value={s.count} ratio={s.count / maxSeason} />
                ))}
                <p className="pt-1 text-[11px] text-muted">{tr("Une pièce « toutes saisons » compte dans chaque saison ; les pièces sans saison ne sont pas comptées.")}</p>
              </Card>
            </section>

            {/* Utilisation */}
            <section>
              <SectionTitle eyebrow={tr("Utilisation")} title={tr("Portées & oubliées")} />
              <Card className="divide-y divide-line text-sm">
                <ItemList title={tr("Les plus portées")} items={stats.mostWorn} right={(i) => `${i.wearCount}×`} empty={tr("Aucune pièce notée comme portée.")} testId="stat-most-worn" />
                <ItemList
                  title={tr("Jamais portées ({0})", stats.neverWorn.length)}
                  items={stats.neverWorn.slice(0, 5)}
                  right={(i) => tr("ajoutée le {0}", dateFr(i.createdAt.slice(0, 10)))}
                  empty={tr("Toutes vos pièces ont déjà été portées.")}
                  testId="stat-never-worn"
                />
                <ItemList title={tr("Pas portées depuis longtemps")} items={stats.longestUnworn} right={(i) => dateFr(i.lastWornAt!)} empty="—" />
              </Card>
            </section>

            {/* Coût par utilisation */}
            <section>
              <SectionTitle eyebrow={tr("Rentabilité")} title={tr("Coût par utilisation")} />
              {stats.costPerWear.length ? (
                <Card className="p-4 text-sm" data-testid="stat-cpw">
                  {stats.averageCostPerWear !== null && (
                    <p className="mb-3 text-muted">
                      {tr("En moyenne")}{" "}<b className="text-ink">{euro(stats.averageCostPerWear)}</b>{" "}{tr("par port, pour les pièces avec un prix.")}
                    </p>
                  )}
                  <ul className="space-y-1.5">
                    {stats.costPerWear.slice(0, 8).map(({ item, cost }) => (
                      <li key={item.id} className="flex justify-between gap-3">
                        <Link href={`/dressing/article/?id=${item.id}`} className="truncate">
                          {item.name}
                        </Link>
                        <span className={cn("shrink-0 tabular-nums", cost === null && "text-muted")}>
                          {cost === null ? tr("{0} · jamais portée", euro(item.price!)) : tr("{0} / port", euro(cost))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : (
                <Card className="p-4 text-sm text-muted">{tr("Indiquez le prix d'achat de vos pièces (fiche → Modifier) pour suivre leur coût par utilisation.")}</Card>
              )}
            </section>

            {/* Évolution */}
            <section>
              <SectionTitle eyebrow="12 derniers mois" title={tr("Évolution du dressing")} />
              <Card className="p-4" data-testid="stat-growth">
                <p className="text-sm">
                  <span className="capitalize">{monthLabel(stats.growth[sel].month, true)}</span> :{" "}
                  <b>
                    {tr("{0} pièce{1}", stats.growth[sel].count, stats.growth[sel].count > 1 ? "s" : "")}
                  </b>
                  {stats.growth[sel].added > 0 && <span className="text-muted">{" "}{tr("(+{0} ce mois-là)", stats.growth[sel].added)}</span>}
                </p>
                <div className="mt-3 flex h-32 items-end gap-[2px]" role="list" aria-label={tr("Nombre de pièces par mois")}>
                  {stats.growth.map((g, i) => (
                    <button
                      key={g.month}
                      type="button"
                      role="listitem"
                      aria-label={tr("{0} : {1} pièces", monthLabel(g.month, true), g.count)}
                      title={tr("{0} : {1} pièces", monthLabel(g.month, true), g.count)}
                      onClick={() => setGrowthSel(i)}
                      onMouseEnter={() => setGrowthSel(i)}
                      className="group flex h-full flex-1 items-end"
                    >
                      <span
                        className={cn("block w-full rounded-t-[4px] transition-colors", i === sel ? "bg-ink" : "bg-mocha/60 group-hover:bg-mocha")}
                        style={{ height: `${Math.max(g.count ? 4 : 1, (g.count / maxGrowth) * 100)}%` }}
                      />
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-[10.5px] text-muted">
                  <span className="capitalize">{monthLabel(stats.growth[0].month)}</span>
                  <span className="capitalize">{monthLabel(stats.growth[stats.growth.length - 1].month)}</span>
                </div>
              </Card>
            </section>

            <p className="text-center text-[11px] text-muted">{tr("Statistiques calculées sur ce téléphone, sans connexion.")}</p>
          </>
        )}
      </main>
    </>
  );
}

function monthLabel(key: string, long = false) {
  return new Date(`${key}-15T12:00:00`).toLocaleDateString(locale(), long ? { month: "long", year: "numeric" } : { month: "short", year: "2-digit" });
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <Card className="p-4">
      <p className="font-display text-[2rem] leading-none">{value}</p>
      <p className="mt-1.5 text-[11.5px] leading-snug text-muted">{label}</p>
    </Card>
  );
}

function BarRow({ label, value, ratio, suffix, dot }: { label: string; value: number; ratio: number; suffix?: string; dot?: string }) {
  return (
    <div className="flex items-center gap-3 text-[13px]" title={`${label} : ${value}`}>
      <span className="flex w-32 shrink-0 items-center gap-1.5 truncate">
        {dot && <ColorDot id={dot} />}
        {label}
      </span>
      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-sand/60">
        <span className="block h-full rounded-full bg-mocha" style={{ width: `${Math.max(value ? 4 : 0, Math.round(ratio * 100))}%` }} />
      </span>
      <span className="w-14 shrink-0 text-right tabular-nums text-muted">
        {value}
        {suffix && <span className="ml-1 text-[11px]">· {suffix}</span>}
      </span>
    </div>
  );
}

function ItemList({ title, items, right, empty, testId }: { title: string; items: WardrobeItem[]; right: (i: WardrobeItem) => string; empty: string; testId?: string }) {
  return (
    <div className="p-4" data-testid={testId}>
      <p className="eyebrow mb-2">{title}</p>
      {items.length ? (
        <ul className="space-y-1.5">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <Link href={`/dressing/article/?id=${i.id}`} className="truncate">
                {i.name}
              </Link>
              <span className="shrink-0 text-xs text-muted">{right(i)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </div>
  );
}
