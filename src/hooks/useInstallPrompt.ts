"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type Platform = "ios" | "android" | "other";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function detectStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Installation sur l'écran d'accueil.
 *  - Android / Chrome : bouton natif via l'événement `beforeinstallprompt`.
 *  - iPhone : pas d'API, on affiche les instructions (Partager → Sur l'écran d'accueil).
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [env, setEnv] = useState<{ platform: Platform; standalone: boolean } | null>(null);

  useEffect(() => {
    // Lecture d'API navigateur après le montage (le HTML est pré-généré au build).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnv({ platform: detectPlatform(), standalone: detectStandalone() });
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setEnv((s) => (s ? { ...s, standalone: true } : s));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    return outcome === "accepted";
  };

  return {
    platform: env?.platform ?? "other",
    standalone: env?.standalone ?? false,
    ready: env !== null,
    canPrompt: deferred !== null,
    install,
  };
}
