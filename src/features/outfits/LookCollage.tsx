"use client";

import type { OutfitSlot } from "@/lib/db";
import { cn } from "@/lib/utils";
import { PieceImage } from "./PieceImage";

export interface CollagePiece {
  id: string;
  slot: OutfitSlot;
  name: string;
  imageThumbId?: string;
  imageCutoutId?: string;
}

const PRIORITY: OutfitSlot[] = ["top", "onepiece", "bottom", "shoes", "outerwear", "bag", "accessory"];

/** Aperçu compact d'une tenue : jusqu'à 4 pièces en mosaïque. */
export function LookCollage({ pieces, className }: { pieces: CollagePiece[]; className?: string }) {
  const shown = [...pieces].sort((a, b) => PRIORITY.indexOf(a.slot) - PRIORITY.indexOf(b.slot)).slice(0, 4);
  return (
    <div className={cn("grid aspect-square grid-cols-2 gap-1 overflow-hidden rounded-[1.1rem] bg-line", className)}>
      {shown.map((p) => (
        <PieceImage key={p.id} thumbId={p.imageThumbId} cutout={Boolean(p.imageCutoutId)} alt={p.name} padding="p-2" />
      ))}
      {Array.from({ length: 4 - shown.length }, (_, i) => (
        <div key={`empty-${i}`} className="bg-sand/40" />
      ))}
    </div>
  );
}
