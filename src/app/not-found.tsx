import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow mb-2">Page introuvable</p>
      <h1 className="font-display text-4xl">Cette page n&apos;existe pas</h1>
      <p className="mt-3 text-sm text-muted">Vos données sont intactes. Revenez à l&apos;accueil pour continuer.</p>
      <ButtonLink href="/" className="mt-6">
        Retour à l&apos;accueil
      </ButtonLink>
    </main>
  );
}
