import { Shirt } from "lucide-react";

/** Voile affiché pendant le survol d'un vêtement, puis pendant son traitement. */
export function DropOverlay({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[65] grid place-items-center bg-cream/96 p-5" role="status" data-testid="drop-overlay">
      <div className="grid size-full max-w-lg place-items-center rounded-[var(--radius-card)] border-2 border-dashed border-mocha">
        <div className="flex flex-col items-center gap-4 px-6 text-center">
          <div className="grid size-16 place-items-center rounded-full bg-blush/70 text-ink">
            <Shirt className="size-7" strokeWidth={1.4} />
          </div>
          <p className="font-display text-2xl">{message}</p>
        </div>
      </div>
    </div>
  );
}
