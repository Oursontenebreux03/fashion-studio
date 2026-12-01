"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ItemDetail } from "@/features/wardrobe/ItemDetail";

// Export statique : une seule page sert tous les articles, l'identifiant est lu dans l'URL (?id=…).
function Article() {
  const id = useSearchParams().get("id") ?? "";
  return <ItemDetail key={id} id={id} />;
}

export default function ArticlePage() {
  return (
    <Suspense>
      <Article />
    </Suspense>
  );
}
