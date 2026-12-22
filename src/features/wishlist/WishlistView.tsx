"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ExternalLink, Gift, ImagePlus, Pencil, Plus, Search, ShoppingBag, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChoiceChip, Field, TextArea, TextInput } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { useBlobUrl, useImageUrl } from "@/hooks/useImageUrl";
import { getDB, type WishlistItem } from "@/lib/db";
import { prepareOriginal, type EncodedImage } from "@/lib/images/process";
import { cn } from "@/lib/utils";
import { ColorPicker } from "../wardrobe/ColorPicker";
import { deleteWish, saveWish, setPurchased, type WishFields } from "./repository";
import { findSimilar } from "./similar";
import { locale, tr } from "@/lib/i18n";

const euro = (n: number) => n.toLocaleString(locale(), { style: "currency", currency: "EUR" });

/** Liste d'envies, avec vérification des pièces similaires déjà possédées. */
export function WishlistView() {
  const toast = useToast();
  const data = useLiveQuery(async () => {
    const db = getDB();
    const [wishes, items, categories] = await Promise.all([db.wishlist.orderBy("createdAt").reverse().toArray(), db.items.toArray(), db.categories.orderBy("order").toArray()]);
    return { wishes, items, categories };
  });
  const [editing, setEditing] = useState<WishlistItem | "new" | null>(null);
  const [toDelete, setToDelete] = useState<WishlistItem | null>(null);

  const pending = data?.wishes.filter((w) => !w.purchased) ?? [];
  const bought = data?.wishes.filter((w) => w.purchased) ?? [];
  const total = pending.reduce((s, w) => s + (w.price ?? 0), 0);

  return (
    <>
      <SubHeader
        backHref="/"
        backLabel={tr("Accueil")}
        title={tr("Wishlist")}
        action={
          <div className="flex gap-1">
            <ButtonLink href="/recherche/" size="sm" variant="secondary" icon={<Search className="size-4" />} aria-label={tr("Rechercher en ligne")} />
            <Button size="sm" onClick={() => setEditing("new")} icon={<Plus className="size-4" />} aria-label={tr("Ajouter une envie")} />
          </div>
        }
      />
      <main className="page-in mx-auto max-w-lg space-y-6 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {data && data.wishes.length === 0 ? (
          <EmptyState
            icon={<Gift className="size-7" strokeWidth={1.4} />}
            title={tr("Votre liste d'envies")}
            action={
              <Button onClick={() => setEditing("new")} icon={<Plus className="size-4" />}>
                {tr("Ajouter une envie")}
              </Button>
            }
          >
            {tr("Notez les pièces qui vous font envie. Avant d'acheter, l'app vérifie si vous possédez déjà quelque chose de similaire.")}
          </EmptyState>
        ) : (
          <>
            {pending.length > 0 && total > 0 && (
              <p className="text-sm text-muted">
                {tr("{0} envie{1} · environ", pending.length, pending.length > 1 ? "s" : "")}{" "}<b className="text-ink">{euro(total)}</b>
              </p>
            )}
            <div className="space-y-3" data-testid="wish-list">
              {pending.map((w) => (
                <WishCard key={w.id} wish={w} data={data!} onEdit={() => setEditing(w)} onDelete={() => setToDelete(w)} />
              ))}
            </div>
            {bought.length > 0 && (
              <section>
                <p className="eyebrow mb-2">{tr("Achetés")}</p>
                <div className="space-y-3 opacity-75">
                  {bought.map((w) => (
                    <WishCard key={w.id} wish={w} data={data!} onEdit={() => setEditing(w)} onDelete={() => setToDelete(w)} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {editing && data && (
        <WishSheet
          key={editing === "new" ? "new" : editing.id}
          wish={editing === "new" ? null : editing}
          data={data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.show(tr("Envie enregistrée."));
          }}
        />
      )}

      <ConfirmSheet
        open={toDelete !== null}
        title={tr("Supprimer cette envie ?")}
        confirmLabel={tr("Supprimer")}
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await deleteWish(toDelete.id);
          setToDelete(null);
        }}
      >
        {tr("« {0} » sera retirée de votre wishlist.", toDelete?.name)}
      </ConfirmSheet>
    </>
  );
}

type Data = { items: import("@/lib/db").WardrobeItem[]; categories: import("@/lib/db").Category[] };

function WishCard({ wish, data, onEdit, onDelete }: { wish: WishlistItem; data: Data; onEdit: () => void; onDelete: () => void }) {
  const url = useImageUrl(wish.imageId);
  const similar = useMemo(() => findSimilar(wish, data.items, data.categories), [wish, data]);
  const [showSimilar, setShowSimilar] = useState(false);
  const category = data.categories.find((c) => c.id === wish.categoryId);
  const host = wish.link ? new URL(wish.link).hostname.replace(/^www\./, "") : null;

  return (
    <Card className="p-3" data-testid="wish-card">
      <div className="flex gap-3">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-sand/50">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
            <img src={url} alt="" className="size-full object-cover" />
          ) : (
            <ShoppingBag className="size-6 text-taupe" strokeWidth={1.3} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("truncate font-medium", wish.purchased && "line-through")}>{wish.name}</p>
          <p className="truncate text-xs text-muted">{[wish.brand, tr(category?.name), wish.price !== undefined ? euro(wish.price) : null].filter(Boolean).join(" · ")}</p>
          {host && (
            <a href={wish.link} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs text-mocha">
              {host} <ExternalLink className="size-3" />
            </a>
          )}
          {wish.notes && <p className="mt-1 line-clamp-2 text-xs text-muted">{wish.notes}</p>}
        </div>
      </div>

      {!wish.purchased && (
        <button
          type="button"
          onClick={() => setShowSimilar((v) => !v)}
          className={cn("mt-3 w-full rounded-xl px-3 py-2 text-left text-xs font-medium", similar.length ? "bg-blush/50 text-ink" : "bg-success/10 text-success")}
          data-testid="wish-similar"
        >
          {similar.length
            ? tr("Vous avez déjà {0} pièce{1} similaire{2} — voir", similar.length, similar.length > 1 ? "s" : "", similar.length > 1 ? "s" : "")
            : tr("Rien de similaire dans votre dressing")}
        </button>
      )}
      {showSimilar && similar.length > 0 && (
        <ul className="mt-2 space-y-1 px-1 text-[12.5px]">
          {similar.map((s) => (
            <li key={s.item.id} className="flex justify-between gap-2">
              <Link href={`/dressing/article/?id=${s.item.id}`} className="truncate font-medium">
                {s.item.name}
              </Link>
              <span className="shrink-0 text-muted">{s.reasons.join(", ")}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {wish.purchased ? (
          <Button size="sm" variant="ghost" icon={<Undo2 className="size-4" />} onClick={() => setPurchased(wish.id, false)}>
            {tr("Remettre en envie")}
          </Button>
        ) : (
          <ButtonLink size="sm" variant="blush" href={`/dressing/nouveau/?depuis=${wish.id}`} icon={<ShoppingBag className="size-4" />}>
            {tr("Acheté : ajouter au dressing")}
          </ButtonLink>
        )}
        <Button size="sm" variant="ghost" aria-label={tr("Modifier {0}", wish.name)} icon={<Pencil className="size-4" />} onClick={onEdit} />
        <Button size="sm" variant="ghost" aria-label={tr("Supprimer {0}", wish.name)} icon={<Trash2 className="size-4" />} onClick={onDelete} />
      </div>
    </Card>
  );
}

function WishSheet({ wish, data, onClose, onSaved }: { wish: WishlistItem | null; data: Data; onClose: () => void; onSaved: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fields, setFields] = useState<WishFields>({
    name: wish?.name ?? "",
    categoryId: wish?.categoryId,
    color: wish?.color,
    link: wish?.link ?? "",
    notes: wish?.notes ?? "",
  });
  const [priceText, setPriceText] = useState(wish?.price !== undefined ? String(wish.price).replace(".", ",") : "");
  const [image, setImage] = useState<EncodedImage | null | undefined>(undefined);
  const existingUrl = useImageUrl(image === undefined ? wish?.imageId : undefined);
  const newUrl = useBlobUrl(image?.blob);
  const preview = image === null ? undefined : (newUrl ?? existingUrl);
  const [error, setError] = useState<string | null>(null);
  const similar = useMemo(() => (fields.name || fields.categoryId ? findSimilar(fields, data.items, data.categories) : []), [fields, data]);

  const save = async () => {
    if (!fields.name.trim()) return setError(tr("Donnez un nom à l'article."));
    const price = priceText.trim() ? Number(priceText.replace(",", ".").replace(/\s/g, "")) : undefined;
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) return setError(tr("Le prix n'est pas valide."));
    await saveWish(wish?.id ?? null, { ...fields, price }, image);
    onSaved();
  };

  return (
    <BottomSheet open onClose={onClose} title={wish ? tr("Modifier l'envie") : tr("Nouvelle envie")}>
      <form
        className="-mx-5 max-h-[66dvh] space-y-5 overflow-y-auto px-5 pb-1"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          data-testid="wish-photo"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setImage(await prepareOriginal(f));
            } catch {
              setError(tr("Photo illisible."));
            }
          }}
        />
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => fileRef.current?.click()} className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-linen bg-ivory text-mocha" aria-label={tr("Photo de l'article")}>
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
              <img src={preview} alt="" className="size-full object-cover" />
            ) : (
              <ImagePlus className="size-6" strokeWidth={1.4} />
            )}
          </button>
          <p className="text-xs leading-relaxed text-muted">{tr("Photo facultative : capture d'écran de la boutique, photo en magasin…")}</p>
        </div>
        <Field label={tr("Nom")} htmlFor="wish-name">
          <TextInput id="wish-name" value={fields.name} onChange={(e) => setFields({ ...fields, name: e.target.value })} maxLength={60} placeholder={tr("Trench beige, mocassins…")} />
        </Field>
        <Field label={tr("Catégorie")}>
          <div className="flex flex-wrap gap-2">
            {data.categories.map((c) => (
              <ChoiceChip key={c.id} selected={fields.categoryId === c.id} onClick={() => setFields({ ...fields, categoryId: fields.categoryId === c.id ? undefined : c.id })}>
                {tr(c.name)}
              </ChoiceChip>
            ))}
          </div>
        </Field>
        <Field label={tr("Couleur")}>
          <ColorPicker label={tr("Couleur de l'envie")} value={fields.color ? [fields.color] : []} onToggle={(id) => setFields({ ...fields, color: fields.color === id ? undefined : id })} />
        </Field>

        {similar.length > 0 && (
          <div className="rounded-2xl bg-blush/50 px-4 py-3 text-sm" data-testid="wish-form-similar">
            <p className="font-medium">{tr("Déjà dans votre dressing :")}</p>
            <p className="text-muted">{similar.map((s) => s.item.name).join(", ")}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label={tr("Prix indicatif (€)")} htmlFor="wish-price">
            <TextInput id="wish-price" inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} />
          </Field>
          <Field label={tr("Lien")} htmlFor="wish-link">
            <TextInput id="wish-link" inputMode="url" value={fields.link ?? ""} onChange={(e) => setFields({ ...fields, link: e.target.value })} placeholder={tr("boutique.fr/…")} />
          </Field>
        </div>
        <Field label={tr("Notes")} htmlFor="wish-notes">
          <TextArea id="wish-notes" value={fields.notes ?? ""} onChange={(e) => setFields({ ...fields, notes: e.target.value })} maxLength={300} placeholder={tr("Taille, attendre les soldes…")} />
        </Field>
        {error && (
          <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full">
          {tr("Enregistrer")}
        </Button>
      </form>
    </BottomSheet>
  );
}
