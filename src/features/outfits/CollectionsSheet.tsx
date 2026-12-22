"use client";

import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Form";
import type { Collection } from "@/lib/db";
import { createCollection, deleteCollection, renameCollection } from "./repository";
import { tr } from "@/lib/i18n";

/** Gestion des collections : créer, renommer, supprimer. */
export function CollectionsSheet({ open, collections, onClose }: { open: boolean; collections: Collection[]; onClose: () => void }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  return (
    <BottomSheet open={open} onClose={onClose} title={tr("Mes collections")}>
      <div className="-mx-5 max-h-[50dvh] overflow-y-auto px-5">
        <ul className="divide-y divide-line">
          {collections.map((c) => (
            <li key={c.id} className="flex items-center gap-2 py-2">
              {editing?.id === c.id ? (
                <>
                  <TextInput
                    aria-label={tr("Nouveau nom")}
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    maxLength={40}
                    className="h-10"
                    autoFocus
                  />
                  <button
                    type="button"
                    aria-label={tr("Valider le nom")}
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-ivory"
                    onClick={async () => {
                      await renameCollection(c.id, editing.name);
                      setEditing(null);
                    }}
                  >
                    <Check className="size-4" />
                  </button>
                  <button type="button" aria-label={tr("Annuler")} className="grid size-9 shrink-0 place-items-center rounded-full text-muted" onClick={() => setEditing(null)}>
                    <X className="size-4" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm font-medium">{tr(c.name)}</span>
                  <button type="button" aria-label={tr("Renommer {0}", tr(c.name))} className="grid size-9 place-items-center rounded-full text-mocha hover:bg-sand" onClick={() => setEditing({ id: c.id, name: c.name })}>
                    <Pencil className="size-4" />
                  </button>
                  <button type="button" aria-label={tr("Supprimer {0}", tr(c.name))} className="grid size-9 place-items-center rounded-full text-muted hover:bg-sand" onClick={() => deleteCollection(c.id)}>
                    <Trash2 className="size-4" />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
      <form
        className="mt-4 flex gap-2 border-t border-line pt-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await createCollection(name);
          setName("");
        }}
      >
        <TextInput aria-label={tr("Nouvelle collection")} placeholder={tr("Nouvelle collection…")} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <Button type="submit" aria-label={tr("Créer la collection")} icon={<Plus className="size-4" />} />
      </form>
      <p className="mt-3 text-xs text-muted">{tr("Supprimer une collection ne supprime pas ses tenues.")}</p>
    </BottomSheet>
  );
}
