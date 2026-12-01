"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ItemEditor } from "@/features/wardrobe/ItemEditor";

function NewItem() {
  const params = useSearchParams();
  const categoryId = params.get("categorie") ?? undefined;
  // ?depuis=<id> : article de la wishlist acheté, à ajouter au dressing.
  const fromWish = params.get("depuis") ?? undefined;
  return <ItemEditor key={fromWish ?? "new"} initialCategoryId={categoryId} fromWishlistId={fromWish} />;
}

export default function NouveauPage() {
  return (
    <Suspense>
      <NewItem />
    </Suspense>
  );
}
