"use client";

import { PersonStanding, Bookmark, CalendarCheck, CalendarPlus, MessageCircleHeart, Plus, Shirt, Sparkles, Target, ThumbsDown, ThumbsUp, WandSparkles } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChoiceChip, TextInput } from "@/components/ui/Form";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { useClientNow } from "@/hooks/useClientNow";
import { getDB, type OutfitSlot, type Season } from "@/lib/db";
import { todayISODate } from "@/lib/utils";
import { SEASONS } from "../wardrobe/vocabulary";
import { planEntry } from "../calendar/repository";
import { saveOutfit, updateOutfitPieces, wearToday } from "../outfits/repository";
import { LookCollage } from "../outfits/LookCollage";
import { PieceImage } from "../outfits/PieceImage";
import {
  generateOutfits,
  missingForOutfit,
  scoreLook,
  signatureOf,
  SLOT_NAMES,
  SLOT_ORDER,
  type EngineItem,
  type GenerateOptions,
  type Look,
  type OptionalMode,
  type OptionalSlot,
  type Proposal,
} from "./engine";
import { ItemPickerSheet } from "./ItemPickerSheet";
import { LookBoard } from "./LookBoard";
import { currentSeason } from "./rules";
import { useEngineItems } from "./useEngineItems";
import type { Preferences } from "./personal";
import { learn } from "../style/dna";
import { useStyleDNA } from "../style/useStyleDNA";
import { useWeather } from "../weather/useWeather";
import { WeatherIcon } from "../weather/WeatherIcon";
import { locale, joinList, tr } from "@/lib/i18n";

type Mode = "single" | "ideas" | "around";
const OPTIONAL_SLOTS: OptionalSlot[] = ["outerwear", "bag", "accessory"];

/**
 * Générateur de tenues : une tenue (verrous, relance partielle), trois idées,
 * ou des propositions construites autour d'une pièce choisie.
 */
export function GeneratorView({
  initialAroundId,
  initialOutfitIds,
  editOutfitId,
  planDate,
}: {
  initialAroundId?: string;
  initialOutfitIds?: string[];
  /** Modifier les pièces d'une tenue enregistrée. */
  editOutfitId?: string;
  /** Composer une tenue pour une date du calendrier. */
  planDate?: string;
}) {
  const data = useEngineItems();
  const router = useRouter();
  // Tenue à modifier (null = aucune ; undefined = en cours de chargement).
  const editOutfit = useLiveQuery(async () => (editOutfitId ? ((await getDB().outfits.get(editOutfitId)) ?? null) : null), [editOutfitId]);
  const toast = useToast();
  const now = useClientNow();

  const [seasonChoice, setSeasonChoice] = useState<Season | null>(null);
  const season: Season = seasonChoice ?? (now ? currentSeason(now) : "printemps");
  const [style, setStyle] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(initialAroundId ? "around" : "single");
  const [current, setCurrent] = useState<Proposal | null>(null);
  const [locks, setLocks] = useState<Set<OutfitSlot>>(new Set());
  const [optional, setOptional] = useState<Record<OptionalSlot, OptionalMode>>({ outerwear: "auto", bag: "auto", accessory: "auto" });
  const [ideas, setIdeas] = useState<Proposal[]>([]);
  const [anchorId, setAnchorId] = useState<string | null>(initialAroundId ?? null);
  const [aroundIdeas, setAroundIdeas] = useState<Proposal[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [savedFor, setSavedFor] = useState<{ signature: string; id: string } | null>(null);

  // Goûts (Style DNA) lus via une ref : un « J'aime » ne doit pas relancer les propositions affichées.
  const dnaData = useStyleDNA();
  // Météo du jour (facultative) : utilisée si disponible et si l'utilisatrice la laisse active.
  const weather = useWeather();
  const [useWeatherToday, setUseWeatherToday] = useState(true);
  const weatherToday = useWeatherToday ? weather.today : null;
  const weatherKey = weatherToday ? `${weatherToday.tmin}|${weatherToday.tmax}|${weatherToday.rain}|${weatherToday.wind}` : "";
  const prefsRef = useRef<Preferences | undefined>(undefined);
  useEffect(() => {
    prefsRef.current = dnaData?.preferences;
  }, [dnaData]);

  // Mémoire de la session : combinaisons déjà montrées et pièces souvent proposées.
  const shownSignatures = useRef(new Set<string>());
  const shownItems = useRef(new Map<string, number>());

  const styles = useMemo(() => {
    const set = new Set<string>();
    data?.items.forEach((it) => it.styles.forEach((s) => set.add(s)));
    return [...set].sort((a, b) => a.localeCompare(b, "fr"));
  }, [data]);

  const missing = data ? missingForOutfit(data.items) : [];
  const anchor = anchorId ? data?.byId.get(anchorId) : undefined;

  const baseOptions = useCallback(
    (extra: Partial<GenerateOptions> = {}): GenerateOptions => {
      const recentSignatures = new Set([...(data?.recentSignatures ?? []), ...shownSignatures.current]);
      const recentItemUse = new Map(data?.recentItemUse ?? []);
      for (const [id, n] of shownItems.current) recentItemUse.set(id, (recentItemUse.get(id) ?? 0) + n * 0.5);
      return {
        items: data?.items ?? [],
        season,
        style,
        optional,
        recentSignatures,
        recentItemUse,
        today: todayISODate(),
        preferences: prefsRef.current,
        weather: weatherKey ? weatherToday : null,
        ...extra,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la météo est suivie via weatherKey
    [data, season, style, optional, weatherKey],
  );

  const remember = (p: Proposal) => {
    shownSignatures.current.add(p.signature);
    for (const it of Object.values(p.look)) shownItems.current.set(it!.id, (shownItems.current.get(it!.id) ?? 0) + 1);
  };

  const lockedFrom = (look: Look | undefined, slots: Iterable<OutfitSlot>) => {
    const locked: Partial<Record<OutfitSlot, EngineItem>> = {};
    if (!look) return locked;
    for (const s of slots) if (look[s]) locked[s] = look[s];
    return locked;
  };

  /** Nouvelle tenue : seules les pièces non verrouillées changent. */
  const generate = useCallback(
    (opts?: { locks?: Set<OutfitSlot>; optional?: Record<OptionalSlot, OptionalMode> }) => {
      const useLocks = opts?.locks ?? locks;
      const [p] = generateOutfits(
        baseOptions({ locked: lockedFrom(current?.look, useLocks), optional: opts?.optional ?? optional }),
      );
      if (!p) {
        toast.show(tr("Aucune tenue possible avec ces réglages."));
        return;
      }
      if (current && p.signature === current.signature) toast.show(tr("C'est la seule combinaison possible avec ces verrous."));
      remember(p);
      setCurrent(p);
    },
     
    [baseOptions, current, locks, optional, toast],
  );

  /** Change une seule pièce : toutes les autres sont conservées. */
  const changeSlot = (slot: OutfitSlot, extraAvoid: string[] = [], forceOptional?: Record<OptionalSlot, OptionalMode>) => {
    if (!current) return;
    const others = SLOT_ORDER.filter((s) => s !== slot && current.look[s]);
    const avoid = new Set([...extraAvoid, ...(current.look[slot] ? [current.look[slot]!.id] : [])]);
    const opt = { ...(forceOptional ?? optional) };
    // Seules les pièces affichées restent : pas d'ajout surprise d'une veste ou d'un sac.
    for (const s of OPTIONAL_SLOTS) if (s !== slot && !current.look[s]) opt[s] = "off";
    if (OPTIONAL_SLOTS.includes(slot as OptionalSlot)) opt[slot as OptionalSlot] = "on";
    const [p] = generateOutfits(baseOptions({ locked: lockedFrom(current.look, others), avoidIds: avoid, optional: opt }));
    if (!p || p.signature === current.signature) {
      toast.show(tr("Pas d'autre {0} disponible pour cette tenue.", tr(SLOT_NAMES[slot]).toLowerCase()));
      return;
    }
    remember(p);
    setCurrent(p);
  };

  const toggleLock = (slot: OutfitSlot) =>
    setLocks((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      return next;
    });

  const excludeItem = async (item: EngineItem, slot: OutfitSlot) => {
    await getDB().items.update(item.id, { excluded: true, updatedAt: new Date().toISOString() });
    toast.show(tr("« {0} » ne sera plus proposé.", item.name), {
      action: {
        label: tr("Annuler"),
        onClick: () => getDB().items.update(item.id, { excluded: false, updatedAt: new Date().toISOString() }),
      },
    });
    changeSlot(slot, [item.id]);
  };

  const removeSlot = (slot: OutfitSlot) => {
    if (!current) return;
    const nextOptional = { ...optional, [slot]: "off" as OptionalMode };
    setOptional(nextOptional);
    setLocks((prev) => {
      const n = new Set(prev);
      n.delete(slot);
      return n;
    });
    const look = { ...current.look };
    delete look[slot];
    const { score, reasons } = scoreLook(look, baseOptions());
    setCurrent({ look, score, reasons, signature: signatureOf(look) });
  };

  const addSlot = (slot: OptionalSlot) => {
    const nextOptional = { ...optional, [slot]: "auto" as OptionalMode };
    setOptional(nextOptional);
    changeSlot(slot, [], nextOptional);
  };

  // Ouverture : tenue transmise (accueil, tenues enregistrées) ou première proposition.
  const initialized = useRef(false);
  useEffect(() => {
    // On attend aussi le Style DNA : la première tenue doit déjà respecter les goûts.
    // … et la météo (si elle est activée, la première tenue doit en tenir compte).
    if (!data || !dnaData || !weather.ready || editOutfit === undefined || initialized.current || missing.length) return;
    initialized.current = true;
    const startIds = editOutfit?.itemIds ?? initialOutfitIds;
    if (startIds?.length) {
      const look: Look = {};
      for (const id of startIds) {
        const it = data.byId.get(id);
        if (it) look[it.slot] = it;
      }
      if (Object.keys(look).length) {
        const { score, reasons } = scoreLook(look, baseOptions());
        // eslint-disable-next-line react-hooks/set-state-in-effect -- initialisation unique depuis l'URL
        setCurrent({ look, score, reasons, signature: signatureOf(look) });
        return;
      }
    }
    if (mode === "single") generate();
  }, [data, dnaData, weather.ready, editOutfit, missing.length, initialOutfitIds, baseOptions, generate, mode]);

  // Mode « autour d'une pièce » : propositions recalculées quand la pièce ou les réglages changent.
  const buildAround = useCallback(() => {
    if (!anchor) return;
    const props = generateOutfits(baseOptions({ locked: { [anchor.slot]: anchor }, avoidIds: undefined, count: 3 }));
    props.forEach(remember);
    setAroundIdeas(props);
     
  }, [anchor, baseOptions]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- calcul déclenché par le choix de la pièce
    if (mode === "around" && anchor) buildAround();
  }, [mode, anchor, buildAround]);

  const buildIdeas = () => {
    const props = generateOutfits(baseOptions({ count: 3 }));
    props.forEach(remember);
    setIdeas(props);
  };

  const choose = (p: Proposal, lockSlot?: OutfitSlot) => {
    setCurrent(p);
    setLocks(new Set(lockSlot ? [lockSlot] : []));
    setMode("single");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const pieces = current ? SLOT_ORDER.filter((s) => current.look[s]).map((s) => ({ id: current.look[s]!.id, slot: s })) : [];

  const doSave = async () => {
    if (!current) return;
    const id = await saveOutfit({ name: saveName, pieces, source: anchor && locks.has(anchor.slot) ? "around-item" : "generator" });
    setSavedFor({ signature: current.signature, id });
    setSaveOpen(false);
    await learn(Object.values(current.look) as EngineItem[], "save");
    toast.show(tr("Tenue enregistrée dans « Tenues »."));
  };

  const doWear = async () => {
    if (!current) return;
    await wearToday(
      pieces.map((p) => p.id),
      savedFor?.signature === current.signature ? savedFor.id : undefined,
    );
    await learn(Object.values(current.look) as EngineItem[], "wear");
    toast.show(tr("Belle journée ! Tenue notée dans l'historique."));
  };

  /** Avis sur la tenue : alimente le Style DNA. « Pas mon style » propose aussitôt autre chose. */
  const react = async (signal: "like" | "dislike") => {
    if (!current) return;
    await learn(Object.values(current.look) as EngineItem[], signal);
    if (signal === "like") toast.show(tr("Noté : ce genre de tenue vous sera proposé plus souvent."));
    else {
      toast.show(tr("Noté : ce genre d'association sera moins proposé."));
      generate();
    }
  };

  const updateEdited = async () => {
    if (!current || !editOutfit) return;
    await updateOutfitPieces(editOutfit.id, pieces);
    toast.show(tr("Tenue mise à jour."));
    router.push(`/tenues/detail/?id=${editOutfit.id}`);
  };

  const planForDate = async () => {
    if (!current || !planDate) return;
    await planEntry({ date: planDate, itemIds: pieces.map((p) => p.id) });
    toast.show(tr("Tenue planifiée."));
    router.push(`/calendrier/?jour=${planDate}`);
  };

  const defaultName = () => {
    const d = (now ?? new Date()).toLocaleDateString(locale(), { day: "numeric", month: "long" });
    return style ? tr("Tenue {0} du {1}", tr(style).toLowerCase(), d) : tr("Tenue du {0}", d);
  };

  // ------------------------------------------------------------------ rendu
  if (data && missing.length) {
    return (
      <PageTransition>
        <PageHeader eyebrow={tr("Composer")} title={tr("Générateur")} />
        <EmptyState
          icon={<WandSparkles className="size-7" strokeWidth={1.4} />}
          title={tr("Encore quelques pièces")}
          action={
            <ButtonLink href="/dressing/nouveau/" icon={<Plus className="size-4" />}>
              {tr("Ajouter un vêtement")}
            </ButtonLink>
          }
        >
          {tr("Pour composer une tenue complète, ajoutez {0} à votre dressing.", joinList(missing))}
        </EmptyState>
      </PageTransition>
    );
  }

  const missingOptional = current ? OPTIONAL_SLOTS.filter((s) => !current.look[s] && data?.items.some((i) => i.slot === s && !i.excluded)) : [];

  return (
    <PageTransition>
      <PageHeader
        eyebrow={tr("Composer")}
        title={tr("Générateur")}
        action={
          <ButtonLink href="/styliste/" size="sm" variant="secondary" icon={<MessageCircleHeart className="size-4" />}>
            {tr("Styliste")}
          </ButtonLink>
        }
      />

      <div className="space-y-5 px-5">
        <Segmented<Mode>
          label={tr("Mode")}
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m === "ideas" && ideas.length === 0) buildIdeas();
            if (m === "around" && !anchor) setPickerOpen(true);
          }}
          options={[
            { value: "single", label: tr("Une tenue") },
            { value: "ideas", label: tr("3 idées") },
            { value: "around", label: tr("Autour de…") },
          ]}
        />

        {/* Réglages */}
        <div className="space-y-2">
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5" aria-label={tr("Saison")}>
            {SEASONS.map((s) => (
              <ChoiceChip key={s.id} selected={season === s.id} onClick={() => setSeasonChoice(s.id)}>
                {tr(s.label)}
              </ChoiceChip>
            ))}
          </div>
          {weather.todayDay && (
            <button
              type="button"
              aria-pressed={useWeatherToday}
              onClick={() => setUseWeatherToday((v) => !v)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${useWeatherToday ? "border-ink bg-ink text-ivory" : "border-linen bg-ivory text-mocha"}`}
            >
              <WeatherIcon code={weather.todayDay.code} className="size-4" />
              {tr("Météo du jour · {0}° / {1}°{2}", weather.todayDay.tmin, weather.todayDay.tmax, weather.todayDay.rain >= 50 ? tr(" · pluie {0} %", weather.todayDay.rain) : "")}
            </button>
          )}
          {styles.length > 0 && (
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5" aria-label={tr("Style")}>
              <ChoiceChip selected={!style} onClick={() => setStyle(null)}>
                {tr("Tous styles")}
              </ChoiceChip>
              {styles.map((s) => (
                <ChoiceChip key={s} selected={style === s} onClick={() => setStyle(style === s ? null : s)}>
                  {tr(s)}
                </ChoiceChip>
              ))}
            </div>
          )}
        </div>

        {/* --- Une tenue --- */}
        {mode === "single" && (
          <>
            {current ? (
              <LookBoard look={current.look} locks={locks} onToggleLock={toggleLock} onChange={(s) => changeSlot(s)} onExclude={excludeItem} onRemove={removeSlot} />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="aspect-[4/5] animate-pulse rounded-[1.2rem] bg-sand/50" />
                ))}
              </div>
            )}

            {missingOptional.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {missingOptional.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addSlot(s)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-linen px-3 text-xs font-medium text-mocha"
                  >
                    <Plus className="size-3.5" /> {tr(SLOT_NAMES[s])}
                  </button>
                ))}
              </div>
            )}

            <Button className="w-full" onClick={() => generate()} icon={<WandSparkles className="size-4" />} disabled={!data}>
              {locks.size ? tr("Nouvelle proposition ({0} verrouillée{1})", locks.size, locks.size > 1 ? "s" : "") : tr("Nouvelle proposition")}
            </Button>
            {editOutfit && (
              <Button className="w-full" variant="blush" disabled={!current} icon={<Bookmark className="size-4" />} onClick={updateEdited}>
                {tr("Mettre à jour « {0} »", editOutfit.name)}
              </Button>
            )}
            {planDate && (
              <Button className="w-full" variant="blush" disabled={!current} icon={<CalendarPlus className="size-4" />} onClick={planForDate}>
                {tr("Planifier pour le {0}", new Date(`${planDate}T12:00:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" }))}
              </Button>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                disabled={!current}
                icon={<Bookmark className="size-4" />}
                onClick={() => {
                  setSaveName(defaultName());
                  setSaveOpen(true);
                }}
              >
                {tr("Enregistrer")}
              </Button>
              <Button variant="blush" disabled={!current} icon={<CalendarCheck className="size-4" />} onClick={doWear}>
                {tr("Je la porte")}
              </Button>
            </div>
            {current && (
              <ButtonLink
                href={`/cabine/?pieces=${pieces.map((p) => p.id).join(",")}`}
                variant="ghost"
                className="w-full"
                icon={<PersonStanding className="size-4" />}
              >
                {tr("Essayer en cabine")}
              </ButtonLink>
            )}

            {current && (
              <div className="flex items-center justify-center gap-2" aria-label={tr("Votre avis")}>
                <Button variant="ghost" size="sm" icon={<ThumbsUp className="size-4" />} onClick={() => react("like")}>
                  {tr("J'aime")}
                </Button>
                <Button variant="ghost" size="sm" icon={<ThumbsDown className="size-4" />} onClick={() => react("dislike")}>
                  {tr("Pas mon style")}
                </Button>
              </div>
            )}

            {current && current.reasons.length > 0 && (
              <Card className="p-4">
                <p className="eyebrow mb-2 flex items-center gap-1.5">
                  <Sparkles className="size-3.5" />{" "}{tr("Pourquoi cette tenue")}
                </p>
                <ul className="space-y-1.5 text-sm" data-testid="reasons">
                  {current.reasons.map((r) => (
                    <li key={r} className="flex gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-blush-deep" />
                      {r}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  {tr("Suggestions calculées sur votre téléphone par des règles de style (couleurs, saison, formalité, variété) — pas par une IA.")}
                </p>
              </Card>
            )}
            <p className="text-center text-xs text-muted">{tr("Astuce : verrouillez une pièce pour la garder et relancez le reste.")}</p>
          </>
        )}

        {/* --- Trois idées --- */}
        {mode === "ideas" && (
          <>
            <div className="space-y-4" data-testid="ideas">
              {ideas.map((p, i) => (
                <IdeaCard key={p.signature} title={tr("Idée {0}", i + 1)} proposal={p} onChoose={() => choose(p)} />
              ))}
            </div>
            <Button variant="secondary" className="w-full" onClick={buildIdeas} icon={<WandSparkles className="size-4" />}>
              {tr("Trois nouvelles idées")}
            </Button>
          </>
        )}

        {/* --- Autour d'une pièce --- */}
        {mode === "around" && (
          <>
            <Card className="flex items-center gap-3 p-3">
              {anchor ? (
                <>
                  <PieceImage thumbId={anchor.imageThumbId} cutout={Boolean(anchor.imageCutoutId)} className="size-16 shrink-0 rounded-xl" padding="p-1.5" />
                  <div className="min-w-0 flex-1">
                    <p className="eyebrow !text-[10px]">{tr("Pièce de départ")}</p>
                    <p className="truncate font-medium" data-testid="anchor-name">
                      {anchor.name}
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center gap-3 py-2 text-sm text-muted">
                  <Target className="size-5" />{" "}{tr("Choisissez la pièce à mettre en valeur.")}
                </div>
              )}
              <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
                {anchorId ? tr("Changer") : tr("Choisir")}
              </Button>
            </Card>
            {anchor && (
              <>
                <div className="space-y-4" data-testid="around-ideas">
                  {aroundIdeas.map((p, i) => (
                    <IdeaCard key={p.signature} title={tr("Proposition {0}", i + 1)} proposal={p} onChoose={() => choose(p, anchor.slot)} />
                  ))}
                  {aroundIdeas.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted">{tr("Pas assez de pièces compatibles pour l'instant.")}</p>
                  )}
                </div>
                <Button variant="secondary" className="w-full" onClick={buildAround} icon={<WandSparkles className="size-4" />}>
                  {tr("Autres propositions")}
                </Button>
              </>
            )}
          </>
        )}
      </div>

      <ItemPickerSheet
        open={pickerOpen}
        items={data?.items.filter((i) => !i.excluded) ?? []}
        onClose={() => setPickerOpen(false)}
        onPick={(it) => {
          setAnchorId(it.id);
          setPickerOpen(false);
          setMode("around");
        }}
      />

      <BottomSheet open={saveOpen} onClose={() => setSaveOpen(false)} title={tr("Enregistrer la tenue")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            doSave();
          }}
        >
          <TextInput aria-label={tr("Nom de la tenue")} value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={60} autoFocus />
          <div className="mt-5 flex gap-3">
            <Button variant="ghost" className="flex-1" onClick={() => setSaveOpen(false)}>
              {tr("Annuler")}
            </Button>
            <Button type="submit" className="flex-1">
              {tr("Enregistrer")}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </PageTransition>
  );
}

function IdeaCard({ title, proposal, onChoose }: { title: string; proposal: Proposal; onChoose: () => void }) {
  const pieces = SLOT_ORDER.filter((s) => proposal.look[s]).map((s) => ({ ...proposal.look[s]!, slot: s }));
  return (
    <Card className="flex gap-4 p-3" data-testid="idea-card">
      <LookCollage pieces={pieces} className="w-32 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="eyebrow !text-[10px]">{title}</p>
        <ul className="mt-1 space-y-0.5 text-[12.5px]">
          {pieces.map((p) => (
            <li key={p.id} className="truncate">
              <span className="text-muted">{tr(SLOT_NAMES[p.slot])} · </span>
              {p.name}
            </li>
          ))}
        </ul>
        {proposal.reasons[0] && <p className="mt-1.5 line-clamp-2 text-[11.5px] text-mocha">{proposal.reasons[0]}</p>}
        <Button size="sm" variant="secondary" className="mt-auto self-start" onClick={onChoose} icon={<Shirt className="size-3.5" />}>
          {tr("Choisir")}
        </Button>
      </div>
    </Card>
  );
}
