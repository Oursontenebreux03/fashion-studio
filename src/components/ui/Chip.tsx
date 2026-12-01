import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Pastille (filtres, étiquettes, statuts). */
export function Chip({
  active,
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { active?: boolean; tone?: "neutral" | "blush" | "success" }) {
  const tones = {
    neutral: active ? "bg-ink text-ivory border-ink" : "bg-ivory text-mocha border-linen",
    blush: "bg-blush/70 text-ink border-blush",
    success: "bg-success/12 text-success border-success/30",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
