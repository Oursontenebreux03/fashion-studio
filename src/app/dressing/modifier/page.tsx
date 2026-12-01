"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ItemEditor } from "@/features/wardrobe/ItemEditor";

function EditItem() {
  const id = useSearchParams().get("id") ?? "";
  return <ItemEditor key={id} itemId={id} />;
}

export default function ModifierPage() {
  return (
    <Suspense>
      <EditItem />
    </Suspense>
  );
}
