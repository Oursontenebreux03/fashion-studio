"use client";

import { Camera, ImagePlus, Scissors, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { useBlobUrl } from "@/hooks/useImageUrl";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/**
 * Zone photo du formulaire : appareil photo, galerie / fichier, détourage, suppression.
 * Affiche la version détourée sur fond uniforme quand elle existe.
 */
export function PhotoSection({
  preview,
  isCutout,
  hasOriginal,
  busy,
  onPick,
  onCutout,
  onRemoveCutout,
  onRemove,
}: {
  preview: Blob | null;
  isCutout: boolean;
  /** false : vêtement reçu déjà détouré, sans photo entière. */
  hasOriginal: boolean;
  busy: boolean;
  onPick: (file: File) => void;
  onCutout: () => void;
  onRemoveCutout: () => void;
  onRemove: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const url = useBlobUrl(preview);

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de reprendre la même photo
    if (file) onPick(file);
  };

  return (
    <div>
      {/* capture="environment" : ouvre directement l'appareil photo arrière sur téléphone */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handle} data-testid="input-camera" />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handle} data-testid="input-file" />

      <div
        className={cn(
          "relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-[var(--radius-card)] border border-line",
          preview ? "bg-sand/60" : "bg-ivory",
        )}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
          <img src={url} alt={tr("Photo du vêtement")} className={cn("size-full object-contain", isCutout && "p-6 drop-shadow-xl")} />
        ) : (
          <div className="flex flex-col items-center gap-4 px-6 text-center">
            <div className="grid size-16 place-items-center rounded-full bg-sand/70 text-mocha">
              <Camera className="size-7" strokeWidth={1.4} />
            </div>
            <p className="font-display text-2xl">{tr("Ajoutez une photo")}</p>
            <p className="text-sm leading-relaxed text-muted">
              {tr("Astuce : posez le vêtement à plat sur un fond uni et clair pour un détourage net.")}
            </p>
            <p className="text-sm leading-relaxed text-muted">
              {tr("Sur iPhone : dans Photos, maintenez le doigt sur le vêtement, puis glissez-le ici avec l'autre main.")}
            </p>
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-cream/70 text-sm font-medium text-mocha">{tr("Traitement de la photo…")}</div>
        )}
        {isCutout && (
          <span className="absolute top-3 left-3 rounded-full bg-ivory/90 px-2.5 py-1 text-[11px] font-medium text-mocha">{tr("Détouré")}</span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" onClick={() => cameraRef.current?.click()} disabled={busy} icon={<Camera className="size-4" />}>
          {tr("Prendre une photo")}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={busy} icon={<ImagePlus className="size-4" />}>
          {preview ? tr("Remplacer") : tr("Galerie / fichier")}
        </Button>
        {preview && (
          <>
            <Button variant="blush" size="sm" onClick={onCutout} disabled={busy} icon={<Scissors className="size-4" />}>
              {isCutout ? tr("Retoucher") : tr("Détourer")}
            </Button>
            {isCutout && hasOriginal ? (
              <Button variant="ghost" size="sm" onClick={onRemoveCutout} disabled={busy}>
                {tr("Photo d'origine")}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={onRemove} disabled={busy} icon={<Trash2 className="size-4" />}>
                {tr("Retirer")}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
