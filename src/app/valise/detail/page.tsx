"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TripDetail } from "@/features/suitcase/TripDetail";

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  return <TripDetail key={id} id={id} />;
}

export default function ValiseDetailPage() {
  return (
    <Suspense>
      <Detail />
    </Suspense>
  );
}
