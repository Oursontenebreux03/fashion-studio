"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { StylistView } from "@/features/style/StylistView";

// ?q=<demande> : lance directement une demande (depuis les inspirations).
function Stylist() {
  const q = useSearchParams().get("q") ?? undefined;
  return <StylistView key={q ?? ""} initialQuery={q} />;
}

export default function StylistePage() {
  return (
    <Suspense>
      <Stylist />
    </Suspense>
  );
}
