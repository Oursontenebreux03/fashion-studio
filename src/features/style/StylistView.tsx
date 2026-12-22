"use client";

import { Bookmark, Lightbulb, MessageCircleHeart, Plus, Send, ThumbsDown, ThumbsUp, WandSparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useClientNow } from "@/hooks/useClientNow";
import { todayISODate } from "@/lib/utils";
import { generateOutfits, missingForOutfit, type EngineItem, type Proposal } from "../generator/engine";
import { ItemPickerSheet } from "../generator/ItemPickerSheet";
import { currentSeason, SEASON_LABELS } from "../generator/rules";
import { useEngineItems } from "../generator/useEngineItems";
import { ProposalCard } from "../outfits/ProposalCard";
import { saveOutfit } from "../outfits/repository";
import { learn } from "./dna";
import { norm, parseRequest, SUGGESTED_REQUESTS, type ParsedRequest } from "./intents";
import { OCCASIONS } from "./occasions";
import { colorLabel, wearingTips } from "./tips";
import { useStyleDNA } from "./useStyleDNA";
import { joinList, tr } from "@/lib/i18n";

interface Answer {
  request: string;
  parsed: ParsedRequest;
  item?: EngineItem;
  proposals: Proposal[];
  tips: string[];
}

/**
 * Styliste : comprend des demandes simples (par mots-clés) et propose des tenues
 * construites avec les règles du générateur et le Style DNA. Ce n'est pas une IA conversationnelle.
 */
export function StylistView({ initialQuery }: { initialQuery?: string }) {
  const data = useEngineItems();
  const dna = useStyleDNA();
  const toast = useToast();
  const now = useClientNow();
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null);
  const [pending, setPending] = useState<{ request: string; parsed: ParsedRequest } | null>(null);
  const [rated, setRated] = useState<Record<string, "like" | "dislike">>({});

  const missing = data ? missingForOutfit(data.items) : [];


  const run = (request: string, parsed: ParsedRequest, item?: EngineItem) => {
    if (!data) return;
    const season = parsed.season ?? currentSeason(now ?? new Date());
    const common = {
      items: data.items,
      season,
      // Les tenues déjà montrées ne reviennent pas avec « Autres propositions ».
      recentSignatures: new Set([...data.recentSignatures, ...(answer?.proposals.map((p) => p.signature) ?? [])]),
      recentItemUse: data.recentItemUse,
      today: todayISODate(),
      preferences: dna?.preferences,
    };
    let proposals: Proposal[] = [];
    let tips: string[] = [];
    if (parsed.kind === "with-item" || parsed.kind === "how-to-wear") {
      if (!item) return;
      proposals = generateOutfits({ ...common, locked: { [item.slot]: item }, count: Math.max(parsed.count, parsed.kind === "how-to-wear" ? 3 : 1) });
      if (parsed.kind === "how-to-wear") tips = wearingTips(item, data.items);
    } else {
      const occasion = parsed.occasionId ? OCCASIONS[parsed.occasionId] : null;
      proposals = generateOutfits({ ...common, occasion, wantedColors: parsed.colors, count: parsed.count });
    }
    setRated({});
    setUnknown(null);
    setAnswer({ request, parsed, item, proposals, tips });
  };

  const ask = (request: string) => {
    if (!data || !request.trim()) return;
    setText(request);
    const parsed = parseRequest(request, data.items.filter((i) => !i.excluded));
    if (parsed.kind === "unknown") {
      setAnswer(null);
      setUnknown(request);
      return;
    }
    if ((parsed.kind === "with-item" || parsed.kind === "how-to-wear") && !parsed.itemId) {
      setPending({ request, parsed });
      return;
    }
    run(request, parsed, parsed.itemId ? data.byId.get(parsed.itemId) : undefined);
  };

// Demande transmise dans l'URL : lancée une fois les données prêtes.
  const started = useRef(false);
  useEffect(() => {
    if (!initialQuery || started.current || !data || !dna || missing.length) return;
    started.current = true;
    ask(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lancement unique
  }, [initialQuery, data, dna, missing.length]);

  // Pièces proposées dans le sélecteur quand la demande mentionne un type (« cette veste »).
  const pickerItems = (() => {
    if (!data || !pending) return [];
    const usable = data.items.filter((i) => !i.excluded);
    const hint = pending.parsed.itemHint ? norm(pending.parsed.itemHint).replace(/s$/, "") : "";
    const matching = hint ? usable.filter((i) => norm(`${i.name} ${i.subcategory ?? ""}`).includes(hint)) : [];
    return matching.length ? matching : usable;
  })();

  const rate = async (p: Proposal, signal: "like" | "dislike") => {
    await learn(Object.values(p.look) as EngineItem[], signal);
    setRated((r) => ({ ...r, [p.signature]: signal }));
    toast.show(signal === "like" ? tr("Noté dans votre Style DNA.") : tr("Noté : moins de propositions de ce genre."));
  };

  const save = async (p: Proposal, title: string) => {
    const pieces = Object.entries(p.look).map(([slot, it]) => ({ id: it!.id, slot: slot as EngineItem["slot"] }));
    await saveOutfit({ name: title, pieces, source: "stylist" });
    await learn(Object.values(p.look) as EngineItem[], "save");
    toast.show(tr("Tenue enregistrée dans « Tenues »."));
  };

  if (data && missing.length) {
    return (
      <PageTransition>
        <PageHeader eyebrow={tr("Vos envies")} title={tr("Styliste")} />
        <EmptyState
          icon={<MessageCircleHeart className="size-7" strokeWidth={1.4} />}
          title={tr("Encore quelques pièces")}
          action={
            <ButtonLink href="/dressing/nouveau/" icon={<Plus className="size-4" />}>
              {tr("Ajouter un vêtement")}
            </ButtonLink>
          }
        >
          {tr("Le styliste compose ses tenues avec vos vêtements : ajoutez {0}.", joinList(missing))}
        </EmptyState>
      </PageTransition>
    );
  }

  const understood = answer ? describe(answer) : [];
  const titleFor = (i: number) =>
    answer?.parsed.occasionId && OCCASIONS[answer.parsed.occasionId] ? tr("{0} · idée {1}", tr(OCCASIONS[answer.parsed.occasionId].label), i + 1) : tr("Idée {0}", i + 1);

  return (
    <PageTransition>
      <PageHeader eyebrow={tr("Vos envies")} title={tr("Styliste")} />
      <div className="space-y-6 px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(text);
          }}
          className="flex gap-2"
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={tr("Ex. : une tenue pour le travail en noir")}
            aria-label={tr("Votre demande")}
            maxLength={140}
            className="h-12 min-w-0 flex-1 rounded-full border border-linen bg-ivory px-5 text-[15px] outline-none placeholder:text-taupe focus:border-mocha"
          />
          <Button type="submit" className="size-12 shrink-0 !px-0" aria-label={tr("Proposer")} disabled={!data || !text.trim()}>
            <Send className="size-4" />
          </Button>
        </form>

        <div className="flex flex-wrap gap-2" aria-label={tr("Idées de demandes")}>
          {SUGGESTED_REQUESTS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => ask(tr(r))}
              disabled={!data}
              className="rounded-2xl border border-linen bg-ivory px-3.5 py-2 text-left text-[13px] leading-snug text-mocha transition-colors hover:border-taupe"
            >
              {tr(r)}
            </button>
          ))}
        </div>

        {unknown && (
          <Card className="p-4 text-sm" role="status">
            <p className="font-medium">{tr("Je n'ai pas reconnu cette demande.")}</p>
            <p className="mt-1 leading-relaxed text-muted">
              {tr("Le styliste comprend des mots-clés : travail, rendez-vous, soirée, décontracté, chic et confortable, une saison, une couleur (« en noir »), « avec mon jean », « comment porter ma veste »… Essayez une des idées ci-dessus.")}
            </p>
          </Card>
        )}

        {answer && (
          <section className="space-y-4" aria-label={tr("Propositions")}>
            <div className="flex flex-wrap items-center gap-2" data-testid="understood">
              <span className="eyebrow">{tr("J'ai compris :")}</span>
              {understood.map((u) => (
                <Chip key={u} tone="blush">
                  {u}
                </Chip>
              ))}
            </div>

            {answer.tips.length > 0 && (
              <Card className="p-4" data-testid="tips">
                <p className="eyebrow mb-2 flex items-center gap-1.5">
                  <Lightbulb className="size-3.5" />{" "}{tr("Comment porter « {0} »", answer.item?.name)}
                </p>
                <ul className="space-y-2 text-sm leading-relaxed">
                  {answer.tips.map((t) => (
                    <li key={t} className="flex gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-blush-deep" />
                      {t}
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {answer.proposals.length === 0 && (
              <p className="py-6 text-center text-sm text-muted">{tr("Pas de tenue complète possible pour cette demande avec votre dressing actuel.")}</p>
            )}
            {answer.proposals.map((p, i) => (
              <ProposalCard
                key={p.signature}
                title={titleFor(i)}
                proposal={p}
                actions={
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={tr("J'aime cette tenue")}
                      aria-pressed={rated[p.signature] === "like"}
                      className={rated[p.signature] === "like" ? "bg-blush/70" : ""}
                      onClick={() => rate(p, "like")}
                      icon={<ThumbsUp className="size-4" />}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={tr("Pas pour moi")}
                      aria-pressed={rated[p.signature] === "dislike"}
                      className={rated[p.signature] === "dislike" ? "bg-sand" : ""}
                      onClick={() => rate(p, "dislike")}
                      icon={<ThumbsDown className="size-4" />}
                    />
                    <Button size="sm" variant="ghost" aria-label={tr("Enregistrer cette tenue")} onClick={() => save(p, titleFor(i))} icon={<Bookmark className="size-4" />} />
                  </>
                }
              />
            ))}
            {answer.proposals.length > 0 && (
              <Button variant="secondary" className="w-full" icon={<WandSparkles className="size-4" />} onClick={() => run(answer.request, answer.parsed, answer.item)}>
                {tr("Autres propositions")}
              </Button>
            )}
          </section>
        )}

        <p className="pb-2 text-center text-[11px] leading-relaxed text-muted">
          {tr("Le styliste applique des règles de mode à votre dressing et à votre Style DNA, sur ce téléphone. Ce n'est pas une intelligence artificielle conversationnelle.")}
        </p>
      </div>

      <ItemPickerSheet
        open={pending !== null}
        items={pickerItems}
        onClose={() => setPending(null)}
        onPick={(it) => {
          const p = pending!;
          setPending(null);
          run(p.request, { ...p.parsed, itemId: it.id }, it);
        }}
      />
    </PageTransition>
  );
}

function describe(a: Answer): string[] {
  const out: string[] = [];
  const p = a.parsed;
  if (p.kind === "how-to-wear") out.push(tr("Conseils de style"));
  if (a.item) out.push(tr("Avec : {0}", a.item.name));
  if (p.occasionId && OCCASIONS[p.occasionId] && p.occasionId !== "today") out.push(tr(OCCASIONS[p.occasionId].label));
  if (p.occasionId === "today") out.push(tr("Tenue du jour"));
  if (p.season) out.push(tr("Saison : {0}", tr(SEASON_LABELS[p.season])));
  for (const c of p.colors) out.push(tr("Couleur : {0}", tr(colorLabel(c)).toLowerCase()));
  out.push(tr("{0} proposition{1}", a.proposals.length || p.count, (a.proposals.length || p.count) > 1 ? "s" : ""));
  return out;
}
