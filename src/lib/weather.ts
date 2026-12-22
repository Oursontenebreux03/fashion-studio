/**
 * Météo FACULTATIVE via Open-Meteo (https://open-meteo.com).
 *
 * - Gratuit pour un usage personnel non commercial, sans clé, sans compte, sans carte bancaire.
 * - Seules les coordonnées (arrondies à ~1 km) ou le nom de ville saisi sont envoyés.
 * - Sans connexion : la dernière prévision reste affichée (avec sa date) ou la fonction
 *   est simplement indisponible. Le reste de l'application n'en dépend jamais.
 */
import { getSetting, setSetting } from "@/lib/db";
import { getLanguage, tr } from "@/lib/i18n";

export const WEATHER_KEY = "weather";

export interface WeatherLocation {
  name: string;
  latitude: number;
  longitude: number;
}

export interface DailyForecast {
  date: string;
  code: number;
  tmax: number;
  tmin: number;
  /** Probabilité de pluie maximale (%). */
  rain: number;
  /** Vent maximal (km/h). */
  wind: number;
}

export interface WeatherState {
  enabled: boolean;
  location?: WeatherLocation;
  forecast?: {
    fetchedAt: string;
    current?: { temp: number; code: number; wind: number };
    daily: DailyForecast[];
  };
}

/** Conditions utilisées par le générateur. */
export interface WeatherConditions {
  tmin: number;
  tmax: number;
  rain: number;
  wind: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function loadWeather(): Promise<WeatherState> {
  return (await getSetting<WeatherState>(WEATHER_KEY)) ?? { enabled: false };
}

export async function saveWeather(state: WeatherState): Promise<void> {
  await setSetting(WEATHER_KEY, state);
}

/** Recherche de ville (géocodage Open-Meteo). */
export async function searchCity(query: string): Promise<WeatherLocation[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=${getLanguage()}&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(tr("Recherche indisponible."));
  const json = (await res.json()) as { results?: Array<{ name: string; latitude: number; longitude: number; admin1?: string; country?: string }> };
  return (json.results ?? []).map((r) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
    latitude: round2(r.latitude),
    longitude: round2(r.longitude),
  }));
}

/** Prévisions sur `days` jours (16 maximum chez Open-Meteo). */
export async function fetchForecast(loc: Pick<WeatherLocation, "latitude" | "longitude">, days = 7): Promise<NonNullable<WeatherState["forecast"]>> {
  const params = new URLSearchParams({
    latitude: String(round2(loc.latitude)),
    longitude: String(round2(loc.longitude)),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max",
    current: "temperature_2m,weather_code,wind_speed_10m",
    timezone: "auto",
    forecast_days: String(Math.min(16, Math.max(1, days))),
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(tr("Prévisions indisponibles."));
  const j = await res.json();
  const d = j.daily ?? {};
  const daily: DailyForecast[] = (d.time ?? []).map((date: string, i: number) => ({
    date,
    code: d.weather_code?.[i] ?? 0,
    tmax: Math.round(d.temperature_2m_max?.[i] ?? 0),
    tmin: Math.round(d.temperature_2m_min?.[i] ?? 0),
    rain: Math.round(d.precipitation_probability_max?.[i] ?? 0),
    wind: Math.round(d.wind_speed_10m_max?.[i] ?? 0),
  }));
  const c = j.current;
  return {
    fetchedAt: new Date().toISOString(),
    current: c ? { temp: Math.round(c.temperature_2m), code: c.weather_code, wind: Math.round(c.wind_speed_10m) } : undefined,
    daily,
  };
}

/** Met à jour les prévisions si c'est utile (connexion présente, prévision de plus d'une heure). */
export async function refreshWeatherIfNeeded(force = false): Promise<WeatherState> {
  const state = await loadWeather();
  if (!state.enabled || !state.location) return state;
  if (typeof navigator !== "undefined" && !navigator.onLine) return state;
  const age = state.forecast ? Date.now() - new Date(state.forecast.fetchedAt).getTime() : Infinity;
  if (!force && age < 60 * 60 * 1000) return state;
  try {
    const forecast = await fetchForecast(state.location);
    const next = { ...state, forecast };
    await saveWeather(next);
    return next;
  } catch {
    return state; // réseau indisponible : on garde la dernière prévision
  }
}

export function conditionsFor(day: DailyForecast | undefined): WeatherConditions | null {
  return day ? { tmin: day.tmin, tmax: day.tmax, rain: day.rain, wind: day.wind } : null;
}

/** Libellé et famille d'icône d'un code météo WMO. */
export function describeCode(code: number): { label: string; kind: "sun" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "snow" | "storm" } {
  if (code === 0) return { label: tr("Ensoleillé"), kind: "sun" };
  if (code <= 2) return { label: tr("Éclaircies"), kind: "partly" };
  if (code === 3) return { label: tr("Couvert"), kind: "cloud" };
  if (code === 45 || code === 48) return { label: tr("Brouillard"), kind: "fog" };
  if (code >= 51 && code <= 57) return { label: tr("Bruine"), kind: "drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: code >= 80 ? tr("Averses") : tr("Pluie"), kind: "rain" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: tr("Neige"), kind: "snow" };
  if (code >= 95) return { label: tr("Orage"), kind: "storm" };
  return { label: tr("Variable"), kind: "partly" };
}
