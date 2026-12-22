"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import { ensureProfile, getSetting, SettingKeys } from "@/lib/db";
import { applyTheme, type ThemePreference } from "@/lib/theme";
import { registerServiceWorker } from "@/lib/pwa/register-sw";
import { requestPersistentStorage } from "@/lib/storage";
import { tr } from "@/lib/i18n";

/**
 * Initialisation au démarrage :
 *  1. ouvre la base locale et crée le profil de ce dressing si besoin ;
 *  2. demande le stockage persistant ;
 *  3. enregistre le service worker et propose les mises à jour.
 */
export function AppBootstrap() {
  const toast = useToast();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    // Thème enregistré (ex. après une restauration) → appliqué et recopié pour le prochain démarrage.
    getSetting<ThemePreference>(SettingKeys.theme)
      .then((t) => applyTheme(t ?? "system"))
      .catch(() => {});

    ensureProfile().catch((err) => {
      console.error(err);
      toast.show(tr("Impossible d'ouvrir le stockage local de ce navigateur."), { persistent: true });
    });

    requestPersistentStorage().catch(() => {});

    registerServiceWorker((apply) => {
      toast.show(tr("Une nouvelle version est disponible."), {
        persistent: true,
        action: { label: tr("Mettre à jour"), onClick: apply },
      });
    });
  }, [toast]);

  return null;
}
