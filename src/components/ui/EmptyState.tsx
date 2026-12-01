import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** État vide élégant : icône, titre éditorial, texte et action éventuelle. */
export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <div className="mb-4 grid size-16 place-items-center rounded-full bg-sand/70 text-mocha">{icon}</div>
      <h3 className="font-display text-2xl leading-tight">{title}</h3>
      {children && <div className="mt-2 max-w-xs text-sm leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
