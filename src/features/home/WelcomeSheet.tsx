"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { updateProfile } from "@/lib/db";

/** Premier lancement : présentation et prénom (facultatif). */
export function WelcomeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const finish = async (firstName: string) => {
    setSaving(true);
    try {
      await updateProfile({ firstName: firstName.trim(), onboarded: true });
    } finally {
      setSaving(false);
      onClose();
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Bienvenue dans votre studio">
      <p className="mb-5 text-sm leading-relaxed text-muted">
        Votre dressing est enregistré uniquement sur ce téléphone : pas de compte, pas de cloud, et l&apos;application
        fonctionne même sans connexion.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          finish(name);
        }}
      >
        <label htmlFor="welcome-name" className="eyebrow mb-2 block">
          Comment vous appelez-vous ?
        </label>
        <input
          id="welcome-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="given-name"
          placeholder="Votre prénom"
          className="h-12 w-full rounded-2xl border border-linen bg-cream px-4 text-base outline-none placeholder:text-taupe focus:border-mocha"
        />
        <div className="mt-5 flex gap-3">
          <Button type="button" variant="ghost" className="flex-1" disabled={saving} onClick={() => finish("")}>
            Passer
          </Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            Commencer
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}
