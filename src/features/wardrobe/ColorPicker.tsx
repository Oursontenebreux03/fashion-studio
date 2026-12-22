"use client";

import { Check } from "lucide-react";
import { COLORS, swatchStyle } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/** Grille de pastilles de couleur. `multiple` : sélection de plusieurs couleurs. */
export function ColorPicker({
  value,
  onToggle,
  label,
  disabledIds = [],
}: {
  value: string[];
  onToggle: (id: string) => void;
  label: string;
  disabledIds?: string[];
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-7 gap-x-2 gap-y-3">
      {COLORS.map((c) => {
        const selected = value.includes(c.id);
        const disabled = disabledIds.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            title={tr(c.name)}
            aria-label={tr(c.name)}
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onToggle(c.id)}
            className="flex flex-col items-center gap-1 disabled:opacity-25"
          >
            <span
              className={cn(
                "grid size-9 place-items-center rounded-full border transition-shadow",
                selected ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-cream" : "border-black/10",
              )}
              style={swatchStyle(c.id)}
            >
              {selected && (
                <Check className="size-4 text-white mix-blend-difference" strokeWidth={2.5} />
              )}
            </span>
            <span className="w-full truncate text-center text-[9.5px] leading-tight text-muted">{tr(c.name)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Petite pastille d'affichage. */
export function ColorDot({ id, className }: { id: string; className?: string }) {
  return <span className={cn("inline-block size-3 shrink-0 rounded-full border border-black/10", className)} style={swatchStyle(id)} />;
}
