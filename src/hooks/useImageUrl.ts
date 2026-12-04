"use client";

import { useEffect, useState } from "react";
import { getDB } from "@/lib/db";

/**
 * URL affichable d'une image stockée localement (Blob → object URL).
 * L'URL est libérée quand le composant disparaît, pour ménager la mémoire du téléphone.
 */
export function useImageUrl(imageId: string | undefined): string | undefined {
  const [state, setState] = useState<{ id: string; url: string } | null>(null);

  useEffect(() => {
    if (!imageId) return;
    let url: string | undefined;
    let cancelled = false;
    getDB()
      .images.get(imageId)
      .then((rec) => {
        if (cancelled || !rec) return;
        url = URL.createObjectURL(rec.blob);
        setState({ id: imageId, url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) {
        URL.revokeObjectURL(url);
        // Oublie l'URL libérée : en revenant à la même image, on n'affiche pas une adresse morte.
        const dead = url;
        setState((s) => (s?.url === dead ? null : s));
      }
    };
  }, [imageId]);

  return imageId && state?.id === imageId ? state.url : undefined;
}

/** URL d'un Blob en mémoire (aperçu dans le formulaire). */
export function useBlobUrl(blob: Blob | null | undefined): string | undefined {
  const [state, setState] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'URL dépend d'une ressource navigateur
    setState({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return blob && state?.blob === blob ? state.url : undefined;
}
