"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { OutfitDetail } from "@/features/outfits/OutfitDetail";

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  return <OutfitDetail key={id} id={id} />;
}

export default function TenueDetailPage() {
  return (
    <Suspense>
      <Detail />
    </Suspense>
  );
}
