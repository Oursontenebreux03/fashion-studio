"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Archive, ArrowRight, CalendarDays, ChartPie, CircleUserRound, Search, CloudSun, Dna, Gift, Layers, Lightbulb, Luggage, MessageCircleHeart, Shirt, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { Card, SectionTitle } from "@/components/ui/Card";
import { useClientNow } from "@/hooks/useClientNow";
import { useProfile } from "@/hooks/useProfile";
import { getDB } from "@/lib/db";
import { greeting, todayISODate } from "@/lib/utils";
import { TodaySuggestion } from "./TodaySuggestion";
import { WelcomeSheet } from "./WelcomeSheet";
import { locale, tr } from "@/lib/i18n";

/** Accueil : bienvenue, aperçu du dressing, accès rapides, tenues planifiées. */
export function HomeView() {
  const profile = useProfile();
  const now = useClientNow();
  const [dismissedWelcome, setDismissedWelcome] = useState(false);

  const stats = useLiveQuery(async () => {
    const db = getDB();
    const today = todayISODate();
    const [items, outfits, categories, upcoming] = await Promise.all([
      db.items.count(),
      db.outfits.count(),
      db.categories.count(),
      db.calendar.where("date").aboveOrEqual(today).limit(3).sortBy("date"),
    ]);
    // Rappel de sauvegarde : aucune sauvegarde, ou la dernière date de plus de 14 jours.
    const last = (await db.settings.get("lastBackup"))?.value as { at: string } | undefined;
    const backupDue = items > 0 && (!last || Date.now() - new Date(last.at).getTime() > 14 * 86_400_000);
    return { items, outfits, categories, upcoming, backupDue, hasBackup: Boolean(last) };
  });

  const name = profile?.firstName?.trim();
  const showWelcome = profile !== undefined && profile !== null && !profile.onboarded && !dismissedWelcome;

  return (
    <PageTransition>
      <PageHeader
        eyebrow={now?.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" }) ?? " "}
        title={
          <>
            {now ? greeting(now) : tr("Bienvenue")}
            {name ? (
              <>
                , <em className="text-mocha">{name}</em>
              </>
            ) : null}
          </>
        }
        action={
          <Link href="/profil/" aria-label={tr("Profil et sauvegardes")} className="grid size-11 place-items-center rounded-full border border-line bg-ivory text-ink">
            <CircleUserRound className="size-5" strokeWidth={1.5} />
          </Link>
        }
      />

      <div className="space-y-8 px-5">
        {/* Suggestion du jour */}
        <TodaySuggestion />

        {stats?.backupDue && (
          <Link
            href="/profil/sauvegarde/"
            className="flex items-center gap-3 rounded-[var(--radius-card)] border border-blush-deep/40 bg-blush/40 px-4 py-3 text-sm"
            data-testid="backup-reminder"
          >
            <Archive className="size-5 shrink-0 text-ink" strokeWidth={1.5} />
            <span className="flex-1">
              <span className="font-medium">{stats.hasBackup ? tr("Pensez à sauvegarder") : tr("Protégez votre dressing")}</span>
              <span className="block text-xs text-muted">
                {stats.hasBackup ? tr("Votre dernière sauvegarde date de plus de deux semaines.") : tr("Aucune sauvegarde pour l'instant : un fichier ZIP suffit.")}
              </span>
            </span>
            <ArrowRight className="size-4 text-mocha" />
          </Link>
        )}

        {/* Accès rapides */}
        <section>
          <SectionTitle eyebrow={tr("Accès rapide")} title={tr("Votre studio")} />
          <div className="grid grid-cols-2 gap-3">
            <QuickLink href="/dressing/" icon={<Shirt strokeWidth={1.4} />} title={tr("Mon dressing")} hint={tr("Vêtements & accessoires")} />
            <QuickLink href="/generateur/" icon={<WandSparkles strokeWidth={1.4} />} title={tr("Générateur")} hint={tr("Composer une tenue")} tone="blush" />
            <QuickLink href="/styliste/" icon={<MessageCircleHeart strokeWidth={1.4} />} title={tr("Styliste")} hint={tr("Une envie, une occasion")} tone="blush" />
            <QuickLink href="/style-dna/" icon={<Dna strokeWidth={1.4} />} title={tr("Style DNA")} hint={tr("Vos goûts, vos tendances")} />
          </div>
        </section>

        {/* Explorer */}
        <section>
          <SectionTitle eyebrow={tr("Explorer")} title={tr("Plus d'idées")} />
          <div className="grid grid-cols-3 gap-2" data-testid="explore">
            <MiniLink href="/recherche/" icon={<Search strokeWidth={1.5} />} label={tr("Rechercher")} />
            <MiniLink href="/valise/" icon={<Luggage strokeWidth={1.5} />} label={tr("Valise")} />
            <MiniLink href="/wishlist/" icon={<Gift strokeWidth={1.5} />} label={tr("Wishlist")} />
            <MiniLink href="/inspirations/" icon={<Lightbulb strokeWidth={1.5} />} label={tr("Inspirations")} />
            <MiniLink href="/meteo/" icon={<CloudSun strokeWidth={1.5} />} label={tr("Météo")} />
            <MiniLink href="/statistiques/" icon={<ChartPie strokeWidth={1.5} />} label={tr("Statistiques")} />
          </div>
        </section>

        {/* Aperçu */}
        <section>
          <SectionTitle
            eyebrow={tr("En un coup d'œil")}
            title={tr("Aperçu")}
            action={
              <Link href="/statistiques/" className="flex items-center gap-1 text-xs font-medium text-mocha">
                {tr("Statistiques")}{" "}<ArrowRight className="size-3.5" />
              </Link>
            }
          />
          <Card className="grid grid-cols-3 divide-x divide-line">
            <Stat value={stats?.items} label={tr("Vêtements")} />
            <Stat value={stats?.outfits} label={tr("Tenues")} />
            <Stat value={stats?.categories} label={tr("Catégories")} />
          </Card>
        </section>

        {/* Prochaines tenues */}
        <section>
          <SectionTitle
            eyebrow={tr("Agenda")}
            title={tr("À venir")}
            action={
              <Link href="/calendrier/" className="flex items-center gap-1 text-xs font-medium text-mocha">
                {tr("Calendrier")}{" "}<ArrowRight className="size-3.5" />
              </Link>
            }
          />
          {stats && stats.upcoming.length > 0 ? (
            <Card className="divide-y divide-line">
              {stats.upcoming.map((e) => (
                <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                  <CalendarDays className="size-5 text-taupe" strokeWidth={1.5} />
                  <div className="text-sm">
                    <p className="font-medium capitalize">
                      {new Date(e.date + "T12:00:00").toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}
                    </p>
                    {e.event && <p className="text-muted">{e.event}</p>}
                  </div>
                </div>
              ))}
            </Card>
          ) : (
            <Card className="flex items-center gap-4 px-4 py-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-full bg-sand/70 text-mocha">
                <Layers className="size-5" strokeWidth={1.5} />
              </div>
              <p className="text-sm leading-snug text-muted">{tr("Aucune tenue planifiée pour le moment.")}</p>
            </Card>
          )}
        </section>
      </div>

      <WelcomeSheet open={showWelcome} onClose={() => setDismissedWelcome(true)} />
    </PageTransition>
  );
}

function QuickLink({
  href,
  icon,
  title,
  hint,
  tone = "sand",
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  hint: string;
  tone?: "sand" | "blush";
}) {
  return (
    <Link href={href} className="group">
      <Card className="flex h-full flex-col justify-between gap-6 p-4 transition-transform group-active:scale-[0.98]">
        <div className={`grid size-11 place-items-center rounded-full ${tone === "blush" ? "bg-blush/70" : "bg-sand/80"} text-ink [&>svg]:size-5`}>
          {icon}
        </div>
        <div>
          <p className="font-display text-xl leading-none">{title}</p>
          <p className="mt-1 text-xs text-muted">{hint}</p>
        </div>
      </Card>
    </Link>
  );
}

function MiniLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-ivory px-1 py-3 text-[11.5px] font-medium transition-transform active:scale-[0.97]">
      <span className="grid size-10 place-items-center rounded-full bg-sand/70 text-mocha [&>svg]:size-5">{icon}</span>
      {label}
    </Link>
  );
}

function Stat({ value, label }: { value: number | undefined; label: string }) {
  return (
    <div className="px-2 py-4 text-center">
      <p className="font-display text-3xl leading-none" data-testid={`stat-${label}`}>
        {value ?? "–"}
      </p>
      <p className="mt-1.5 text-[11px] uppercase tracking-[0.12em] text-muted">{label}</p>
    </div>
  );
}
