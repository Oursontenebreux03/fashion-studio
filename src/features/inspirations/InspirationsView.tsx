"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Check, Flag, Trophy, WandSparkles, X } from "lucide-react";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { getDB } from "@/lib/db";
import { todayISODate } from "@/lib/utils";
import { useEngineItems } from "../generator/useEngineItems";
import { LookCollage } from "../outfits/LookCollage";
import { ColorDot } from "../wardrobe/ColorPicker";
import { COLOR_PAIRINGS, countWithColors, LOOK_IDEAS, matchLook } from "./catalog";
import {
  abandonChallenge,
  CHALLENGE_INFO,
  completeChallenge,
  describe,
  prepareChallenge,
  progressOf,
  startChallenge,
  type ChallengesState,
  type ChallengeType,
} from "./challenges";

type Tab = "colors" | "looks" | "challenges";

/** Inspirations : associations de couleurs, idées de looks, défis de style. */
export function InspirationsView() {
  const toast = useToast();
  const engine = useEngineItems();
  const [tab, setTab] = useState<Tab>("colors");
  const state = useLiveQuery(async () => {
    const db = getDB();
    const [ch, log] = await Promise.all([db.settings.get("challenges"), db.wearLog.toArray()]);
    return { challenges: (ch?.value as ChallengesState | undefined) ?? { active: [], completed: [] }, log };
  });

  const items = engine?.items ?? [];

  return (
    <>
      <SubHeader backHref="/" backLabel="Accueil" title="Inspirations" />
      <main className="page-in mx-auto max-w-lg space-y-5 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        <Segmented<Tab>
          label="Rubrique"
          value={tab}
          onChange={setTab}
          options={[
            { value: "colors", label: "Couleurs" },
            { value: "looks", label: "Looks" },
            { value: "challenges", label: "Défis" },
          ]}
        />

        {tab === "colors" && (
          <div className="space-y-3" data-testid="pairings">
            {COLOR_PAIRINGS.map((p) => {
              const n = countWithColors(items, p.colors);
              return (
                <Card key={p.id} className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex -space-x-2">
                      {p.colors.map((c) => (
                        <ColorDot key={c} id={c} className="size-8 ring-2 ring-ivory" />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{p.title}</p>
                      <p className="text-xs text-muted">{n ? `${n} pièce${n > 1 ? "s" : ""} de votre dressing` : "Aucune pièce de ces couleurs pour l'instant"}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-mocha">{p.note}</p>
                  {n > 0 && (
                    <ButtonLink size="sm" variant="secondary" className="mt-3" href={`/styliste/?q=${encodeURIComponent(p.request)}`} icon={<WandSparkles className="size-4" />}>
                      Essayer avec mon dressing
                    </ButtonLink>
                  )}
                </Card>
              );
            })}
          </div>
        )}

        {tab === "looks" && (
          <div className="space-y-3" data-testid="look-ideas">
            {LOOK_IDEAS.map((idea) => {
              const { found, missing } = matchLook(idea, items);
              const complete = missing.length === 0;
              return (
                <Card key={idea.id} className="p-4" data-testid="look-idea">
                  <div className="flex gap-3">
                    {found.length > 0 && <LookCollage pieces={found.map((f) => f.item)} className="w-20 shrink-0 rounded-xl" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{idea.title}</p>
                      <p className="text-xs leading-relaxed text-muted">{idea.note}</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 text-[12.5px]">
                    {idea.parts.map((part) => {
                      const hit = found.find((f) => f.part === part);
                      return (
                        <li key={part.label} className="flex items-center gap-2">
                          {hit ? <Check className="size-3.5 text-success" /> : <X className="size-3.5 text-taupe" />}
                          <span className="text-muted">{part.label} :</span>
                          <span className={hit ? "" : "text-taupe"}>{hit ? hit.item.name : "à trouver"}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {complete ? (
                    <ButtonLink size="sm" className="mt-3" href={`/generateur/?tenue=${found.map((f) => f.item.id).join(",")}`} icon={<WandSparkles className="size-4" />}>
                      Composer ce look
                    </ButtonLink>
                  ) : (
                    <p className="mt-3 text-[11.5px] text-muted">Il vous manque : {missing.map((m) => m.label.toLowerCase()).join(", ")}.</p>
                  )}
                </Card>
              );
            })}
          </div>
        )}

        {tab === "challenges" && state && (
          <div className="space-y-6" data-testid="challenges">
            {state.challenges.active.length > 0 && (
              <section className="space-y-3">
                <p className="eyebrow">En cours</p>
                {state.challenges.active.map((c) => {
                  const p = Math.min(c.target, progressOf(c, state.log, engine?.byId ?? new Map()));
                  const done = p >= c.target;
                  return (
                    <Card key={c.id} className="p-4" data-testid="active-challenge">
                      <p className="font-medium">{CHALLENGE_INFO[c.type].title}</p>
                      <p className="text-sm text-muted">{describe(c, engine?.byId ?? new Map())}</p>
                      <div className="mt-3 flex items-center gap-3">
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-sand/70">
                          <span className="block h-full rounded-full bg-mocha transition-all" style={{ width: `${(p / c.target) * 100}%` }} />
                        </span>
                        <span className="text-xs tabular-nums text-muted" data-testid="challenge-progress">
                          {p}/{c.target}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {done ? (
                          <Button
                            size="sm"
                            variant="blush"
                            icon={<Trophy className="size-4" />}
                            onClick={async () => {
                              await completeChallenge(c);
                              toast.show("Bravo, défi relevé !");
                            }}
                          >
                            Valider le défi
                          </Button>
                        ) : (
                          c.itemId && (
                            <ButtonLink size="sm" variant="secondary" href={`/generateur/?autour=${c.itemId}`} icon={<WandSparkles className="size-4" />}>
                              Créer une tenue
                            </ButtonLink>
                          )
                        )}
                        <Button size="sm" variant="ghost" onClick={() => abandonChallenge(c.id)}>
                          Abandonner
                        </Button>
                      </div>
                      {!done && <p className="mt-2 text-[11px] text-muted">La progression se met à jour quand vous notez une tenue « portée ».</p>}
                    </Card>
                  );
                })}
              </section>
            )}

            <section className="space-y-3">
              <p className="eyebrow">À relever</p>
              {(Object.keys(CHALLENGE_INFO) as ChallengeType[])
                .filter((t) => !state.challenges.active.some((a) => a.type === t))
                .map((t) => (
                  <Card key={t} className="flex items-center gap-3 p-4">
                    <Flag className="size-5 shrink-0 text-mocha" strokeWidth={1.5} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{CHALLENGE_INFO[t].title}</p>
                      <p className="text-xs text-muted">{CHALLENGE_INFO[t].pitch}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Relever : ${CHALLENGE_INFO[t].title}`}
                      disabled={!engine || items.length === 0}
                      onClick={async () => {
                        const c = prepareChallenge(t, items, todayISODate());
                        if (!c) return toast.show("Pas encore assez de pièces pour ce défi.");
                        await startChallenge(c);
                        toast.show("Défi lancé !");
                      }}
                    >
                      Relever
                    </Button>
                  </Card>
                ))}
            </section>

            {state.challenges.completed.length > 0 && (
              <section>
                <p className="eyebrow mb-2">
                  <Trophy className="mr-1 inline size-3.5" /> Défis réussis ({state.challenges.completed.length})
                </p>
                <Card className="divide-y divide-line text-sm">
                  {state.challenges.completed.slice(0, 10).map((c) => (
                    <p key={c.id} className="flex justify-between px-4 py-2.5">
                      <span>{c.title}</span>
                      <span className="text-xs text-muted">{new Date(c.completedAt).toLocaleDateString("fr-FR")}</span>
                    </p>
                  ))}
                </Card>
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}
