"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceChip, Field, TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useCategories } from "@/hooks/useCategories";
import { getDB, type Category, type OutfitSlot } from "@/lib/db";
import { createCategory, deleteCategory, moveCategory, SLOT_LABELS, updateCategory, type CategoryInput } from "./categories";
import { tr } from "@/lib/i18n";

/** Personnalisation des catégories : renommer, ajouter, ordonner, sous-catégories. */
export function CategoryManager() {
  const categories = useCategories();
  const counts = useLiveQuery(async () => {
    const m = new Map<string, number>();
    await getDB().items.each((it) => m.set(it.categoryId, (m.get(it.categoryId) ?? 0) + 1));
    return m;
  });
  const [editing, setEditing] = useState<Category | "new" | null>(null);

  return (
    <>
      <SubHeader
        backHref="/dressing/"
        backLabel={tr("Dressing")}
        title={tr("Catégories")}
        action={
          <Button size="sm" variant="secondary" onClick={() => setEditing("new")} icon={<Plus className="size-4" />} aria-label={tr("Nouvelle catégorie")} />
        }
      />
      <main className="page-in mx-auto max-w-lg px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        <p className="mb-4 text-sm leading-relaxed text-muted">
          {tr("Touchez une catégorie pour la renommer ou modifier ses types. Les flèches changent l'ordre d'affichage.")}
        </p>
        <Card className="divide-y divide-line">
          {categories?.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2 py-1 pr-2 pl-4">
              <button type="button" className="min-w-0 flex-1 py-2.5 text-left" onClick={() => setEditing(c)}>
                <p className="font-medium">
                  {tr(c.name)} <span className="text-xs font-normal text-muted">· {counts?.get(c.id) ?? 0}</span>
                </p>
                <p className="truncate text-xs text-muted">
                  {tr(SLOT_LABELS[c.slot])} — {c.subcategories.map((s) => tr(s)).join(", ") || tr("aucun type")}
                </p>
              </button>
              <div className="flex flex-col">
                <button type="button" aria-label={tr("Monter {0}", tr(c.name))} disabled={i === 0} onClick={() => moveCategory(c.id, -1)} className="grid size-7 place-items-center text-mocha disabled:opacity-20">
                  <ChevronUp className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={tr("Descendre {0}", tr(c.name))}
                  disabled={i === (categories?.length ?? 0) - 1}
                  onClick={() => moveCategory(c.id, 1)}
                  className="grid size-7 place-items-center text-mocha disabled:opacity-20"
                >
                  <ChevronDown className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </Card>
        <Button variant="secondary" className="mt-4 w-full" onClick={() => setEditing("new")} icon={<Plus className="size-4" />}>
          {tr("Nouvelle catégorie")}
        </Button>
      </main>

      {editing && (
        <CategorySheet
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          itemCount={editing === "new" ? 0 : (counts?.get(editing.id) ?? 0)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function CategorySheet({ category, itemCount, onClose }: { category: Category | null; itemCount: number; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(category?.name ?? "");
  const [slot, setSlot] = useState<OutfitSlot>(category?.slot ?? "accessory");
  const [subs, setSubs] = useState<string[]>(category?.subcategories ?? []);
  const [newSub, setNewSub] = useState("");
  const [error, setError] = useState<string | null>(null);

  const addSub = () => {
    const s = newSub.trim();
    if (s && !subs.some((x) => x.toLowerCase() === s.toLowerCase())) setSubs([...subs, s]);
    setNewSub("");
  };

  const save = async () => {
    if (!name.trim()) return setError(tr("Donnez un nom à la catégorie."));
    const input: CategoryInput = { name, slot, subcategories: newSub.trim() ? [...subs, newSub] : subs };
    if (category) await updateCategory(category.id, input);
    else await createCategory(input);
    toast.show(category ? tr("Catégorie mise à jour.") : tr("Catégorie créée."));
    onClose();
  };

  const remove = async () => {
    if (!category) return;
    try {
      await deleteCategory(category.id);
      toast.show(tr("Catégorie supprimée."));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Suppression impossible."));
    }
  };

  return (
    <BottomSheet open onClose={onClose} title={category ? tr("Modifier la catégorie") : tr("Nouvelle catégorie")}>
      <div className="-mx-5 max-h-[64dvh] space-y-5 overflow-y-auto px-5 pb-1">
        <Field label={tr("Nom")} htmlFor="cat-name">
          <TextInput id="cat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </Field>
        <Field label={tr("Rôle dans une tenue")} hint={tr("Permet au générateur de savoir comment associer ces pièces.")}>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(SLOT_LABELS) as OutfitSlot[]).map((s) => (
              <ChoiceChip key={s} selected={slot === s} onClick={() => setSlot(s)}>
                {tr(SLOT_LABELS[s])}
              </ChoiceChip>
            ))}
          </div>
        </Field>
        <Field label={tr("Types (sous-catégories)")}>
          <div className="flex flex-wrap gap-2">
            {subs.map((s) => (
              <span key={s} className="inline-flex h-9 items-center gap-1 rounded-full border border-linen bg-ivory pr-1.5 pl-3.5 text-[13px]">
                {tr(s)}
                <button type="button" aria-label={tr("Retirer {0}", tr(s))} onClick={() => setSubs(subs.filter((x) => x !== s))} className="grid size-6 place-items-center rounded-full text-muted hover:bg-sand">
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <TextInput
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSub();
                }
              }}
              placeholder={tr("Ajouter un type…")}
              aria-label={tr("Nouveau type")}
              maxLength={30}
            />
            <Button variant="secondary" onClick={addSub} aria-label={tr("Ajouter le type")} icon={<Plus className="size-4" />} />
          </div>
        </Field>
        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</p>}
        {category && (
          <button type="button" onClick={remove} className="text-sm font-medium text-danger disabled:opacity-40" disabled={itemCount > 0}>
            {tr("Supprimer la catégorie")}
            {itemCount > 0 && <span className="block text-xs font-normal text-muted">{tr("Impossible : elle contient {0} vêtement{1}.", itemCount, itemCount > 1 ? "s" : "")}</span>}
          </button>
        )}
      </div>
      <div className="mt-4 flex gap-3 border-t border-line pt-4">
        <Button variant="ghost" className="flex-1" onClick={onClose}>
          {tr("Annuler")}
        </Button>
        <Button className="flex-1" onClick={save}>
          {tr("Enregistrer")}
        </Button>
      </div>
    </BottomSheet>
  );
}
