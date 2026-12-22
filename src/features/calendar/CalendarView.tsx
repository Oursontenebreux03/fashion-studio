"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, CalendarCheck, CalendarRange, ChevronLeft, ChevronRight, Layers, Pencil, Sparkles, Trash2, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useClientNow } from "@/hooks/useClientNow";
import { getDB, type CalendarEntry } from "@/lib/db";
import { cn } from "@/lib/utils";
import { generateOutfits, missingForOutfit } from "../generator/engine";
import { currentSeason } from "../generator/rules";
import { useEngineItems } from "../generator/useEngineItems";
import { LookCollage } from "../outfits/LookCollage";
import { useOutfitLibrary } from "../outfits/useOutfitLibrary";
import { learnFromItemIds } from "../style/dna";
import { OCCASIONS } from "../style/occasions";
import { parseRequest } from "../style/intents";
import { useStyleDNA } from "../style/useStyleDNA";
import { useWeather } from "../weather/useWeather";
import { deleteEntry, isoDate, markEntryWorn, parseISODate, planEntry, updateEntry, weekDates } from "./repository";
import { locale, tr } from "@/lib/i18n";

const WEEKDAYS = "L M M J V S D";
const sig = (ids: string[]) => [...ids].sort().join("|");
const fmtLong = (d: string) => parseISODate(d).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const fmtShort = (d: string) => parseISODate(d).toLocaleDateString(locale(), { day: "numeric", month: "short" });
const addDays = (d: string, n: number) => {
  const x = parseISODate(d);
  x.setDate(x.getDate() + n);
  return isoDate(x);
};

/** Jours affichés pour un mois (semaines complètes, du lundi au dimanche). */
function monthCells(month: Date) {
  const lead = (month.getDay() + 6) % 7;
  const start = new Date(month);
  start.setDate(1 - lead);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { iso: isoDate(d), inMonth: d.getMonth() === month.getMonth(), n: d.getDate() };
  });
}

/** Calendrier des tenues : planifier, préparer la semaine, revoir les tenues portées. */
export function CalendarView({ initialDay }: { initialDay?: string }) {
  const toast = useToast();
  const now = useClientNow();
  const today = now ? isoDate(now) : null;
  const [selected, setSelected] = useState<string | null>(initialDay ?? null);
  const [monthOffset, setMonthOffset] = useState(0);
  const day = selected ?? today;

  const lib = useOutfitLibrary();
  const engine = useEngineItems();
  const dna = useStyleDNA();
  const weather = useWeather();
  const all = useLiveQuery(async () => {
    const db = getDB();
    const [entries, worn] = await Promise.all([db.calendar.toArray(), db.wearLog.toArray()]);
    return { entries, worn };
  });

  const [chooseOpen, setChooseOpen] = useState(false);
  const [chooseEvent, setChooseEvent] = useState("");
  const [editing, setEditing] = useState<CalendarEntry | null>(null);
  const [eventDraft, setEventDraft] = useState("");
  const [weekConfirm, setWeekConfirm] = useState(false);

  // Mois affiché : celui du jour sélectionné (ou d'aujourd'hui), décalé par les flèches.
  const base = day ? parseISODate(day) : null;
  const month = base ? new Date(base.getFullYear(), base.getMonth() + monthOffset, 1) : null;

  const cells = month ? monthCells(month) : [];

  const plannedBy = useMemo(() => {
    const m = new Map<string, CalendarEntry[]>();
    for (const e of all?.entries ?? []) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [all]);
  const wornBy = useMemo(() => {
    const m = new Map<string, string[][]>();
    for (const w of all?.worn ?? []) m.set(w.date, [...(m.get(w.date) ?? []), w.itemIds]);
    return m;
  }, [all]);

  /** Même combinaison portée ou planifiée à une date proche ? */
  const repeatsOf = (entry: CalendarEntry): string[] => {
    const s = sig(entry.itemIds);
    if (entry.itemIds.length < 2) return [];
    const out: string[] = [];
    for (const w of all?.worn ?? []) {
      if (w.date < entry.date && w.date >= addDays(entry.date, -21) && sig(w.itemIds) === s) out.push(tr("déjà portée le {0}", fmtShort(w.date)));
    }
    for (const e of all?.entries ?? []) {
      if (e.id !== entry.id && !e.worn && sig(e.itemIds) === s && Math.abs(parseISODate(e.date).getTime() - parseISODate(entry.date).getTime()) <= 7 * 86_400_000) {
        out.push(tr("aussi prévue le {0}", fmtShort(e.date)));
      }
    }
    return [...new Set(out)];
  };

  /** Propose une tenue pour une date (saison de la date, occasion déduite de l'événement, sans répétition). */
  const suggestFor = (date: string, extraAvoid: Set<string>, event?: string) => {
    if (!engine) return null;
    const recentSignatures = new Set([...extraAvoid]);
    for (const w of all?.worn ?? []) if (w.date >= addDays(date, -21)) recentSignatures.add(sig(w.itemIds));
    for (const e of all?.entries ?? []) if (Math.abs(parseISODate(e.date).getTime() - parseISODate(date).getTime()) <= 7 * 86_400_000) recentSignatures.add(sig(e.itemIds));
    const parsed = event ? parseRequest(event, engine.items) : null;
    const occasion = parsed?.occasionId ? OCCASIONS[parsed.occasionId] : null;
    const [p] = generateOutfits({
      items: engine.items,
      season: currentSeason(parseISODate(date)),
      recentSignatures,
      recentItemUse: engine.recentItemUse,
      today: date,
      preferences: dna?.preferences,
      occasion,
      // Prévision du jour si elle existe (7 jours), sinon la saison seule.
      weather: weather.forDate(date),
    });
    return p ?? null;
  };

  const missing = engine ? missingForOutfit(engine.items) : [];

  const suggestDay = async () => {
    if (!day) return;
    const p = suggestFor(day, new Set(), chooseEvent);
    if (!p) return toast.show(tr("Pas assez de pièces pour proposer une tenue."));
    await planEntry({ date: day, itemIds: Object.values(p.look).map((i) => i!.id), event: chooseEvent });
    setChooseEvent("");
    toast.show(tr("Tenue proposée et planifiée."));
  };

  const weekToFill = day && today ? weekDates(parseISODate(day)).filter((d) => d >= today && !(plannedBy.get(d)?.length)) : [];

  const prepareWeek = async () => {
    const avoid = new Set<string>();
    let n = 0;
    for (const d of weekToFill) {
      const p = suggestFor(d, avoid);
      if (!p) continue;
      avoid.add(p.signature);
      await planEntry({ date: d, itemIds: Object.values(p.look).map((i) => i!.id) });
      n++;
    }
    setWeekConfirm(false);
    toast.show(n ? tr("{0} tenue{1} préparée{2} pour la semaine.", n, n > 1 ? "s" : "", n > 1 ? "s" : "") : tr("Rien à préparer."));
  };

  const dayPlanned = day ? (plannedBy.get(day) ?? []) : [];
  const dayWorn = day ? (all?.worn ?? []).filter((w) => w.date === day) : [];

  return (
    <PageTransition>
      <PageHeader
        eyebrow={tr("Planifier")}
        title={tr("Calendrier")}
        action={
          !missing.length && (
            <Button size="sm" variant="secondary" icon={<CalendarRange className="size-4" />} onClick={() => setWeekConfirm(true)} disabled={!engine || !today}>
              {tr("Ma semaine")}
            </Button>
          )
        }
      />

      <div className="space-y-5 px-5">
        {/* Mois */}
        <Card className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label={tr("Mois précédent")} onClick={() => setMonthOffset((m) => m - 1)} className="grid size-9 place-items-center rounded-full hover:bg-sand">
              <ChevronLeft className="size-5" />
            </button>
            <p className="font-display text-xl capitalize" data-testid="month-label">
              {month?.toLocaleDateString(locale(), { month: "long", year: "numeric" }) ?? " "}
            </p>
            <button type="button" aria-label={tr("Mois suivant")} onClick={() => setMonthOffset((m) => m + 1)} className="grid size-9 place-items-center rounded-full hover:bg-sand">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted">
            {tr(WEEKDAYS).split(" ").map((w, i) => (
              <span key={i} className="py-1">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1" role="grid">
            {cells.map((c) => {
              const planned = plannedBy.get(c.iso)?.length ?? 0;
              const worn = wornBy.get(c.iso)?.length ?? 0;
              const isSel = c.iso === day;
              const isToday = c.iso === today;
              return (
                <button
                  key={c.iso}
                  type="button"
                  role="gridcell"
                  aria-label={`${fmtLong(c.iso)}${planned ? tr(", {0} tenue planifiée", planned) : ""}${worn ? tr(", tenue portée") : ""}`}
                  aria-selected={isSel}
                  onClick={() => {
                    setSelected(c.iso);
                    setMonthOffset(0);
                  }}
                  className={cn(
                    "relative mx-auto flex size-10 flex-col items-center justify-center rounded-full text-sm transition-colors",
                    !c.inMonth && "text-taupe/60",
                    isSel ? "bg-ink text-ivory" : isToday ? "ring-1 ring-mocha" : "hover:bg-sand/70",
                  )}
                >
                  {c.n}
                  <span className="absolute bottom-1 flex gap-0.5">
                    {planned > 0 && <span className={cn("size-1 rounded-full", isSel ? "bg-blush" : "bg-blush-deep")} />}
                    {worn > 0 && <span className={cn("size-1 rounded-full", isSel ? "bg-ivory" : "bg-mocha")} />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-center gap-4 text-[11px] text-muted">
            <span className="flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-blush-deep" />{" "}{tr("planifiée")}
            </span>
            <span className="flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-mocha" />{" "}{tr("portée")}
            </span>
          </div>
        </Card>

        {/* Jour */}
        {day && (
          <section data-testid="day-panel">
            <h2 className="font-display mb-3 text-[1.6rem] capitalize">{fmtLong(day)}</h2>

            {dayPlanned.map((e) => {
              const pieces = lib?.piecesOf(e.itemIds) ?? [];
              const outfit = e.outfitId ? lib?.byId.get(e.outfitId)?.outfit : undefined;
              const repeats = repeatsOf(e);
              return (
                <Card key={e.id} className="mb-3 p-3" data-testid="planned-entry">
                  <div className="flex gap-3">
                    <LookCollage pieces={pieces} className="w-24 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="eyebrow !text-[10px]">{e.worn ? tr("Portée") : tr("Prévue")}</p>
                      <p className="truncate text-sm font-medium">{e.event ?? outfit?.name ?? tr("Tenue planifiée")}</p>
                      <p className="line-clamp-2 text-[11.5px] text-muted">{pieces.map((p) => p.name).join(" · ")}</p>
                      {repeats.length > 0 && (
                        <p className="mt-1 flex items-start gap-1 text-[11.5px] text-danger" data-testid="repeat-warning">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{" "}{tr("Combinaison {0}", repeats.join(", "))}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!e.worn && today && e.date <= today && (
                      <Button
                        size="sm"
                        variant="blush"
                        icon={<CalendarCheck className="size-4" />}
                        onClick={async () => {
                          await markEntryWorn(e);
                          await learnFromItemIds(e.itemIds, "wear");
                          toast.show(tr("Notée comme portée."));
                        }}
                      >
                        {tr("Portée")}
                      </Button>
                    )}
                    <ButtonLink size="sm" variant="secondary" href={`/generateur/?tenue=${e.itemIds.join(",")}`}>
                      {tr("Voir")}
                    </ButtonLink>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={tr("Modifier l'événement")}
                      icon={<Pencil className="size-4" />}
                      onClick={() => {
                        setEditing(e);
                        setEventDraft(e.event ?? "");
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={tr("Retirer du calendrier")}
                      icon={<Trash2 className="size-4" />}
                      onClick={async () => {
                        await deleteEntry(e.id);
                        toast.show(tr("Retirée du calendrier."));
                      }}
                    />
                  </div>
                </Card>
              );
            })}

            {dayWorn.length > 0 && (
              <Card className="mb-3 p-3 text-sm">
                <p className="eyebrow mb-1">{tr("Porté ce jour-là")}</p>
                {dayWorn.map((w) => (
                  <p key={w.id} className="truncate text-[13px]">
                    {(lib?.piecesOf(w.itemIds) ?? []).map((p) => p.name).join(" · ")}
                  </p>
                ))}
                <Link href="/tenues/historique/" className="mt-1 inline-block text-xs font-medium text-mocha">
                  {tr("Voir l'historique")}
                </Link>
              </Card>
            )}

            {dayPlanned.length === 0 && dayWorn.length === 0 && <p className="mb-3 text-sm text-muted">{tr("Rien de prévu ce jour-là.")}</p>}

            {missing.length ? (
              <p className="text-sm text-muted">{tr("Ajoutez {0} à votre dressing pour planifier des tenues.", missing.join(", "))}</p>
            ) : (
              <div className="space-y-2">
                <TextInput
                  aria-label={tr("Événement")}
                  value={chooseEvent}
                  onChange={(e) => setChooseEvent(e.target.value)}
                  maxLength={60}
                  placeholder={tr("Événement (facultatif) : réunion, dîner…")}
                />
                <div className="grid grid-cols-3 gap-2">
                  <Button size="sm" variant="blush" icon={<Sparkles className="size-4" />} onClick={suggestDay} disabled={!engine}>
                    {tr("Proposer")}
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Layers className="size-4" />} onClick={() => setChooseOpen(true)} disabled={!lib?.outfits.length} aria-label={tr("Mes tenues")}>
                    {tr("Choisir")}
                  </Button>
                  <ButtonLink size="sm" variant="secondary" href={`/generateur/?planifier=${day}`} icon={<WandSparkles className="size-4" />}>
                    {tr("Composer")}
                  </ButtonLink>
                </div>
                <p className="text-[11px] leading-relaxed text-muted">
                  {tr("« Proposer » tient compte de la saison, de l'événement (« réunion », « dîner »…) et évite les tenues portées ou prévues récemment.")}
                </p>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Choisir une tenue enregistrée */}
      <BottomSheet open={chooseOpen} onClose={() => setChooseOpen(false)} title={tr("Choisir une tenue")}>
        <div className="-mx-5 grid max-h-[58dvh] grid-cols-2 gap-3 overflow-y-auto px-5 pb-2">
          {lib?.outfits.map(({ outfit, pieces }) => (
            <button
              key={outfit.id}
              type="button"
              aria-label={tr("Planifier {0}", outfit.name)}
              className="text-left"
              onClick={async () => {
                if (!day) return;
                await planEntry({ date: day, itemIds: outfit.itemIds, outfitId: outfit.id, event: chooseEvent });
                setChooseOpen(false);
                setChooseEvent("");
                toast.show(tr("Tenue planifiée."));
              }}
            >
              <LookCollage pieces={pieces} />
              <p className="mt-1 truncate text-xs font-medium">{outfit.name}</p>
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* Modifier l'événement */}
      <BottomSheet open={editing !== null} onClose={() => setEditing(null)} title={tr("Événement")}>
        <form
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (editing) await updateEntry(editing.id, { event: eventDraft });
            setEditing(null);
          }}
        >
          <TextInput aria-label={tr("Nom de l'événement")} value={eventDraft} onChange={(e) => setEventDraft(e.target.value)} maxLength={60} autoFocus />
          <Button type="submit" className="mt-4 w-full">
            {tr("Enregistrer")}
          </Button>
        </form>
      </BottomSheet>

      <ConfirmSheet open={weekConfirm} title={tr("Préparer ma semaine ?")} confirmLabel={tr("Préparer")} onCancel={() => setWeekConfirm(false)} onConfirm={prepareWeek}>
        {weekToFill.length ? (
          <>
            {tr("Une tenue différente sera proposée pour {0} jour{1} sans tenue prévue ({2}), selon la saison et vos goûts. Vous pourrez ensuite les modifier ou les retirer.", weekToFill.length, weekToFill.length > 1 ? "s" : "", weekToFill.map(fmtShort).join(", "))}
          </>
        ) : (
          <>{tr("Tous les jours restants de cette semaine ont déjà une tenue prévue.")}</>
        )}
      </ConfirmSheet>
    </PageTransition>
  );
}
