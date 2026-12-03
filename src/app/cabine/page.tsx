"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FittingRoomView } from "@/features/fitting/FittingRoomView";

function Cabine() {
  const params = useSearchParams();
  const tenue = params.get("tenue") ?? undefined;
  const pieces = params.get("pieces")?.split(",").filter(Boolean);
  return <FittingRoomView key={`${tenue ?? ""}|${pieces?.join(",") ?? ""}`} initialOutfitId={tenue} initialPieces={pieces} />;
}

export default function CabinePage() {
  return (
    <Suspense>
      <Cabine />
    </Suspense>
  );
}
