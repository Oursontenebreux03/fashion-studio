"use client";

import { ClipboardPaste, Download, Gift, ImagePlus, Shirt } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceChip, Field, TextArea, TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useCategories } from "@/hooks/useCategories";
import { useBlobUrl } from "@/hooks/useImageUrl";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { detectColors, prepareOriginal, type EncodedImage } from "@/lib/images/process";
import { fetchLinkPreview, fetchProductImage, hostOf, PreviewError } from "@/lib/linkPreview";
import { ColorPicker } from "../wardrobe/ColorPicker";
import { cleanLink, saveWish } from "../wishlist/repository";
import { rememberLink } from "./history";
import { tr } from "@/lib/i18n";

interface Draft {
  name: string;
  brand: string;
  categoryId?: string;
  color?: string;
  price: string;
  link: string;
  notes: string;
  site?: string;
}

const EMPTY: Draft = { name: "", brand: "", price: "", link: "", notes: "" };

/**
 * Ajouter un article trouvé en ligne : coller son lien → l'app lit la page (titre, photo,
 * description) → l'utilisatrice vérifie et complète → wishlist ou dressing.
 */
export function ImportPanel({ initialUrl, autoFetch }: { initialUrl?: string; autoFetch?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const online = useOnlineStatus();
  const categories = useCategories();
  const photoRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl ?? "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [image, setImage] = useState<EncodedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const preview = useBlobUrl(image?.blob);

  const read = async (target = url) => {
    const link = cleanLink(target);
    if (!link) return setMessage(tr("Ce lien n'est pas valide."));
    setBusy(true);
    setMessage(null);
    try {
      const p = await fetchLinkPreview(link);
      let photo: EncodedImage | null = null;
      if (p.imageUrl) {
        const blob = await fetchProductImage(p.imageUrl);
        if (blob) photo = await prepareOriginal(blob).catch(() => null);
      }
      let color: string | undefined;
      if (photo) color = (await detectColors(photo.blob, false).catch(() => []))[0];
      setImage(photo);
      setDraft({
        ...EMPTY,
        name: p.title ?? "",
        link: p.url,
        site: p.site,
        color,
        price: p.price !== undefined ? String(p.price).replace(".", ",") : "",
        notes: [p.site ? tr("Boutique : {0}", p.site) : "", p.description?.slice(0, 220) ?? ""].filter(Boolean).join("\n"),
      });
      await rememberLink({ url: p.url, title: p.title, site: p.site });
      const missing = [!p.title && tr("nom"), !photo && tr("photo"), p.price === undefined && tr("prix")].filter(Boolean);
      if (missing.length) setMessage(tr("À compléter : {0} (non fourni{1} par la page).", missing.join(", "), missing.length > 1 ? "s" : ""));
    } catch (e) {
      setDraft({ ...EMPTY, link, site: hostOf(link), notes: hostOf(link) ? tr("Boutique : {0}", hostOf(link)) : "" });
      setMessage(e instanceof PreviewError ? e.message : tr("La page n'a pas pu être lue : remplissez la fiche à la main."));
    } finally {
      setBusy(false);
    }
  };

  // Lien reçu par le partage Android : lecture automatique.
  const autoDone = useRef(false);
  useEffect(() => {
    if (autoFetch && initialUrl && online && !autoDone.current) {
      autoDone.current = true;
       
      read(initialUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFetch, initialUrl, online]);

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setUrl(t.trim());
    } catch {
      setMessage(tr("Collez le lien dans le champ (appui long → Coller)."));
    }
  };

  const save = async (target: "wishlist" | "dressing") => {
    if (!draft) return;
    if (!draft.name.trim()) return setMessage(tr("Donnez un nom à l'article."));
    const price = draft.price.trim() ? Number(draft.price.replace(",", ".").replace(/\s/g, "")) : undefined;
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) return setMessage(tr("Le prix n'est pas valide."));
    const id = await saveWish(
      null,
      { name: draft.name, brand: draft.brand, categoryId: draft.categoryId, color: draft.color, price, link: draft.link, notes: draft.notes },
      image ?? undefined,
    );
    if (target === "wishlist") {
      toast.show(tr("Ajouté à votre wishlist."));
      setDraft(null);
      setImage(null);
      setUrl("");
    } else {
      router.push(`/dressing/nouveau/?depuis=${id}`);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <p className="text-sm leading-relaxed text-muted">
          {tr("Collez le lien d'un article trouvé en ligne. L'app lit la page (nom, photo, description) pour préparer la fiche.")}
        </p>
        <div className="flex gap-2">
          <TextInput aria-label={tr("Lien de l'article")} inputMode="url" placeholder={tr("https://boutique.fr/article…")} value={url} onChange={(e) => setUrl(e.target.value)} />
          <Button variant="secondary" aria-label={tr("Coller le lien")} icon={<ClipboardPaste className="size-4" />} onClick={paste} />
        </div>
        <Button className="w-full" icon={<Download className="size-4" />} disabled={!url.trim() || busy || !online} onClick={() => read()}>
          {busy ? tr("Lecture de la page…") : online ? tr("Lire la page") : tr("Connexion nécessaire pour lire la page")}
        </Button>
        {!online && url.trim() && !draft && (
          <Button variant="ghost" className="w-full" onClick={() => setDraft({ ...EMPTY, link: url.trim(), site: hostOf(url) })}>
            {tr("Remplir la fiche à la main")}
          </Button>
        )}
        <p className="text-[11px] leading-relaxed text-muted">
          {tr("Seul le lien est envoyé au service gratuit Microlink pour lire la page. Aucune donnée personnelle n'est transmise.")}
        </p>
      </Card>

      {message && (
        <p className="rounded-2xl bg-blush/50 px-4 py-3 text-sm" role="status" data-testid="import-message">
          {message}
        </p>
      )}

      {draft && (
        <Card className="space-y-4 p-4" data-testid="import-form">
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="import-photo"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) setImage(await prepareOriginal(f));
            }}
          />
          <div className="flex gap-3">
            <button type="button" onClick={() => photoRef.current?.click()} className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-linen bg-sand/40" aria-label={tr("Photo de l'article")}>
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
                <img src={preview} alt={tr("Photo de l'article")} className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-6 text-mocha" strokeWidth={1.4} />
              )}
            </button>
            <div className="min-w-0 flex-1 text-xs text-muted">
              {draft.site && <p className="font-medium text-ink">{draft.site}</p>}
              <p className="mt-1">{preview ? tr("Photo récupérée sur la page. Touchez-la pour la remplacer.") : tr("Touchez le cadre pour ajouter une photo (capture d'écran, galerie).")}</p>
            </div>
          </div>
          <Field label={tr("Nom")} htmlFor="imp-name">
            <TextInput id="imp-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={80} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr("Marque")} htmlFor="imp-brand">
              <TextInput id="imp-brand" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} maxLength={40} />
            </Field>
            <Field label={tr("Prix (€)")} htmlFor="imp-price">
              <TextInput id="imp-price" inputMode="decimal" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
            </Field>
          </div>
          <Field label={tr("Catégorie")}>
            <div className="flex flex-wrap gap-2">
              {categories?.map((c) => (
                <ChoiceChip key={c.id} selected={draft.categoryId === c.id} onClick={() => setDraft({ ...draft, categoryId: draft.categoryId === c.id ? undefined : c.id })}>
                  {tr(c.name)}
                </ChoiceChip>
              ))}
            </div>
          </Field>
          <Field label={tr("Couleur")}>
            <ColorPicker label={tr("Couleur de l'article")} value={draft.color ? [draft.color] : []} onToggle={(id) => setDraft({ ...draft, color: draft.color === id ? undefined : id })} />
          </Field>
          <Field label={tr("Lien")} htmlFor="imp-link">
            <TextInput id="imp-link" value={draft.link} onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
          </Field>
          <Field label={tr("Notes")} htmlFor="imp-notes">
            <TextArea id="imp-notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} maxLength={400} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="blush" icon={<Gift className="size-4" />} onClick={() => save("wishlist")}>
              {tr("Ma wishlist")}
            </Button>
            <Button icon={<Shirt className="size-4" />} onClick={() => save("dressing")}>
              {tr("Mon dressing")}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
