"use client";

import { Camera, Scissors } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { GENERAL_TIPS, guideFor, type Picto } from "./guide";
import type { Zone } from "./placement";
import { tr } from "@/lib/i18n";

/** Guide photo + détourage d'un type d'article, pour un bon rendu en cabine d'essayage. */
export function PhotoGuideSheet({ open, zone, onClose }: { open: boolean; zone: Zone; onClose: () => void }) {
  const g = guideFor(zone);
  return (
    <BottomSheet open={open} onClose={onClose} title={tr("Photo pour la cabine")}>
      <div className="-mx-5 max-h-[68dvh] space-y-4 overflow-y-auto px-5 pb-2" data-testid="photo-guide">
        <div className="flex items-center gap-4">
          <div className="grid size-28 shrink-0 place-items-center rounded-2xl bg-sand/60 text-mocha">
            <PictoSvg picto={g.picto} />
          </div>
          <div>
            <p className="font-display text-xl leading-tight">{tr(g.title)}</p>
            <p className="mt-1 text-xs text-muted">{tr("Seulement si vous voulez faire porter cette pièce à votre personnage.")}</p>
          </div>
        </div>
        <section>
          <p className="eyebrow mb-1.5 flex items-center gap-1.5">
            <Camera className="size-3.5" />{" "}{tr("La photo")}
          </p>
          <ul className="space-y-1.5 text-sm leading-relaxed">
            {g.photo.map((t) => (
              <Li key={t}>{tr(t)}</Li>
            ))}
          </ul>
        </section>
        <section>
          <p className="eyebrow mb-1.5 flex items-center gap-1.5">
            <Scissors className="size-3.5" />{" "}{tr("Le détourage")}
          </p>
          <ul className="space-y-1.5 text-sm leading-relaxed">
            {g.cutout.map((t) => (
              <Li key={t}>{tr(t)}</Li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl bg-cream/80 p-3">
          <p className="eyebrow mb-1.5">{tr("Dans tous les cas")}</p>
          <ul className="space-y-1 text-xs leading-relaxed text-muted">
            {GENERAL_TIPS.map((t) => (
              <li key={t}>• {tr(t)}</li>
            ))}
          </ul>
        </section>
      </div>
    </BottomSheet>
  );
}

function Li({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-blush-deep" />
      <span>{children}</span>
    </li>
  );
}

/** Pictogrammes : la pose idéale de la pièce sur la photo. */
function PictoSvg({ picto }: { picto: Picto }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const angle = <path d="M 60 30 L 60 104 M 60 30 L 92 100" stroke="#c4497a" strokeWidth="1.6" strokeDasharray="4 4" fill="none" />;
  const shapes: Record<Picto, React.ReactNode> = {
    top: (
      <>
        {angle}
        <path {...common} d="M 46 24 Q 60 32 74 24 L 82 28 L 100 92 L 90 95 L 78 52 L 78 104 L 42 104 L 42 52 L 30 95 L 20 92 L 38 28 Z" />
      </>
    ),
    outerwear: (
      <>
        {angle}
        <path {...common} d="M 46 22 L 60 40 L 74 22 L 84 28 L 102 98 L 90 100 L 80 56 L 80 108 L 62 108 L 60 44 L 58 108 L 40 108 L 40 56 L 30 100 L 18 98 L 36 28 Z" />
      </>
    ),
    pants: <path {...common} d="M 38 16 L 82 16 L 88 104 L 66 104 L 60 44 L 54 104 L 32 104 Z" />,
    shorts: <path {...common} d="M 34 30 L 86 30 L 92 82 L 66 84 L 60 54 L 54 84 L 28 82 Z" />,
    skirt: <path {...common} d="M 42 24 L 78 24 L 98 98 L 22 98 Z" />,
    dress: <path {...common} d="M 48 14 Q 60 22 72 14 L 76 18 L 72 44 L 98 108 L 22 108 L 48 44 L 44 18 Z" />,
    shoes: (
      <>
        <path {...common} d="M 22 92 Q 20 54 34 50 Q 48 54 48 92 Q 36 98 22 92 Z" />
        <path {...common} d="M 72 92 Q 72 54 86 50 Q 100 54 98 92 Q 86 98 72 92 Z" />
        <path d="M 14 100 L 106 100" stroke="#c4497a" strokeWidth="1.6" strokeDasharray="4 4" />
      </>
    ),
    bag: (
      <>
        <path {...common} d="M 26 54 L 94 54 L 100 104 L 20 104 Z" />
        <path {...common} d="M 40 54 Q 40 20 60 20 Q 80 20 80 54" />
      </>
    ),
    hat: (
      <>
        <path {...common} d="M 40 70 Q 40 34 60 34 Q 80 34 80 70" />
        <path {...common} d="M 16 72 Q 60 84 104 72 Q 60 62 16 72 Z" />
      </>
    ),
    glasses: (
      <>
        <circle {...common} cx="38" cy="60" r="16" />
        <circle {...common} cx="82" cy="60" r="16" />
        <path {...common} d="M 54 58 Q 60 52 66 58" />
      </>
    ),
    necklace: (
      <>
        <path {...common} d="M 26 22 Q 26 86 60 92 Q 94 86 94 22" />
        <circle {...common} cx="60" cy="98" r="6" />
      </>
    ),
    belt: (
      <>
        <rect {...common} x="10" y="50" width="100" height="20" rx="4" />
        <rect {...common} x="50" y="46" width="20" height="28" rx="3" />
      </>
    ),
    watch: (
      <>
        <rect {...common} x="50" y="10" width="20" height="100" rx="6" />
        <circle {...common} cx="60" cy="60" r="16" fill="#f6f0e7" />
      </>
    ),
    small: (
      <>
        <circle {...common} cx="60" cy="62" r="22" />
        <circle {...common} cx="60" cy="36" r="5" />
      </>
    ),
    scarf: <path {...common} d="M 34 22 Q 60 44 86 22 M 46 34 L 40 100 L 54 96 L 58 40 M 66 38 L 72 104 L 84 100 L 74 30" />,
  };
  return (
    <svg viewBox="0 0 120 120" className="size-24" aria-hidden="true">
      {shapes[picto]}
    </svg>
  );
}
