"use client";

import { useState, type ReactNode } from "react";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { tr } from "@/lib/i18n";

/** Demande de confirmation avant une action importante (suppression, restauration…). */
export function ConfirmSheet({
  open,
  title,
  children,
  confirmLabel,
  danger,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}) {
  const [pending, setPending] = useState(false);
  return (
    <BottomSheet open={open} onClose={() => !pending && onCancel()} title={title}>
      <div className="text-sm leading-relaxed text-muted">{children}</div>
      <div className="mt-6 flex gap-3">
        <Button variant="ghost" className="flex-1" onClick={onCancel} disabled={pending}>
          {tr("Annuler")}
        </Button>
        <Button
          variant={danger ? "blush" : "primary"} // rose poudré : distinct sans agresser
          className="flex-1"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            try {
              await onConfirm();
            } finally {
              setPending(false);
            }
          }}
        >
          {pending ? "…" : confirmLabel}
        </Button>
      </div>
    </BottomSheet>
  );
}
