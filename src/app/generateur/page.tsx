"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { GeneratorView } from "@/features/generator/GeneratorView";

// ?autour=<id>        : propositions construites autour d'une pièce
// ?tenue=<id,id>      : ouvre une combinaison existante (accueil, styliste)
// ?modifier=<id>      : change les pièces d'une tenue enregistrée
// ?planifier=<date>   : compose une tenue pour une date du calendrier
function Generator() {
  const params = useSearchParams();
  const around = params.get("autour") ?? undefined;
  const outfit = params.get("tenue")?.split(",").filter(Boolean);
  const edit = params.get("modifier") ?? undefined;
  const plan = params.get("planifier") ?? undefined;
  const validPlan = plan && /^\d{4}-\d{2}-\d{2}$/.test(plan) ? plan : undefined;
  return (
    <GeneratorView
      key={params.toString()}
      initialAroundId={around}
      initialOutfitIds={outfit}
      editOutfitId={edit}
      planDate={validPlan}
    />
  );
}

export default function GenerateurPage() {
  return (
    <Suspense>
      <Generator />
    </Suspense>
  );
}
