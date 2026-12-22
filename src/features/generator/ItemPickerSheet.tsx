"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PieceImage } from "../outfits/PieceImage";
import { SLOT_NAMES, type EngineItem } from "./engine";
import { tr } from "@/lib/i18n";

/** Choix d'une pièce du dressing (mode « autour d'une pièce »). */
export function ItemPickerSheet({
  open,
  items,
  onClose,
  onPick,
}: {
  open: boolean;
  items: EngineItem[];
  onClose: () => void;
  onPick: (item: EngineItem) => void;
}) {
  const [q, setQ] = useState("");
  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((it) => !s || it.name.toLowerCase().includes(s) || (it.subcategory ?? "").toLowerCase().includes(s));
  }, [items, q]);

  return (
    <BottomSheet open={open} onClose={onClose} title={tr("Choisir une pièce")}>
      <label className="relative mb-4 block">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-taupe" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr("Rechercher…")}
          aria-label={tr("Rechercher une pièce")}
          className="h-11 w-full rounded-full border border-linen bg-cream pr-4 pl-10 text-sm outline-none focus:border-mocha"
        />
      </label>
      <div className="-mx-5 grid max-h-[55dvh] grid-cols-3 gap-3 overflow-y-auto px-5 pb-2">
        {visible.map((it) => (
          <button key={it.id} type="button" onClick={() => onPick(it)} className="text-left" aria-label={tr("Choisir {0}", it.name)}>
            <PieceImage thumbId={it.imageThumbId} cutout={Boolean(it.imageCutoutId)} alt="" className="aspect-square rounded-xl" padding="p-2" />
            <p className="mt-1 truncate text-xs font-medium">{it.name}</p>
            <p className="truncate text-[10.5px] text-muted">{tr(SLOT_NAMES[it.slot])}</p>
          </button>
        ))}
        {visible.length === 0 && <p className="col-span-3 py-8 text-center text-sm text-muted">{tr("Aucune pièce trouvée.")}</p>}
      </div>
    </BottomSheet>
  );
}
