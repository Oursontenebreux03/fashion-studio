"use client";

import { CloudOff, LocateFixed, MapPin, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ToggleRow } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { describeCode, fetchForecast, loadWeather, refreshWeatherIfNeeded, saveWeather, searchCity, type WeatherLocation } from "@/lib/weather";
import { WeatherIcon } from "./WeatherIcon";
import { useWeather } from "./useWeather";

const ago = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `il y a ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `il y a ${h} h` : `le ${new Date(iso).toLocaleDateString("fr-FR")}`;
};

/** Réglage de la météo (facultative) et prévisions sur 7 jours. */
export function WeatherView() {
  const toast = useToast();
  const online = useOnlineStatus();
  const { state } = useWeather();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WeatherLocation[] | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async (loc: WeatherLocation) => {
    setBusy(true);
    try {
      const forecast = await fetchForecast(loc);
      await saveWeather({ enabled: true, location: loc, forecast });
      setResults(null);
      setQuery("");
      toast.show(`Météo activée pour ${loc.name.split(",")[0]}.`);
    } catch {
      toast.show("Prévisions indisponibles pour le moment.");
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    if (!query.trim()) return;
    setBusy(true);
    try {
      const r = await searchCity(query);
      setResults(r);
    } catch {
      toast.show("Recherche impossible : vérifiez la connexion.");
    } finally {
      setBusy(false);
    }
  };

  const useMyPosition = () => {
    if (!("geolocation" in navigator)) return toast.show("La localisation n'est pas disponible sur ce navigateur.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => choose({ name: "Ma position", latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => {
        setBusy(false);
        toast.show("Position refusée ou indisponible. Cherchez plutôt votre ville.");
      },
      { maximumAge: 30 * 60 * 1000, timeout: 15000 },
    );
  };

  const enabled = state?.enabled && state.location;

  return (
    <>
      <SubHeader backHref="/profil/" backLabel="Profil" title="Météo" />
      <main className="page-in mx-auto max-w-lg space-y-6 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        <Card className="p-4 text-sm leading-relaxed text-muted">
          Facultative : la météo affine les tenues (veste, pluie, chaleur). Les prévisions viennent d&apos;
          <b className="text-ink">Open-Meteo</b>, service gratuit, sans compte ni clé. Seule votre ville (ou votre position
          arrondie) lui est envoyée. Sans connexion, le reste de l&apos;application fonctionne normalement.
        </Card>

        {enabled && state?.forecast && (
          <section data-testid="forecast">
            <div className="mb-3 flex items-end justify-between">
              <div>
                <p className="eyebrow flex items-center gap-1">
                  <MapPin className="size-3.5" /> {state.location!.name}
                </p>
                <p className="text-xs text-muted">Mise à jour {ago(state.forecast.fetchedAt)}</p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={!online || busy}
                icon={<RefreshCw className="size-4" />}
                onClick={async () => {
                  setBusy(true);
                  await refreshWeatherIfNeeded(true);
                  setBusy(false);
                }}
              >
                Actualiser
              </Button>
            </div>
            <Card className="divide-y divide-line">
              {state.forecast.daily.map((d) => (
                <div key={d.date} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="w-20 capitalize">{new Date(`${d.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })}</span>
                  <WeatherIcon code={d.code} className="size-5 text-mocha" />
                  <span className="flex-1 text-muted">{describeCode(d.code).label}</span>
                  {d.rain >= 30 && <span className="text-xs text-muted">{d.rain} %</span>}
                  <span className="w-16 text-right tabular-nums">
                    <b>{d.tmax}°</b> <span className="text-muted">{d.tmin}°</span>
                  </span>
                </div>
              ))}
            </Card>
            <ButtonLink href="/generateur/" className="mt-4 w-full">
              Une tenue pour aujourd&apos;hui
            </ButtonLink>
          </section>
        )}

        {!online && (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <CloudOff className="size-4" /> Hors connexion : actualisation et recherche indisponibles.
          </p>
        )}

        <section className="space-y-3">
          <p className="eyebrow">{enabled ? "Changer de lieu" : "Activer la météo"}</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Votre ville"
              aria-label="Ville"
              className="h-11 min-w-0 flex-1 rounded-full border border-linen bg-ivory px-4 text-sm outline-none focus:border-mocha"
            />
            <Button type="submit" disabled={!online || busy || !query.trim()} aria-label="Chercher la ville" icon={<Search className="size-4" />} />
          </form>
          {results && (
            <Card className="divide-y divide-line">
              {results.length === 0 && <p className="p-4 text-sm text-muted">Aucune ville trouvée.</p>}
              {results.map((r) => (
                <button key={`${r.latitude},${r.longitude}`} type="button" onClick={() => choose(r)} className="block w-full px-4 py-3 text-left text-sm hover:bg-sand/40">
                  {r.name}
                </button>
              ))}
            </Card>
          )}
          <Button variant="secondary" className="w-full" disabled={!online || busy} icon={<LocateFixed className="size-4" />} onClick={useMyPosition}>
            Utiliser ma position
          </Button>
        </section>

        {enabled && (
          <Card className="px-4">
            <ToggleRow
              label="Utiliser la météo"
              detail="Désactivez pour revenir à des tenues selon la saison uniquement."
              checked={Boolean(state?.enabled)}
              onChange={async (v) => saveWeather({ ...(await loadWeather()), enabled: v })}
            />
          </Card>
        )}
        {state && !state.enabled && state.location && (
          <Button variant="secondary" className="w-full" onClick={async () => saveWeather({ ...(await loadWeather()), enabled: true })}>
            Réactiver la météo ({state.location.name.split(",")[0]})
          </Button>
        )}
      </main>
    </>
  );
}
