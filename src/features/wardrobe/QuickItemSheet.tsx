"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { ChoiceChip, Field, TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useCategories } from "@/hooks/useCategories";
import { useBlobUrl } from "@/hooks/useImageUrl";
import type { Season } from "@/lib/db";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./ColorPicker";
import type { QuickItem } from "./quickAdd";
import { deleteItem, suggestName, updateItem, type ItemFields } from "./repository";
import { SEASONS } from "./vocabulary";

/**
 * Compléments facultatifs d'un vêtement qui vient d'être déposé.
 * Il est déjà enregistré : chaque réglage est sauvegardé aussitôt, on peut fermer à tout moment.
 */
export function QuickItemSheet({ item, open, onClose }: { item: QuickItem; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const categories = useCategories();
  const url = useBlobUrl(item.preview);
  const [fields, setFields] = useState(item.fields);
  const [nameTouched, setNameTouched] = useState(false);
  // Écritures l'une après l'autre : la dernière saisie est toujours celle qui reste.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const suggested = suggestName(fields.subcategory, fields.primaryColor);
  const category = categories?.find((c) => c.id === fields.categoryId);

  const change = (patch: Partial<ItemFields>, touched = nameTouched) => {
    const next = { ...fields, ...patch };
    const auto = suggestName(next.subcategory, next.primaryColor);
    if (!touched) next.name = auto;
    setFields(next);
    const saved = { ...next, name: next.name.trim() || auto };
    queue.current = queue.current
      .then(() => updateItem(item.id, saved, {}))
      .catch((e) => toast.show(e instanceof Error ? e.message : "Enregistrement impossible."));
  };

  const undo = async () => {
    onClose();
    await queue.current;
    await deleteItem(item.id);
    toast.show("Ajout annulé.");
  };

  const openFull = async () => {
    await queue.current;
    onClose();
    router.push(`/dressing/modifier/?id=${item.id}`);
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Ajouté à votre dressing">
      <div className="-mx-5 max-h-[62dvh] space-y-5 overflow-y-auto px-5 pb-2">
        <div className="flex items-center gap-4">
          <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-sand/60">
            {url && (
              // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
              <img src={url} alt="Vêtement ajouté" className={cn("size-full object-contain", item.isCutout && "p-2 drop-shadow-md")} />
            )}
          </div>
          <p className="text-sm leading-relaxed text-muted">
            {item.isCutout
              ? "C'est enregistré. Précisez la catégorie si besoin, le reste peut attendre."
              : "C'est enregistré avec son fond : ouvrez la fiche complète pour le détourer."}
          </p>
        </div>

        <Field label="Catégorie">
          <div className="flex flex-wrap gap-2">
            {categories?.map((c) => (
              <ChoiceChip key={c.id} selected={c.id === fields.categoryId} onClick={() => change({ categoryId: c.id, subcategory: undefined })}>
                {c.name}
              </ChoiceChip>
            ))}
          </div>
        </Field>

        {category && category.subcategories.length > 0 && (
          <Field label="Type">
            <div className="flex flex-wrap gap-2">
              {category.subcategories.map((s) => (
                <ChoiceChip key={s} selected={fields.subcategory === s} onClick={() => change({ subcategory: fields.subcategory === s ? undefined : s })}>
                  {s}
                </ChoiceChip>
              ))}
            </div>
          </Field>
        )}

        <Field label="Nom" htmlFor="quick-name">
          <TextInput
            id="quick-name"
            value={nameTouched ? fields.name : ""}
            placeholder={suggested}
            maxLength={60}
            onChange={(e) => {
              setNameTouched(true);
              change({ name: e.target.value }, true);
            }}
          />
        </Field>

        <Field label="Couleur principale" hint="Détectée automatiquement — modifiable.">
          <ColorPicker
            label="Couleur principale"
            value={[fields.primaryColor]}
            onToggle={(id) => change({ primaryColor: id, secondaryColors: fields.secondaryColors.filter((c) => c !== id) })}
          />
        </Field>

        <Field label="Marque (facultatif)" htmlFor="quick-brand">
          <TextInput id="quick-brand" value={fields.brand ?? ""} maxLength={40} onChange={(e) => change({ brand: e.target.value })} />
        </Field>

        <Field label="Saisons (facultatif)">
          <div className="flex flex-wrap gap-2">
            {SEASONS.map((s) => (
              <ChoiceChip
                key={s.id}
                selected={fields.seasons.includes(s.id)}
                onClick={() => change({ seasons: fields.seasons.includes(s.id) ? fields.seasons.filter((x: Season) => x !== s.id) : [...fields.seasons, s.id] })}
              >
                {s.label}
              </ChoiceChip>
            ))}
          </div>
        </Field>

        <div className="flex justify-between">
          <Button variant="ghost" size="sm" onClick={undo}>
            Annuler l&apos;ajout
          </Button>
          <Button variant="ghost" size="sm" onClick={openFull}>
            Fiche complète
          </Button>
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <Button className="w-full" onClick={onClose}>
          Terminé
        </Button>
      </div>
    </BottomSheet>
  );
}
