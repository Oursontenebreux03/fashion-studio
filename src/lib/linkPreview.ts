import { tr } from "@/lib/i18n";
/**
 * Aperçu d'un lien produit (titre, description, photo, site), FACULTATIF.
 *
 *  - Microlink (https://microlink.io) : offre gratuite sans clé ni carte bancaire (environ
 *    25 aperçus par jour). Seul le lien de la page produit est envoyé.
 *  - wsrv.nl : service libre et gratuit de relais d'images, utilisé uniquement pour pouvoir
 *    enregistrer la photo du produit sur le téléphone (les boutiques bloquent souvent la copie directe).
 * Rien n'est inventé : un champ introuvable reste vide, à compléter par l'utilisatrice.
 */

export interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  site?: string;
  imageUrl?: string;
  /** Prix, seulement s'il est réellement indiqué par la page. */
  price?: number;
}

export class PreviewError extends Error {}

export async function fetchLinkPreview(url: string): Promise<LinkPreview> {
  let res: Response;
  try {
    res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}&meta=true`);
  } catch {
    throw new PreviewError(tr("Pas de connexion, ou service d'aperçu injoignable."));
  }
  if (res.status === 429) throw new PreviewError(tr("Limite gratuite d'aperçus atteinte pour aujourd'hui : remplissez la fiche à la main."));
  const json = (await res.json().catch(() => null)) as null | {
    status?: string;
    data?: { title?: string; description?: string; publisher?: string; url?: string; image?: { url?: string } | null };
  };
  if (!res.ok || !json || json.status !== "success" || !json.data) {
    throw new PreviewError(tr("Cette page n'a pas pu être lue. Vous pouvez remplir la fiche à la main."));
  }
  const d = json.data;
  const text = `${d.title ?? ""} ${d.description ?? ""}`;
  return {
    url: d.url || url,
    title: d.title?.trim() || undefined,
    description: d.description?.trim() || undefined,
    site: d.publisher?.trim() || hostOf(url),
    imageUrl: d.image?.url || undefined,
    price: findPrice(text),
  };
}

/** Prix explicitement écrit (« 49,99 € », « €49.99 », « 49 EUR »). Sinon : rien. */
export function findPrice(text: string): number | undefined {
  const m = text.match(/(\d{1,5}(?:[.,]\d{2})?)\s?(?:€|eur\b)/i) ?? text.match(/€\s?(\d{1,5}(?:[.,]\d{2})?)/);
  if (!m) return undefined;
  const v = Number(m[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

export function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

/** Télécharge la photo du produit (directement, sinon via le relais d'images gratuit). */
export async function fetchProductImage(imageUrl: string): Promise<Blob | null> {
  const attempts = [imageUrl, `https://wsrv.nl/?url=${encodeURIComponent(imageUrl)}&w=1600&output=jpg`];
  for (const u of attempts) {
    try {
      const r = await fetch(u, { mode: "cors" });
      if (!r.ok) continue;
      const blob = await r.blob();
      if (blob.type.startsWith("image/") && blob.size > 500) return blob;
    } catch {
      // essai suivant
    }
  }
  return null;
}
