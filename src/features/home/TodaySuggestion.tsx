"use client";

import { ArrowRight, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useClientNow } from "@/hooks/useClientNow";
import { todayISODate } from "@/lib/utils";
import { generateOutfits, hashString, missingForOutfit, seededRng, SLOT_NAMES, SLOT_ORDER } from "../generator/engine";
import { currentSeason } from "../generator/rules";
import { useEngineItems } from "../generator/useEngineItems";
import { LookCollage } from "../outfits/LookCollage";
import { useWeather } from "../weather/useWeather";
import { WeatherIcon } from "../weather/WeatherIcon";
import { joinList, tr } from "@/lib/i18n";

/**
 * Tenue du jour : calculée à partir d'une graine liée à la date, elle reste
 * la même toute la journée (et change le lendemain).
 */
export function TodaySuggestion() {
  const data = useEngineItems();
  const weather = useWeather();
  const w = weather.today;
  const weatherKey = w ? `${w.tmin}|${w.tmax}|${w.rain}|${w.wind}` : "";
  const now = useClientNow();
  const day = now ? todayISODate(now) : null;

  const proposal = useMemo(() => {
    if (!data || !day || !now) return undefined;
    if (missingForOutfit(data.items).length) return null;
    const seed = hashString(`${day}|${data.items.length}`);
    return (
      generateOutfits({
        items: data.items,
        season: currentSeason(now),
        recentSignatures: data.recentSignatures,
        recentItemUse: data.recentItemUse,
        today: day,
        weather: w,
        rng: seededRng(seed),
      })[0] ?? null
    );
    // La tenue ne change pas à chaque minute : seule la date compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, day, weatherKey]);

  const missing = data ? missingForOutfit(data.items) : [];

  return (
    <Card className="relative overflow-hidden p-5" data-testid="today-suggestion">
      <div className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full bg-blush/50" />
      <div className="relative">
        <p className="eyebrow mb-2 flex items-center gap-1.5">
          <Sparkles className="size-3.5" strokeWidth={1.6} />{" "}{tr("Tenue du jour")}
          {weather.todayDay && (
            <Link href="/meteo/" className="ml-auto flex items-center gap-1 normal-case tracking-normal text-mocha" data-testid="today-weather">
              <WeatherIcon code={weather.todayDay.code} className="size-4" />
              {weather.todayDay.tmin}° / {weather.todayDay.tmax}°
            </Link>
          )}
        </p>
        {proposal ? (
          <div className="flex gap-4">
            <LookCollage
              className="w-[42%] shrink-0"
              pieces={SLOT_ORDER.filter((s) => proposal.look[s]).map((s) => ({ ...proposal.look[s]!, slot: s }))}
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <ul className="space-y-0.5 text-[12.5px]">
                {SLOT_ORDER.filter((s) => proposal.look[s]).map((s) => (
                  <li key={s} className="truncate">
                    <span className="text-muted">{tr(SLOT_NAMES[s])} · </span>
                    {proposal.look[s]!.name}
                  </li>
                ))}
              </ul>
              {proposal.reasons[0] && <p className="mt-2 text-[11.5px] text-mocha">{proposal.reasons[0]}</p>}
              <ButtonLink
                href={`/generateur/?tenue=${Object.values(proposal.look).map((i) => i!.id).join(",")}`}
                size="sm"
                variant="secondary"
                className="mt-auto self-start"
              >
                {tr("Ajuster")}{" "}<ArrowRight className="size-3.5" />
              </ButtonLink>
            </div>
          </div>
        ) : proposal === null ? (
          <>
            <h2 className="font-display text-[1.75rem] leading-tight">{tr("Votre dressing vous attend")}</h2>
            <p className="mt-2 max-w-[18rem] text-sm leading-relaxed text-muted">
              {tr("Ajoutez {0} pour recevoir une tenue chaque jour.", joinList(missing))}
            </p>
            <ButtonLink href="/dressing/nouveau/" size="sm" className="mt-4" icon={<Plus className="size-4" />}>
              {tr("Ajouter un vêtement")}
            </ButtonLink>
          </>
        ) : (
          <div className="h-32" />
        )}
      </div>
    </Card>
  );
}
