import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Carte visuelle de base : surface ivoire, coins doux, ombre légère. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-line bg-ivory shadow-[var(--shadow-soft)]",
        className,
      )}
      {...props}
    />
  );
}

/** Titre de section : petit sur-titre + titre éditorial. */
export function SectionTitle({
  eyebrow,
  title,
  action,
  className,
}: {
  eyebrow?: string;
  title: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-3", className)}>
      <div>
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="font-display text-[1.6rem] leading-none">{title}</h2>
      </div>
      {action}
    </div>
  );
}
