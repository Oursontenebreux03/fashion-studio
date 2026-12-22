"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { CloudOff, ExternalLink, Search, X } from "lucide-react";
import { useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { getDB } from "@/lib/db";
import { clearHistory, rememberQuery, type SearchHistory } from "./history";
import { ImageSearchPanel } from "./ImageSearchPanel";
import { ImportPanel } from "./ImportPanel";
import { EXAMPLES, SHOPS } from "./shops";
import { tr } from "@/lib/i18n";

type Tab = "text" | "image" | "link";

/**
 * Rechercher un vêtement sur Internet (fonction FACULTATIVE, nécessite une connexion).
 * Par texte (recherche guidée chez les boutiques), par image (Google Lens, avec accord),
 * puis ajout de l'article trouvé par son lien.
 */
export function SearchView({ initialUrl, initialTab }: { initialUrl?: string; initialTab?: Tab }) {
  const online = useOnlineStatus();
  const [tab, setTab] = useState<Tab>(initialTab ?? (initialUrl ? "link" : "text"));
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const history = useLiveQuery(async () => ((await getDB().settings.get("searchHistory"))?.value as SearchHistory | undefined) ?? { queries: [], links: [] });

  const run = async (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setQuery(clean);
    setSubmitted(clean);
    await rememberQuery(clean);
  };

  return (
    <>
      <SubHeader backHref="/" backLabel={tr("Accueil")} title={tr("Rechercher en ligne")} />
      <main className="page-in mx-auto max-w-lg space-y-5 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {!online && (
          <p className="flex items-center gap-2 rounded-2xl bg-sand/70 px-4 py-3 text-sm" role="status" data-testid="offline-note">
            <CloudOff className="size-4 shrink-0" />{" "}{tr("Connexion nécessaire pour chercher en ligne. Votre dressing, vos envies et vos recherches récentes restent disponibles.")}
          </p>
        )}

        <Segmented<Tab>
          label={tr("Type de recherche")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "text", label: tr("Texte") },
            { value: "image", label: tr("Image") },
            { value: "link", label: tr("Ajouter par lien") },
          ]}
        />

        {tab === "text" && (
          <div className="space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(query);
              }}
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("Ex. : veste courte beige")}
                aria-label={tr("Article recherché")}
                className="h-12 min-w-0 flex-1 rounded-full border border-linen bg-ivory px-5 text-[15px] outline-none placeholder:text-taupe focus:border-mocha"
              />
              <Button type="submit" className="size-12 shrink-0 !px-0" aria-label={tr("Chercher")} disabled={!query.trim()}>
                <Search className="size-4" />
              </Button>
            </form>

            {!submitted && (
              <div className="flex flex-wrap gap-2">
                {[...(history?.queries ?? []), ...EXAMPLES.map((e) => tr(e)).filter((e) => !history?.queries.includes(e))].slice(0, 8).map((q) => (
                  <button key={q} type="button" onClick={() => run(q)} className="rounded-full border border-linen bg-ivory px-3 py-1.5 text-[13px] text-mocha">
                    {q}
                  </button>
                ))}
              </div>
            )}

            {submitted && (
              <section className="space-y-2" data-testid="shops">
                <p className="text-sm text-muted">
                  {tr("Voir «")}{" "}<b className="text-ink">{submitted}</b>{" "}{tr("» chez :")}
                </p>
                {SHOPS.map((s) => (
                  <a
                    key={s.id}
                    href={online ? s.url(submitted) : undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-disabled={!online}
                    className={`flex items-center gap-3 rounded-2xl border border-line bg-ivory px-4 py-3 ${online ? "" : "pointer-events-none opacity-50"}`}
                    data-testid="shop-link"
                  >
                    <span className="flex-1">
                      <span className="block font-medium">{s.name}</span>
                      <span className="block text-xs text-muted">{tr(s.note)}</span>
                    </span>
                    <ExternalLink className="size-4 text-mocha" />
                  </a>
                ))}
                <Card className="p-4 text-sm leading-relaxed text-muted">
                  {tr("Les résultats (photos, prix, boutiques) s'ouvrent sur le site choisi. Un article vous plaît ? Copiez son lien (ou partagez-le vers Fashion Studio sur Android), puis")}{" "}
                  <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={() => setTab("link")}>
                    {tr("ajoutez-le par son lien")}
                  </button>
                  .
                </Card>
              </section>
            )}
          </div>
        )}

        {tab === "image" && <ImageSearchPanel onGoToLink={() => setTab("link")} />}

        {tab === "link" && (
          <>
            <ImportPanel key={initialUrl ?? "manual"} initialUrl={initialUrl} autoFetch={Boolean(initialUrl)} />
            {history && history.links.length > 0 && (
              <section>
                <p className="eyebrow mb-2">{tr("Liens consultés récemment")}</p>
                <Card className="divide-y divide-line">
                  {history.links.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="block px-4 py-2.5 text-sm">
                      <span className="block truncate font-medium">{l.title ?? l.url}</span>
                      <span className="block truncate text-xs text-muted">{l.site}</span>
                    </a>
                  ))}
                </Card>
              </section>
            )}
          </>
        )}

        {history && (history.queries.length > 0 || history.links.length > 0) && (
          <button type="button" onClick={() => clearHistory()} className="mx-auto flex items-center gap-1 text-xs text-muted">
            <X className="size-3.5" />{" "}{tr("Effacer l'historique de recherche")}
          </button>
        )}
      </main>
    </>
  );
}
