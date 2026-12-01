"use client";

import { useSyncExternalStore } from "react";

/**
 * Date courante côté téléphone (null pendant le pré-rendu du build).
 * Les pages HTML sont générées à l'avance : on ne doit jamais y figer la date
 * du build. La valeur est rafraîchie à la minute près.
 */
function subscribe(cb: () => void) {
  const id = window.setInterval(cb, 60_000);
  document.addEventListener("visibilitychange", cb);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", cb);
  };
}

const minuteKey = () => Math.floor(Date.now() / 60_000);

export function useClientNow(): Date | null {
  const key = useSyncExternalStore(subscribe, minuteKey, () => null);
  return key === null ? null : new Date(key * 60_000);
}
