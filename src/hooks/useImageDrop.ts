"use client";

import { useEffect, useEffectEvent, useState } from "react";

/**
 * Glisser-déposer d'images venant d'une autre application (Photos sur iPhone, dossier sur PC).
 * Toute la page accepte le dépôt. Retourne true pendant le survol.
 */
export function useImageDrop({ enabled, onFiles, onEmpty }: { enabled: boolean; onFiles: (files: File[]) => void; onEmpty: () => void }): boolean {
  const [over, setOver] = useState(false);

  const deliver = useEffectEvent((dt: DataTransfer) => {
    // Lecture immédiate : le contenu du dépôt n'est accessible que pendant l'évènement.
    const files = Array.from(dt.files).filter((f) => !f.type || f.type.startsWith("image/"));
    if (files.length) onFiles(files);
    else onEmpty();
  });

  useEffect(() => {
    if (!enabled) return;
    // Une image de l'application elle-même, glissée puis relâchée, ne doit pas créer de doublon.
    let internal = false;
    const accepts = (e: DragEvent) => !internal && Boolean(e.dataTransfer?.types.includes("Files"));
    const onStart = () => (internal = true);
    const onEnd = () => {
      internal = false;
      setOver(false);
    };
    const onOver = (e: DragEvent) => {
      if (!accepts(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
      setOver(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    };
    const onDrop = (e: DragEvent) => {
      setOver(false);
      if (!accepts(e)) return;
      e.preventDefault();
      deliver(e.dataTransfer!);
    };
    const listeners: Array<[string, (e: DragEvent) => void]> = [
      ["dragstart", onStart],
      ["dragend", onEnd],
      ["dragenter", onOver],
      ["dragover", onOver],
      ["dragleave", onLeave],
      ["drop", onDrop],
    ];
    for (const [type, fn] of listeners) document.addEventListener(type, fn as EventListener);
    return () => {
      for (const [type, fn] of listeners) document.removeEventListener(type, fn as EventListener);
      setOver(false);
    };
  }, [enabled]);

  return over;
}

/** Photos annonce parfois une image sans la transmettre : aucune application web ne peut la récupérer. */
export const EMPTY_DROP_MESSAGE = "L'image n'a pas été transmise. Réessayez, ou utilisez « Galerie / fichier ».";
