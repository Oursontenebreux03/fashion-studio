"use client";

import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { getLanguage, subscribeLanguage } from ".";

/** Réaffiche toute l'interface quand la langue change. */
export function LanguageGate({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribeLanguage, getLanguage, () => "fr" as const);
  useEffect(() => {
    if (lang === "en" || document.documentElement.lang === "fr") document.documentElement.removeAttribute("data-lang-pending");
  }, [lang]);
  return <Fragment key={lang}>{children}</Fragment>;
}
