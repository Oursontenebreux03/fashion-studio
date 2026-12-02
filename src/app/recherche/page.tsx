"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SearchView } from "@/features/search/SearchView";
import { extractUrl } from "@/features/search/shops";

// Partage Android vers l'app (manifest « share_target ») : ?title=…&text=…&url=…
// ?onglet=image|texte|lien : ouvre directement un onglet.
function Search() {
  const p = useSearchParams();
  const shared = extractUrl(p.get("url")) ?? extractUrl(p.get("text")) ?? extractUrl(p.get("title")) ?? undefined;
  const tab = ({ image: "image", texte: "text", lien: "link" } as const)[p.get("onglet") as "image" | "texte" | "lien"];
  return <SearchView key={shared ?? tab ?? ""} initialUrl={shared} initialTab={tab} />;
}

export default function RecherchePage() {
  return (
    <Suspense>
      <Search />
    </Suspense>
  );
}
