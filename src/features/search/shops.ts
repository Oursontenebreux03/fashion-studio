/**
 * Recherche par texte « guidée » : l'app prépare la recherche et l'ouvre chez le site choisi.
 * Aucune API payante, aucun scraping : les résultats s'affichent sur le site lui-même.
 */
export interface Shop {
  id: string;
  name: string;
  note: string;
  url: (q: string) => string;
}

export const SHOPS: Shop[] = [
  { id: "google", name: "Google Shopping", note: "Compare de nombreuses boutiques", url: (q) => `https://www.google.com/search?tbm=shop&hl=fr&q=${encodeURIComponent(q)}` },
  { id: "vinted", name: "Vinted", note: "Seconde main", url: (q) => `https://www.vinted.fr/catalog?search_text=${encodeURIComponent(q)}` },
  { id: "zalando", name: "Zalando", note: "Neuf, nombreuses marques", url: (q) => `https://www.zalando.fr/catalogue/?q=${encodeURIComponent(q)}` },
  { id: "vestiaire", name: "Vestiaire Collective", note: "Seconde main, créateurs", url: (q) => `https://fr.vestiairecollective.com/search/?q=${encodeURIComponent(q)}` },
  { id: "leboncoin", name: "Leboncoin", note: "Petites annonces", url: (q) => `https://www.leboncoin.fr/recherche?text=${encodeURIComponent(q)}` },
  { id: "ebay", name: "eBay", note: "Neuf et occasion", url: (q) => `https://www.ebay.fr/sch/i.html?_nkw=${encodeURIComponent(q)}` },
];

export const EXAMPLES = ["Jean droit bleu Levi's", "Veste courte beige", "Sac noir en cuir", "Baskets blanches", "Robe longue fleurie"];

/** Premier lien http(s) trouvé dans un texte (partage Android : « Regarde ça https://… »). */
export function extractUrl(text: string | null | undefined): string | null {
  const m = text?.match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;!?]+$/, "") : null;
}
