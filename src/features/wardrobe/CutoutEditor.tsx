"use client";

import { Brush, Eraser, RotateCcw, Undo2, Wand } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import {
  composite,
  exportCutout,
  fullMask,
  keptRatio,
  paintMask,
  removeUniformBackground,
  type Mask,
} from "@/lib/images/cutout";
import { context2d, drawScaled, loadImage, MAX_CUTOUT, type EncodedImage } from "@/lib/images/process";

type Tool = "auto" | "erase" | "restore";

interface Work {
  width: number;
  height: number;
  source: Uint8ClampedArray;
}

/**
 * Éditeur de détourage plein écran.
 * Repart toujours de la photo d'origine : le résultat est une nouvelle image transparente.
 */
export function CutoutEditor({
  source,
  onCancel,
  onDone,
}: {
  source: Blob;
  onCancel: () => void;
  onDone: (cutout: EncodedImage) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const workRef = useRef<Work | null>(null);
  const maskRef = useRef<Mask | null>(null);
  const historyRef = useRef<Mask[]>([]);
  const drawingRef = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("auto");
  const [tolerance, setTolerance] = useState(22);
  const [brush, setBrush] = useState(26);
  const [canUndo, setCanUndo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [kept, setKept] = useState(1);

  const render = useCallback(() => {
    frameRef.current = null;
    const canvas = canvasRef.current;
    const work = workRef.current;
    const mask = maskRef.current;
    if (!canvas || !work || !mask) return;
    const ctx = context2d(canvas);
    const img = ctx.createImageData(work.width, work.height);
    composite(work.source, mask, img.data);
    ctx.putImageData(img, 0, 0);
  }, []);

  const scheduleRender = useCallback(() => {
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(render);
  }, [render]);

  const pushHistory = () => {
    if (!maskRef.current) return;
    historyRef.current.push(maskRef.current.slice());
    if (historyRef.current.length > 20) historyRef.current.shift();
    setCanUndo(true);
  };

  const runAuto = useCallback(
    (tol: number) => {
      const work = workRef.current;
      if (!work) return;
      maskRef.current = removeUniformBackground(work.source, work.width, work.height, tol);
      setKept(keptRatio(maskRef.current));
      scheduleRender();
    },
    [scheduleRender],
  );

  // Chargement de la photo dans l'espace de travail (1024 px max).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const img = await loadImage(source);
        const canvas = drawScaled(img, MAX_CUTOUT);
        const data = context2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
        if (cancelled) return;
        workRef.current = { width: canvas.width, height: canvas.height, source: data };
        if (canvasRef.current) {
          canvasRef.current.width = canvas.width;
          canvasRef.current.height = canvas.height;
        }
        historyRef.current = [fullMask(canvas.width, canvas.height)];
        maskRef.current = removeUniformBackground(data, canvas.width, canvas.height, 22);
        setKept(keptRatio(maskRef.current));
        setCanUndo(true);
        setReady(true);
        render();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Image illisible.");
      }
    })();
    return () => {
      cancelled = true;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [source, render]);

  const toImageCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      scale: canvas.width / rect.width,
    };
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }, scale: number) => {
    const work = workRef.current;
    const mask = maskRef.current;
    if (!work || !mask) return;
    const radius = (brush / 2) * scale;
    const value = tool === "erase" ? 0 : 255;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / (radius / 3)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      paintMask(mask, work.width, work.height, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, radius, value);
    }
    scheduleRender();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready || tool === "auto") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pushHistory();
    const p = toImageCoords(e);
    drawingRef.current = p;
    stroke(p, p, p.scale);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const p = toImageCoords(e);
    stroke(drawingRef.current, p, p.scale);
    drawingRef.current = p;
  };
  const onPointerUp = () => {
    if (drawingRef.current && maskRef.current) setKept(keptRatio(maskRef.current));
    drawingRef.current = null;
  };

  const undo = () => {
    const prev = historyRef.current.pop();
    if (prev) {
      maskRef.current = prev;
      setKept(keptRatio(prev));
      scheduleRender();
    }
    setCanUndo(historyRef.current.length > 0);
  };

  const reset = () => {
    const work = workRef.current;
    if (!work) return;
    pushHistory();
    maskRef.current = fullMask(work.width, work.height);
    setKept(1);
    scheduleRender();
  };

  const save = async () => {
    const work = workRef.current;
    const mask = maskRef.current;
    if (!work || !mask) return;
    setSaving(true);
    setError(null);
    try {
      onDone(await exportCutout(work.source, mask, work.width, work.height));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-cream" role="dialog" aria-modal="true" aria-label="Détourage">
      <header className="flex items-center justify-between gap-3 px-4 pt-[calc(0.75rem+var(--safe-top))] pb-3">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Annuler
        </Button>
        <h2 className="font-display text-2xl">Détourage</h2>
        <Button size="sm" onClick={save} disabled={!ready || saving}>
          {saving ? "…" : "Valider"}
        </Button>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
        <canvas
          ref={canvasRef}
          data-testid="cutout-canvas"
          className="checkerboard max-h-full max-w-full rounded-2xl"
          style={{ touchAction: "none", cursor: tool === "auto" ? "default" : "crosshair" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {!ready && !error && <p className="absolute text-sm text-muted">Préparation de la photo…</p>}
      </div>

      <div className="space-y-4 px-5 pt-4 pb-[calc(1.25rem+var(--safe-bottom))]">
        {error && <p className="rounded-2xl bg-danger/10 px-4 py-2 text-sm text-danger">{error}</p>}
        {ready && kept < 0.03 && (
          <p className="text-center text-xs text-danger">Presque tout est effacé : réduisez la tolérance.</p>
        )}

        <Segmented<Tool>
          label="Outil"
          value={tool}
          onChange={setTool}
          options={[
            { value: "auto", label: "Fond uni", icon: <Wand /> },
            { value: "erase", label: "Gomme", icon: <Eraser /> },
            { value: "restore", label: "Pinceau", icon: <Brush /> },
          ]}
        />

        {tool === "auto" ? (
          <label className="block">
            <span className="mb-1 flex justify-between text-xs text-muted">
              <span>Tolérance du fond</span>
              <span>{tolerance}</span>
            </span>
            <input
              type="range"
              min={5}
              max={60}
              value={tolerance}
              aria-label="Tolérance du fond"
              onChange={(e) => setTolerance(Number(e.target.value))}
              onPointerUp={() => {
                pushHistory();
                runAuto(tolerance);
              }}
              onKeyUp={() => runAuto(tolerance)}
              className="w-full accent-[var(--mocha)]"
            />
            <span className="mt-1 block text-xs leading-snug text-muted">
              Idéal sur un fond uni (drap, mur, sol). Augmentez si des morceaux de fond restent, diminuez si le vêtement
              s&apos;efface.
            </span>
          </label>
        ) : (
          <label className="block">
            <span className="mb-1 flex justify-between text-xs text-muted">
              <span>{tool === "erase" ? "Taille de la gomme" : "Taille du pinceau"}</span>
              <span>{brush}</span>
            </span>
            <input
              type="range"
              min={6}
              max={80}
              value={brush}
              aria-label="Taille de l'outil"
              onChange={(e) => setBrush(Number(e.target.value))}
              className="w-full accent-[var(--mocha)]"
            />
            <span className="mt-1 block text-xs text-muted">
              {tool === "erase" ? "Glissez le doigt pour effacer le fond restant." : "Glissez le doigt pour rétablir une partie du vêtement."}
            </span>
          </label>
        )}

        <div className="flex gap-3">
          <Button variant="secondary" size="sm" className="flex-1" onClick={undo} disabled={!canUndo} icon={<Undo2 className="size-4" />}>
            Annuler l&apos;action
          </Button>
          <Button variant="secondary" size="sm" className="flex-1" onClick={reset} disabled={!ready} icon={<RotateCcw className="size-4" />}>
            Tout rétablir
          </Button>
        </div>
      </div>
    </div>
  );
}
