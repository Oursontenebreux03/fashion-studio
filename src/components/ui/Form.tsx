"use client";

import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const inputBase =
  "w-full rounded-2xl border border-linen bg-ivory px-4 text-[15px] text-ink outline-none transition-colors placeholder:text-taupe focus:border-mocha";

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="eyebrow mb-2 block">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputBase, "h-12", className)} {...props} />;
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputBase, "min-h-24 py-3 leading-relaxed", className)} {...props} />;
}

/** Pastille sélectionnable (choix simple ou multiple). */
export function ChoiceChip({
  selected,
  children,
  className,
  ...props
}: ComponentProps<"button"> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
        selected ? "border-ink bg-ink text-ivory" : "border-linen bg-ivory text-mocha hover:border-taupe",
        className,
      )}
      {...props}
    >
      {selected && <Check className="size-3.5" strokeWidth={2.2} />}
      {children}
    </button>
  );
}

/** Ligne avec interrupteur (favori, exclusion…). */
export function ToggleRow({
  label,
  detail,
  checked,
  onChange,
  icon,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 py-3 text-left"
    >
      {icon && <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sand/70 text-mocha [&>svg]:size-4">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {detail && <span className="block text-xs text-muted">{detail}</span>}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-ink" : "bg-linen")}>
        <span
          className={cn(
            "absolute top-1 size-5 rounded-full bg-ivory shadow transition-transform",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </span>
    </button>
  );
}
