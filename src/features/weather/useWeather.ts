"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect } from "react";
import { getDB } from "@/lib/db";
import { conditionsFor, refreshWeatherIfNeeded, WEATHER_KEY, type WeatherState } from "@/lib/weather";
import { todayISODate } from "@/lib/utils";

/**
 * État météo (local) + rafraîchissement automatique si une connexion existe.
 * `today` vaut null si la météo est désactivée ou sans prévision pour aujourd'hui.
 */
export function useWeather({ autoRefresh = true } = {}) {
  const state = useLiveQuery(async () => ((await getDB().settings.get(WEATHER_KEY))?.value as WeatherState | undefined) ?? { enabled: false });

  useEffect(() => {
    if (!autoRefresh) return;
    refreshWeatherIfNeeded().catch(() => {});
    const onOnline = () => refreshWeatherIfNeeded().catch(() => {});
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [autoRefresh]);

  const forecast = state?.enabled ? state.forecast : undefined;
  const todayDay = forecast?.daily.find((d) => d.date === todayISODate());
  const forDate = (date: string) => (state?.enabled ? conditionsFor(forecast?.daily.find((d) => d.date === date)) : null);
  return { state, ready: state !== undefined, todayDay, today: state?.enabled ? conditionsFor(todayDay) : null, forDate };
}
