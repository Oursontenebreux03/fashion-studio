/** Recherches et liens récents, gardés sur le téléphone (consultables hors connexion). */
import { getSetting, setSetting } from "@/lib/db";

export interface SearchHistory {
  queries: string[];
  links: Array<{ url: string; title?: string; site?: string; at: string }>;
}

const KEY = "searchHistory";

export async function loadHistory(): Promise<SearchHistory> {
  return (await getSetting<SearchHistory>(KEY)) ?? { queries: [], links: [] };
}

export async function rememberQuery(q: string): Promise<void> {
  const h = await loadHistory();
  const clean = q.trim();
  if (!clean) return;
  await setSetting(KEY, { ...h, queries: [clean, ...h.queries.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 12) });
}

export async function rememberLink(link: { url: string; title?: string; site?: string }): Promise<void> {
  const h = await loadHistory();
  await setSetting(KEY, { ...h, links: [{ ...link, at: new Date().toISOString() }, ...h.links.filter((l) => l.url !== link.url)].slice(0, 15) });
}

export async function clearHistory(): Promise<void> {
  await setSetting(KEY, { queries: [], links: [] });
}
