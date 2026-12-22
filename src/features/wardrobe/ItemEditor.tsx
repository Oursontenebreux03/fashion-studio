"use client";

import { Ban, Heart, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceChip, Field, TextArea, TextInput, ToggleRow } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useCategories } from "@/hooks/useCategories";
import { EMPTY_DROP_MESSAGE, useImageDrop } from "@/hooks/useImageDrop";
import { getDB, type Season } from "@/lib/db";
import { prepareIncoming } from "@/lib/images/incoming";
import { detectColors, loadImage, type EncodedImage } from "@/lib/images/process";
import { ColorPicker } from "./ColorPicker";
import { CutoutStudio } from "../cutout/CutoutStudio";
import { PhotoGuideSheet } from "../fitting/PhotoGuideSheet";
import { zoneOf } from "../fitting/placement";
import { DropOverlay } from "./DropOverlay";
import { PhotoSection } from "./PhotoSection";
import { setPurchased } from "../wishlist/repository";
import { createItem, EMPTY_ITEM, suggestName, updateItem, type ItemFields } from "./repository";
import { MATERIALS, SEASONS, STYLES } from "./vocabulary";
import { tr } from "@/lib/i18n";

/** Formulaire d'ajout / de modification d'un vêtement. */
export function ItemEditor({ itemId, initialCategoryId, fromWishlistId }: { itemId?: string; initialCategoryId?: string; fromWishlistId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const categories = useCategories();
  const isEdit = Boolean(itemId);

  const [fields, setFields] = useState<ItemFields>(EMPTY_ITEM);
  const [loaded, setLoaded] = useState(!isEdit);
  const [notFound, setNotFound] = useState(false);
  const [priceText, setPriceText] = useState("");

  // Images : blobs affichés + changements à enregistrer (undefined = inchangé).
  const [originalBlob, setOriginalBlob] = useState<Blob | null>(null);
  const [cutoutBlob, setCutoutBlob] = useState<Blob | null>(null);
  const [originalChange, setOriginalChange] = useState<EncodedImage | null | undefined>(undefined);
  const [cutoutChange, setCutoutChange] = useState<EncodedImage | null | undefined>(undefined);
  const [colorTouched, setColorTouched] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [editingCutout, setEditingCutout] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Article acheté depuis la wishlist : on reprend nom, catégorie, couleur, prix, notes et photo.
  useEffect(() => {
    if (!fromWishlistId || itemId) return;
    (async () => {
      const db = getDB();
      const wish = await db.wishlist.get(fromWishlistId);
      if (!wish) return;
      const img = wish.imageId ? await db.images.get(wish.imageId) : undefined;
      setFields((f) => ({
        ...f,
        name: wish.name,
        brand: wish.brand ?? f.brand,
        categoryId: wish.categoryId ?? f.categoryId,
        primaryColor: wish.color ?? f.primaryColor,
        price: wish.price,
        notes: wish.notes ?? "",
      }));
      if (wish.color) setColorTouched(true);
      if (wish.price !== undefined) setPriceText(String(wish.price).replace(".", ","));
      if (img) {
        setOriginalBlob(img.blob);
        setOriginalChange({ blob: img.blob, mime: img.mime, width: img.width, height: img.height });
      }
    })();
  }, [fromWishlistId, itemId]);

  // Chargement d'un article existant.
  useEffect(() => {
    if (!itemId) return;
    (async () => {
      const db = getDB();
      const item = await db.items.get(itemId);
      if (!item) {
        setNotFound(true);
        return;
      }
      const [orig, cut] = await Promise.all([
        item.imageOriginalId ? db.images.get(item.imageOriginalId) : undefined,
        item.imageCutoutId ? db.images.get(item.imageCutoutId) : undefined,
      ]);
      setFields({
        name: item.name,
        categoryId: item.categoryId,
        subcategory: item.subcategory,
        primaryColor: item.primaryColor,
        secondaryColors: item.secondaryColors,
        seasons: item.seasons,
        material: item.material ?? "",
        styles: item.styles,
        brand: item.brand ?? "",
        size: item.size ?? "",
        price: item.price,
        notes: item.notes ?? "",
        favorite: item.favorite,
        excluded: item.excluded,
      });
      setPriceText(item.price !== undefined ? String(item.price).replace(".", ",") : "");
      setOriginalBlob(orig?.blob ?? null);
      setCutoutBlob(cut?.blob ?? null);
      setLoaded(true);
    })();
  }, [itemId]);

  // Catégorie par défaut (création).
  const categoryId = fields.categoryId || initialCategoryId || categories?.[0]?.id || "";
  const category = categories?.find((c) => c.id === categoryId);

  const set = <K extends keyof ItemFields>(key: K, value: ItemFields[K]) => setFields((f) => ({ ...f, [key]: value }));
  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const suggestedName = suggestName(fields.subcategory, fields.primaryColor);

  const applyDetectedColors = async (blob: Blob, transparent: boolean) => {
    if (colorTouched) return;
    try {
      const colors = await detectColors(blob, transparent);
      if (colors.length) {
        setFields((f) => ({ ...f, primaryColor: colors[0], secondaryColors: colors.slice(1, 3) }));
      }
    } catch {
      // La détection est une aide : en cas d'échec, l'utilisatrice choisit elle-même.
    }
  };

  const onPick = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const { kind, image } = await prepareIncoming(file);
      const isCutout = kind === "cutout"; // vêtement déjà détouré (Photos sur iPhone, PNG transparent)
      setOriginalBlob(isCutout ? null : image.blob);
      setOriginalChange(isCutout ? null : image);
      setCutoutBlob(isCutout ? image.blob : null);
      setCutoutChange(isCutout ? image : null);
      await applyDetectedColors(image.blob, isCutout);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Photo illisible."));
    } finally {
      setBusy(false);
    }
  };

  const onCutoutDone = async (cut: EncodedImage) => {
    setEditingCutout(false);
    // Vêtement reçu déjà détouré : on garde la version reçue comme origine, pour pouvoir tout rétablir.
    if (!originalBlob && cutoutBlob) {
      const { naturalWidth: width, naturalHeight: height } = await loadImage(cutoutBlob);
      setOriginalBlob(cutoutBlob);
      setOriginalChange({ blob: cutoutBlob, mime: cutoutBlob.type, width, height });
    }
    setCutoutBlob(cut.blob);
    setCutoutChange(cut);
    await applyDetectedColors(cut.blob, true);
    toast.show(tr("Détourage appliqué."));
  };

  const save = async () => {
    setError(null);
    if (!categoryId) return setError(tr("Choisissez une catégorie."));
    if (!fields.primaryColor) return setError(tr("Choisissez la couleur principale."));
    const price = priceText.trim() ? Number(priceText.replace(",", ".").replace(/\s/g, "")) : undefined;
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) return setError(tr("Le prix n'est pas valide."));

    const data: ItemFields = { ...fields, categoryId, price, name: fields.name.trim() || suggestedName };
    setSaving(true);
    try {
      const images = { original: originalChange, cutout: cutoutChange };
      if (itemId) {
        await updateItem(itemId, data, images);
        toast.show(tr("Modifications enregistrées."));
        router.replace(`/dressing/article/?id=${itemId}`);
      } else {
        const id = await createItem(data, images);
        if (fromWishlistId) await setPurchased(fromWishlistId, true);
        toast.show(tr("Ajouté à votre dressing."));
        router.replace(`/dressing/article/?id=${id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Enregistrement impossible."));
      setSaving(false);
    }
  };

  const dropping = useImageDrop({
    enabled: loaded && !busy && !saving && !editingCutout,
    onFiles: (files) => onPick(files[0]),
    onEmpty: () => setError(tr(EMPTY_DROP_MESSAGE)),
  });

  if (notFound) {
    return (
      <>
        <SubHeader backHref="/dressing/" backLabel={tr("Dressing")} />
        <p className="px-6 py-16 text-center text-muted">{tr("Ce vêtement n'existe plus.")}</p>
      </>
    );
  }

  const backHref = itemId ? `/dressing/article/?id=${itemId}` : "/dressing/";

  return (
    <>
      <SubHeader
        backHref={backHref}
        backLabel={itemId ? tr("Fiche") : tr("Dressing")}
        title={isEdit ? tr("Modifier") : tr("Nouvel article")}
        action={
          <Button size="sm" onClick={save} disabled={saving || busy || !loaded}>
            {tr("Enregistrer")}
          </Button>
        }
      />

      <main className="page-in mx-auto max-w-lg space-y-7 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {!loaded ? (
          <div className="aspect-[4/5] animate-pulse rounded-[var(--radius-card)] bg-sand/50" />
        ) : (
          <PhotoSection
            preview={cutoutBlob ?? originalBlob}
            isCutout={Boolean(cutoutBlob)}
            hasOriginal={Boolean(originalBlob)}
            busy={busy}
            onPick={onPick}
            onCutout={() => setEditingCutout(true)}
            onRemoveCutout={() => {
              setCutoutBlob(null);
              setCutoutChange(null);
            }}
            onRemove={() => {
              setOriginalBlob(null);
              setOriginalChange(null);
              setCutoutBlob(null);
              setCutoutChange(null);
            }}
          />
        )}
        <button type="button" className="-mt-3 flex items-center gap-1.5 text-xs font-medium text-mocha" onClick={() => setGuideOpen(true)}>
          <Info className="size-3.5" />{" "}{tr("Photo pour la cabine d'essayage ?")}
        </button>
        <PhotoGuideSheet
          open={guideOpen}
          zone={zoneOf({ slot: category?.slot ?? "top", subcategory: fields.subcategory, name: fields.name })}
          onClose={() => setGuideOpen(false)}
        />

        <Field label={tr("Nom")} htmlFor="item-name">
          <TextInput
            id="item-name"
            value={fields.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder={suggestedName}
            maxLength={60}
          />
        </Field>

        <Field label={tr("Catégorie")}>
          <div className="flex flex-wrap gap-2">
            {categories?.map((c) => (
              <ChoiceChip
                key={c.id}
                selected={c.id === categoryId}
                onClick={() => setFields((f) => ({ ...f, categoryId: c.id, subcategory: undefined }))}
              >
                {tr(c.name)}
              </ChoiceChip>
            ))}
          </div>
        </Field>

        {category && category.subcategories.length > 0 && (
          <Field label={tr("Type")}>
            <div className="flex flex-wrap gap-2">
              {category.subcategories.map((s) => (
                <ChoiceChip key={s} selected={fields.subcategory === s} onClick={() => set("subcategory", fields.subcategory === s ? undefined : s)}>
                  {tr(s)}
                </ChoiceChip>
              ))}
            </div>
          </Field>
        )}

        <Field label={tr("Couleur principale")} hint={!colorTouched && fields.primaryColor ? tr("Détectée sur la photo — modifiable.") : undefined}>
          <ColorPicker
            label={tr("Couleur principale")}
            value={fields.primaryColor ? [fields.primaryColor] : []}
            onToggle={(id) => {
              setColorTouched(true);
              setFields((f) => ({ ...f, primaryColor: id, secondaryColors: f.secondaryColors.filter((c) => c !== id) }));
            }}
          />
        </Field>

        <Field label={tr("Couleurs secondaires (facultatif)")}>
          <ColorPicker
            label={tr("Couleurs secondaires")}
            value={fields.secondaryColors}
            disabledIds={fields.primaryColor ? [fields.primaryColor] : []}
            onToggle={(id) => {
              setColorTouched(true);
              set("secondaryColors", toggleIn(fields.secondaryColors, id));
            }}
          />
        </Field>

        <Field label={tr("Saisons")}>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip
              selected={fields.seasons.length === 4}
              onClick={() => set("seasons", fields.seasons.length === 4 ? [] : SEASONS.map((s) => s.id))}
            >
              {tr("Toutes saisons")}
            </ChoiceChip>
            {SEASONS.map((s) => (
              <ChoiceChip key={s.id} selected={fields.seasons.includes(s.id)} onClick={() => set("seasons", toggleIn<Season>(fields.seasons, s.id))}>
                {tr(s.label)}
              </ChoiceChip>
            ))}
          </div>
        </Field>

        <Field label={tr("Styles")}>
          <div className="flex flex-wrap gap-2">
            {STYLES.map((s) => (
              <ChoiceChip key={s} selected={fields.styles.includes(s)} onClick={() => set("styles", toggleIn(fields.styles, s))}>
                {tr(s)}
              </ChoiceChip>
            ))}
          </div>
        </Field>

        <Field label={tr("Matière")} htmlFor="item-material">
          <TextInput id="item-material" list="materials" value={fields.material ?? ""} onChange={(e) => set("material", e.target.value)} placeholder={tr("Coton, laine, cuir…")} maxLength={40} />
          <datalist id="materials">
            {MATERIALS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={tr("Marque")} htmlFor="item-brand">
            <TextInput id="item-brand" value={fields.brand ?? ""} onChange={(e) => set("brand", e.target.value)} maxLength={40} />
          </Field>
          <Field label={tr("Taille")} htmlFor="item-size">
            <TextInput id="item-size" value={fields.size ?? ""} onChange={(e) => set("size", e.target.value)} maxLength={12} />
          </Field>
        </div>

        <Field label={tr("Prix d'achat (€)")} htmlFor="item-price" hint={tr("Sert à calculer le coût par utilisation.")}>
          <TextInput id="item-price" inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} placeholder={tr("Facultatif")} />
        </Field>

        <Field label={tr("Description personnelle")} htmlFor="item-notes">
          <TextArea id="item-notes" value={fields.notes ?? ""} onChange={(e) => set("notes", e.target.value)} maxLength={500} placeholder={tr("Coupe, souvenirs, conseils d'entretien…")} />
        </Field>

        <Card className="divide-y divide-line px-4">
          <ToggleRow label={tr("Favori")} icon={<Heart />} checked={fields.favorite} onChange={(v) => set("favorite", v)} />
          <ToggleRow
            label={tr("Exclure des propositions")}
            detail={tr("Le générateur de tenues ne l'utilisera pas.")}
            icon={<Ban />}
            checked={fields.excluded}
            onChange={(v) => set("excluded", v)}
          />
        </Card>

        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</p>}

        <Button className="w-full" onClick={save} disabled={saving || busy || !loaded}>
          {saving ? tr("Enregistrement…") : isEdit ? tr("Enregistrer les modifications") : tr("Ajouter à mon dressing")}
        </Button>
      </main>

      <DropOverlay message={dropping ? tr("Relâchez pour utiliser cette image") : null} />

      {editingCutout && (originalBlob ?? cutoutBlob) && (
        <CutoutStudio source={(originalBlob ?? cutoutBlob)!} onCancel={() => setEditingCutout(false)} onDone={onCutoutDone} />
      )}
    </>
  );
}
