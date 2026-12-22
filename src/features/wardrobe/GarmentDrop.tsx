"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { EMPTY_DROP_MESSAGE, useImageDrop } from "@/hooks/useImageDrop";
import { DropOverlay } from "./DropOverlay";
import { loadFilters } from "./filters";
import { addDroppedImage, type QuickItem } from "./quickAdd";
import { QuickItemSheet } from "./QuickItemSheet";
import { tr } from "@/lib/i18n";

/**
 * Dépôt direct dans le dressing, depuis n'importe quelle page : le vêtement glissé depuis Photos
 * est enregistré aussitôt. Le formulaire d'ajout / modification gère lui-même ses dépôts.
 */
export function GarmentDrop() {
  const pathname = usePathname() || "/";
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [item, setItem] = useState<QuickItem | null>(null);
  const [open, setOpen] = useState(false);
  const inForm = /^\/dressing\/(nouveau|modifier)/.test(pathname);

  const onFiles = async (files: File[]) => {
    setBusy(true);
    setOpen(false);
    // Dans le dressing filtré sur une catégorie, le vêtement y est rangé directement.
    const categoryId = /^\/dressing\/?$/.test(pathname) ? loadFilters().categoryId : null;
    const added: QuickItem[] = [];
    let failure: string | null = null;
    for (const file of files) {
      try {
        added.push(await addDroppedImage(file, categoryId));
      } catch (e) {
        failure = e instanceof Error ? e.message : tr("Ce vêtement n'a pas pu être ajouté.");
      }
    }
    setBusy(false);
    if (failure) toast.show(failure);
    if (added.length === 1) {
      setItem(added[0]);
      setOpen(true);
    } else if (added.length > 1) toast.show(tr("{0} vêtements ajoutés à votre dressing.", added.length));
  };

  const over = useImageDrop({ enabled: !inForm && !busy, onFiles, onEmpty: () => toast.show(tr(EMPTY_DROP_MESSAGE)) });

  return (
    <>
      <DropOverlay message={busy ? tr("Ajout du vêtement…") : over ? tr("Relâchez pour l'ajouter à votre dressing") : null} />
      {item && <QuickItemSheet key={item.id} item={item} open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
