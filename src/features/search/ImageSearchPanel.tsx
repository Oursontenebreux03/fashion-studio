"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Camera, ImagePlus, ScanSearch, Shirt } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { ChoiceChip } from "@/components/ui/Form";
import { useCategories } from "@/hooks/useCategories";
import { useBlobUrl } from "@/hooks/useImageUrl";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { getColor } from "@/lib/colors";
import { getDB, type WardrobeItem } from "@/lib/db";
import { detectColors, drawScaled, encodeCanvas, loadImage } from "@/lib/images/process";
import { ItemPickerSheet } from "../generator/ItemPickerSheet";
import { useEngineItems } from "../generator/useEngineItems";
import { PieceImage } from "../outfits/PieceImage";
import { ColorDot } from "../wardrobe/ColorPicker";
import { tr } from "@/lib/i18n";

/**
 * Recherche par image.
 *  1. Sur le téléphone (hors connexion) : pièces de MON dressing de même couleur / catégorie.
 *  2. Sur Internet, seulement après accord explicite : la photo est confiée à Google Lens
 *     par le partage du téléphone (aucune API, aucun envoi automatique).
 */
export function ImageSearchPanel({ onGoToLink }: { onGoToLink: () => void }) {
  const online = useOnlineStatus();
  const categories = useCategories();
  const engine = useEngineItems();
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [sent, setSent] = useState<null | "shared" | "opened">(null);
  const url = useBlobUrl(photo);

  const items = useLiveQuery(() => getDB().items.toArray());

  const choosePhoto = async (blob: Blob) => {
    setPhoto(blob);
    setSent(null);
    setColors(await detectColors(blob, false).catch(() => []));
  };

  const pickFromDressing = async (id: string) => {
    setPickerOpen(false);
    const it = await getDB().items.get(id);
    const imgId = it?.imageCutoutId ?? it?.imageOriginalId;
    const img = imgId ? await getDB().images.get(imgId) : undefined;
    if (img) {
      setCategoryId(it!.categoryId);
      await choosePhoto(img.blob);
    }
  };

  // Pièces semblables déjà possédées (couleur principale, et catégorie si choisie).
  const similar: WardrobeItem[] =
    photo && items && colors.length
      ? items.filter((i) => (colors.slice(0, 2).includes(i.primaryColor) || i.secondaryColors.includes(colors[0])) && (!categoryId || i.categoryId === categoryId)).slice(0, 8)
      : [];

  const sendToLens = async () => {
    if (!photo) return;
    setConsent(false);
    // Photo réduite (1200 px, JPEG) : envoi plus rapide, rien d'autre que l'image.
    const img = await loadImage(photo);
    const small = await encodeCanvas(drawScaled(img, 1200), false);
    const file = new File([small.blob], `vetement.${small.mime.includes("webp") ? "webp" : "jpg"}`, { type: small.mime });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: tr("Rechercher ce vêtement") });
        setSent("shared");
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    window.open("https://lens.google.com/", "_blank", "noopener");
    setSent("opened");
  };

  return (
    <div className="space-y-4">
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" data-testid="search-camera" onChange={(e) => e.target.files?.[0] && choosePhoto(e.target.files[0])} />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="search-file" onChange={(e) => e.target.files?.[0] && choosePhoto(e.target.files[0])} />

      <Card className="space-y-3 p-4">
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-sand/50">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
            <img src={url} alt={tr("Photo à rechercher")} className="size-full object-contain" />
          ) : (
            <div className="px-6 text-center text-sm text-muted">
              <ScanSearch className="mx-auto mb-2 size-8 text-mocha" strokeWidth={1.3} />
              {tr("Photo d'un vêtement vu dans la rue, d'une capture d'écran, ou d'une pièce de votre dressing.")}
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button size="sm" variant="secondary" icon={<Camera className="size-4" />} onClick={() => cameraRef.current?.click()}>
            {tr("Photo")}
          </Button>
          <Button size="sm" variant="secondary" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
            {tr("Galerie")}
          </Button>
          <Button size="sm" variant="secondary" icon={<Shirt className="size-4" />} onClick={() => setPickerOpen(true)} disabled={!engine?.items.length}>
            {tr("Dressing")}
          </Button>
        </div>
      </Card>

      {photo && (
        <>
          {/* 1. Sur le téléphone */}
          <Card className="space-y-3 p-4" data-testid="local-similar">
            <p className="eyebrow">{tr("Déjà dans votre dressing ?")}</p>
            {colors.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-muted">
                {tr("Couleur détectée :")}{" "}<ColorDot id={colors[0]} /> {tr(getColor(colors[0])?.name)}
              </p>
            )}
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              <ChoiceChip selected={!categoryId} onClick={() => setCategoryId(null)}>
                {tr("Toutes")}
              </ChoiceChip>
              {categories?.map((c) => (
                <ChoiceChip key={c.id} selected={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                  {tr(c.name)}
                </ChoiceChip>
              ))}
            </div>
            {similar.length ? (
              <div className="grid grid-cols-4 gap-2">
                {similar.map((i) => (
                  <Link key={i.id} href={`/dressing/article/?id=${i.id}`} className="text-center">
                    <PieceImage thumbId={i.imageThumbId} cutout={Boolean(i.imageCutoutId)} className="aspect-square rounded-xl" padding="p-1" />
                    <p className="mt-1 truncate text-[11px]">{i.name}</p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">{tr("Aucune pièce semblable dans votre dressing.")}</p>
            )}
          </Card>

          {/* 2. Sur Internet, avec accord */}
          <Card className="space-y-3 p-4">
            <p className="eyebrow">{tr("Sur Internet")}</p>
            <p className="text-sm leading-relaxed text-muted">
              {tr("Google Lens retrouve l'article ou des modèles ressemblants, avec les boutiques et les prix.")}
            </p>
            <Button className="w-full" icon={<ScanSearch className="size-4" />} disabled={!online} onClick={() => setConsent(true)}>
              {online ? tr("Rechercher avec Google Lens") : tr("Connexion nécessaire")}
            </Button>
            {sent && (
              <div className="rounded-2xl bg-blush/40 p-3 text-sm" data-testid="lens-next">
                <p className="font-medium">{tr("Ensuite :")}</p>
                <p className="mt-1 text-muted">
                  {tr("{0}Touchez l'article qui vous plaît, copiez son lien (ou partagez-le vers Fashion Studio sur Android), puis revenez ici.", sent === "opened"
                    ? tr("Dans l'onglet Google Lens, importez cette photo (bouton « Importer un fichier »). ")
                    : tr("Choisissez Google Lens (ou l'app Google) dans le menu de partage. "))}
                </p>
                <Button size="sm" variant="secondary" className="mt-2" onClick={onGoToLink}>
                  {tr("J'ai le lien : ajouter l'article")}
                </Button>
              </div>
            )}
          </Card>
        </>
      )}

      <ItemPickerSheet open={pickerOpen} items={engine?.items.filter((i) => i.imageThumbId) ?? []} onClose={() => setPickerOpen(false)} onPick={(it) => pickFromDressing(it.id)} />

      <ConfirmSheet open={consent} title={tr("Envoyer la photo à Google ?")} confirmLabel={tr("Oui, envoyer")} onCancel={() => setConsent(false)} onConfirm={sendToLens}>
        {tr("Cette photo va quitter votre téléphone pour être analysée par Google Lens, un service externe soumis aux règles de confidentialité de Google. Seule cette photo est transmise, rien d'autre de votre dressing. Évitez les photos où apparaissent des personnes ou des informations personnelles.")}
      </ConfirmSheet>
    </div>
  );
}
