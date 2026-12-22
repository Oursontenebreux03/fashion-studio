"use client";

import { ButtonLink } from "@/components/ui/Button";
import { tr } from "@/lib/i18n";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow mb-2">{tr("Page introuvable")}</p>
      <h1 className="font-display text-4xl">{tr("Cette page n'existe pas")}</h1>
      <p className="mt-3 text-sm text-muted">{tr("Vos données sont intactes. Revenez à l'accueil pour continuer.")}</p>
      <ButtonLink href="/" className="mt-6">
        {tr("Retour à l'accueil")}
      </ButtonLink>
    </main>
  );
}
