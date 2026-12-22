"use client";

import { Ban, Lock, LockOpen, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import type { OutfitSlot } from "@/lib/db";
import { cn } from "@/lib/utils";
import { PieceImage } from "../outfits/PieceImage";
import { SLOT_NAMES, SLOT_ORDER, type EngineItem, type Look } from "./engine";
import { tr } from "@/lib/i18n";

const OPTIONAL: OutfitSlot[] = ["outerwear", "bag", "accessory"];

/**
 * Planche de tenue : une vignette par pièce, avec verrouillage, changement,
 * exclusion et (pour les pièces facultatives) retrait.
 */
export function LookBoard({
  look,
  locks,
  onToggleLock,
  onChange,
  onExclude,
  onRemove,
}: {
  look: Look;
  locks: Set<OutfitSlot>;
  onToggleLock: (slot: OutfitSlot) => void;
  onChange: (slot: OutfitSlot) => void;
  onExclude: (item: EngineItem, slot: OutfitSlot) => void;
  onRemove: (slot: OutfitSlot) => void;
}) {
  const slots = SLOT_ORDER.filter((s) => look[s]);
  return (
    <div className="grid grid-cols-2 gap-3" data-testid="look-board">
      {slots.map((slot) => {
        const it = look[slot]!;
        const locked = locks.has(slot);
        const name = tr(SLOT_NAMES[slot]).toLowerCase();
        return (
          <div key={slot} className={cn("rounded-[1.2rem] border bg-ivory p-1.5 transition-colors", locked ? "border-ink" : "border-line")} data-testid={`piece-${slot}`}>
            <Link href={`/dressing/article/?id=${it.id}`} className="block">
              <PieceImage thumbId={it.imageThumbId} cutout={Boolean(it.imageCutoutId)} alt={it.name} className="aspect-square rounded-[0.9rem]" />
            </Link>
            <div className="px-1.5 pt-2">
              <p className="eyebrow !text-[10px]">{tr(SLOT_NAMES[slot])}</p>
              <p className="truncate text-[13px] font-medium" data-testid={`piece-name-${slot}`}>
                {it.name}
              </p>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <IconButton
                label={locked ? tr("Déverrouiller {0}", name) : tr("Verrouiller {0}", name)}
                pressed={locked}
                onClick={() => onToggleLock(slot)}
                className={locked ? "bg-ink text-ivory hover:bg-ink" : ""}
              >
                {locked ? <Lock /> : <LockOpen />}
              </IconButton>
              <IconButton label={tr("Changer {0}", name)} onClick={() => onChange(slot)} disabled={locked}>
                <RefreshCw />
              </IconButton>
              <IconButton label={tr("Exclure {0}", it.name)} onClick={() => onExclude(it, slot)} disabled={locked}>
                <Ban />
              </IconButton>
              {OPTIONAL.includes(slot) ? (
                <IconButton label={tr("Retirer {0}", name)} onClick={() => onRemove(slot)}>
                  <X />
                </IconButton>
              ) : (
                <span className="size-9" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function IconButton({
  label,
  children,
  pressed,
  className,
  ...props
}: React.ComponentProps<"button"> & { label: string; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        "grid size-9 place-items-center rounded-full text-mocha transition-colors hover:bg-sand/70 disabled:opacity-25 [&>svg]:size-[17px] [&>svg]:stroke-[1.7]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
