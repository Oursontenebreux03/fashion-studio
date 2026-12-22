"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Dna, Footprints, Heart, RotateCcw, Sparkles, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { ChoiceChip, ToggleRow } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { getColor } from "@/lib/colors";
import { getDB } from "@/lib/db";
import { ColorDot, ColorPicker } from "../wardrobe/ColorPicker";
import { STYLES } from "../wardrobe/vocabulary";
import { resetLearning, updatePreferences, type StyleDNA } from "./dna";
import { useStyleDNA } from "./useStyleDNA";
import { tr } from "@/lib/i18n";

const top = (rec: Record<string, number>, n: number) =>
  Object.entries(rec)
    .filter(([, v]) => v > 0.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

/** Style DNA : préférences déclarées, ce que l'app a appris, pièces phares et oubliées. */
export function StyleDnaView() {
  const toast = useToast();
  const dnaData = useStyleDNA();
  const dna = dnaData?.dna;
  const [confirmReset, setConfirmReset] = useState(false);

  const wardrobe = useLiveQuery(async () => {
    const items = await getDB().items.toArray();
    const now = Date.now();
    const old = (iso: string, days: number) => now - new Date(iso).getTime() > days * 86_400_000;
    return {
      byId: new Map(items.map((i) => [i.id, i])),
      mostWorn: items.filter((i) => i.wearCount > 0).sort((a, b) => b.wearCount - a.wearCount).slice(0, 5),
      forgotten: items
        .filter((i) => !i.excluded && (i.lastWornAt ? old(i.lastWornAt, 60) : old(i.createdAt, 14)))
        .sort((a, b) => (a.lastWornAt ?? a.createdAt).localeCompare(b.lastWornAt ?? b.createdAt))
        .slice(0, 5),
      count: items.length,
    };
  });

  const set = (patch: Partial<StyleDNA>) => updatePreferences(patch);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  if (!dna) return <SubHeader backHref="/profil/" backLabel={tr("Profil")} title={tr("Style DNA")} />;

  const learnedColors = top(dna.learned.colors, 5);
  const learnedStyles = top(dna.learned.styles, 5);
  const pairs = top(dna.learned.pairs, 4)
    .map(([k, v]) => ({ names: k.split("|").map((id) => wardrobe?.byId.get(id)?.name), v }))
    .filter((p) => p.names.every(Boolean));
  const signatureStyles = [...new Set([...dna.favoriteStyles, ...learnedStyles.map(([s]) => s)])].slice(0, 3);
  const signatureColors = [...new Set([...dna.favoriteColors, ...learnedColors.map(([c]) => c)])].slice(0, 5);
  const maxColor = learnedColors[0]?.[1] ?? 1;
  const maxStyle = learnedStyles[0]?.[1] ?? 1;

  return (
    <>
      <SubHeader backHref="/profil/" backLabel={tr("Profil")} title={tr("Style DNA")} />
      <main className="page-in mx-auto max-w-lg space-y-8 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {/* Signature */}
        <Card className="relative overflow-hidden p-5" data-testid="dna-summary">
          <div className="pointer-events-none absolute -top-12 -right-12 size-40 rounded-full bg-blush/50" />
          <div className="relative">
            <p className="eyebrow flex items-center gap-1.5">
              <Dna className="size-3.5" />{" "}{tr("Votre signature")}
            </p>
            <h1 className="font-display mt-1 text-[1.9rem] leading-tight">
              {signatureStyles.length ? signatureStyles.map((s) => tr(s)).join(" · ") : tr("À découvrir")}
            </h1>
            {signatureColors.length > 0 ? (
              <div className="mt-3 flex gap-1.5">
                {signatureColors.map((c) => (
                  <ColorDot key={c} id={c} className="size-6" />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">
                {tr("Indiquez vos goûts ci-dessous, puis aimez, enregistrez et portez des tenues : votre profil se dessinera tout seul.")}
              </p>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <Counter value={dna.feedback.likes} label={tr("J'aime")} />
              <Counter value={dna.feedback.saves + dna.feedback.favorites} label={tr("Gardées")} />
              <Counter value={dna.feedback.wears} label={tr("Portées")} />
            </div>
          </div>
        </Card>

        {/* Préférences déclarées */}
        <section>
          <SectionTitle eyebrow={tr("Ce que vous aimez")} title={tr("Mes préférences")} />
          <div className="space-y-6">
            <div>
              <p className="eyebrow mb-3">{tr("Couleurs préférées")}</p>
              <ColorPicker
                label={tr("Couleurs préférées")}
                value={dna.favoriteColors}
                disabledIds={dna.avoidedColors}
                onToggle={(id) => set({ favoriteColors: toggle(dna.favoriteColors, id) })}
              />
            </div>
            <div>
              <p className="eyebrow mb-3">{tr("Couleurs à éviter")}</p>
              <ColorPicker
                label={tr("Couleurs à éviter")}
                value={dna.avoidedColors}
                disabledIds={dna.favoriteColors}
                onToggle={(id) => set({ avoidedColors: toggle(dna.avoidedColors, id) })}
              />
            </div>
            <div>
              <p className="eyebrow mb-2">{tr("Styles préférés")}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Styles préférés")}>
                {STYLES.map((s) => (
                  <ChoiceChip
                    key={s}
                    selected={dna.favoriteStyles.includes(s)}
                    disabled={dna.avoidedStyles.includes(s)}
                    onClick={() => set({ favoriteStyles: toggle(dna.favoriteStyles, s) })}
                    className="disabled:opacity-30"
                  >
                    {tr(s)}
                  </ChoiceChip>
                ))}
              </div>
            </div>
            <div>
              <p className="eyebrow mb-2">{tr("Styles à éviter")}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Styles à éviter")}>
                {STYLES.map((s) => (
                  <ChoiceChip
                    key={s}
                    selected={dna.avoidedStyles.includes(s)}
                    disabled={dna.favoriteStyles.includes(s)}
                    onClick={() => set({ avoidedStyles: toggle(dna.avoidedStyles, s) })}
                    className="disabled:opacity-30"
                  >
                    {tr(s)}
                  </ChoiceChip>
                ))}
              </div>
            </div>
            <Card className="px-4">
              <ToggleRow
                label={tr("Le confort d'abord")}
                detail={tr("Écarte les talons hauts, favorise les chaussures plates.")}
                icon={<Footprints />}
                checked={dna.comfortFirst}
                onChange={(v) => set({ comfortFirst: v })}
              />
            </Card>
          </div>
        </section>

        {/* Appris */}
        <section>
          <SectionTitle eyebrow={tr("Appris sur ce téléphone")} title={tr("Vos tendances")} />
          {learnedColors.length === 0 && learnedStyles.length === 0 ? (
            <Card className="p-4 text-sm leading-relaxed text-muted">
              {tr("Rien d'appris pour l'instant. Chaque « J'aime », tenue enregistrée, portée ou favorite affine vos suggestions ; « Pas mon style » les écarte.")}
            </Card>
          ) : (
            <Card className="space-y-4 p-4" data-testid="dna-learned">
              {learnedColors.length > 0 && (
                <div>
                  <p className="eyebrow mb-2">{tr("Couleurs")}</p>
                  {learnedColors.map(([c, v]) => (
                    <Bar key={c} label={tr(getColor(c)?.name) ?? c} ratio={v / maxColor} dot={c} />
                  ))}
                </div>
              )}
              {learnedStyles.length > 0 && (
                <div>
                  <p className="eyebrow mb-2">{tr("Styles")}</p>
                  {learnedStyles.map(([s, v]) => (
                    <Bar key={s} label={tr(s)} ratio={v / maxStyle} />
                  ))}
                </div>
              )}
              {pairs.length > 0 && (
                <div>
                  <p className="eyebrow mb-2">{tr("Associations appréciées")}</p>
                  <ul className="space-y-1 text-sm">
                    {pairs.map((p) => (
                      <li key={p.names.join("+")} className="flex items-center gap-2">
                        <Heart className="size-3.5 shrink-0 text-blush-deep" /> {p.names.join(" + ")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}
        </section>

        {/* Dressing */}
        {wardrobe && wardrobe.count > 0 && (
          <section>
            <SectionTitle eyebrow={tr("Votre dressing")} title={tr("Pièces phares & oubliées")} />
            <Card className="divide-y divide-line text-sm">
              <div className="p-4">
                <p className="eyebrow mb-2">{tr("Les plus portées")}</p>
                {wardrobe.mostWorn.length ? (
                  <ul className="space-y-1">
                    {wardrobe.mostWorn.map((i) => (
                      <li key={i.id} className="flex justify-between gap-3">
                        <Link href={`/dressing/article/?id=${i.id}`} className="truncate">
                          {i.name}
                        </Link>
                        <span className="shrink-0 text-muted">{i.wearCount}×</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted">{tr("Aucune pièce notée comme portée pour l'instant.")}</p>
                )}
              </div>
              <div className="p-4" data-testid="forgotten">
                <p className="eyebrow mb-2">{tr("À redécouvrir")}</p>
                {wardrobe.forgotten.length ? (
                  <ul className="space-y-2">
                    {wardrobe.forgotten.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-3">
                        <span className="truncate">{i.name}</span>
                        <Link href={`/generateur/?autour=${i.id}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-mocha">
                          <WandSparkles className="size-3.5" />{" "}{tr("Créer une tenue")}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted">{tr("Toutes vos pièces sont portées régulièrement.")}</p>
                )}
              </div>
            </Card>
          </section>
        )}

        <div className="space-y-3">
          <p className="flex gap-2 text-xs leading-relaxed text-muted">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            {tr("Votre Style DNA reste sur ce téléphone et fait partie de vos sauvegardes. Les points appris s'estompent doucement avec le temps pour suivre l'évolution de vos goûts.")}
          </p>
          <Button variant="ghost" className="w-full" icon={<RotateCcw className="size-4" />} onClick={() => setConfirmReset(true)}>
            {tr("Réinitialiser l'apprentissage")}
          </Button>
        </div>
      </main>

      <ConfirmSheet
        open={confirmReset}
        title={tr("Réinitialiser l'apprentissage ?")}
        confirmLabel={tr("Réinitialiser")}
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          await resetLearning();
          setConfirmReset(false);
          toast.show(tr("Apprentissage remis à zéro. Vos préférences sont conservées."));
        }}
      >
        {tr("Ce que l'app a appris de vos réactions sera effacé. Vos préférences déclarées (couleurs, styles, confort) sont conservées.")}
      </ConfirmSheet>
    </>
  );
}

function Counter({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-cream/70 px-2 py-2.5">
      <p className="font-display text-2xl leading-none">{value}</p>
      <p className="mt-1 text-[10.5px] uppercase tracking-[0.1em] text-muted">{label}</p>
    </div>
  );
}

function Bar({ label, ratio, dot }: { label: string; ratio: number; dot?: string }) {
  return (
    <div className="mb-1.5 flex items-center gap-2 text-[13px]">
      <span className="flex w-28 shrink-0 items-center gap-1.5 truncate">
        {dot && <ColorDot id={dot} />}
        {label}
      </span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-sand/70">
        <span className="block h-full rounded-full bg-mocha" style={{ width: `${Math.max(8, Math.round(ratio * 100))}%` }} />
      </span>
    </div>
  );
}
