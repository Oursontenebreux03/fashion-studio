"use client";

import { Camera, ImagePlus, Scissors } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { context2d, createCanvas, drawScaled, encodePng, loadImage, type EncodedImage } from "@/lib/images/process";
import { CutoutStudio } from "../cutout/CutoutStudio";

/**
 * Personnalisation du visage : photo (appareil ou galerie), recadrage dans un ovale
 * (glisser pour déplacer, pincer ou curseur pour zoomer), adoucissement des bords et
 * luminosité. Option : détourage précis (cheveux) avec le studio de détourage.
 * La photo reste sur le téléphone.
 */
const OUT_W = 400;
const OUT_H = 520;

export function FaceEditor({ onCancel, onDone }: { onCancel: () => void; onDone: (img: EncodedImage) => void }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [feather, setFeather] = useState(14);
  const [bright, setBright] = useState(100);
  const [studioSource, setStudioSource] = useState<Blob | null>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const img = await loadImage(f);
    setPhoto(drawScaled(img, 1600));
    setZoom(1);
    setPos({ x: 0, y: 0 });
  };

  /** Dessine la photo recadrée (rectangle de sortie), avec ou sans ovale adouci. */
  const render = (target: HTMLCanvasElement, oval: boolean) => {
    if (!photo) return;
    const ctx = context2d(target);
    ctx.clearRect(0, 0, OUT_W, OUT_H);
    const base = Math.max(OUT_W / photo.width, OUT_H / photo.height);
    const s = base * zoom;
    ctx.drawImage(photo, OUT_W / 2 - (photo.width * s) / 2 + pos.x, OUT_H / 2 - (photo.height * s) / 2 + pos.y, photo.width * s, photo.height * s);
    // Luminosité calculée pixel par pixel (ctx.filter n'existe pas sur tous les iPhone).
    if (bright !== 100) {
      const img = ctx.getImageData(0, 0, OUT_W, OUT_H);
      const k = bright / 100;
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = Math.min(255, img.data[i] * k);
        img.data[i + 1] = Math.min(255, img.data[i + 1] * k);
        img.data[i + 2] = Math.min(255, img.data[i + 2] * k);
      }
      ctx.putImageData(img, 0, 0);
    }
    if (oval) {
      // Ovale aux bords adoucis : dégradé radial étiré, appliqué comme masque.
      const m = createCanvas(OUT_W, OUT_H);
      const mc = context2d(m);
      mc.translate(OUT_W / 2, OUT_H / 2);
      mc.scale(1, OUT_H / OUT_W);
      const r = OUT_W / 2 - 4;
      const g = mc.createRadialGradient(0, 0, Math.max(0, r - feather * 2), 0, 0, r);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      mc.fillStyle = g;
      mc.beginPath();
      mc.arc(0, 0, r, 0, Math.PI * 2);
      mc.fill();
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(m, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    }
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (c && photo) render(c, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rendu à chaque réglage
  }, [photo, zoom, pos, bright]);

  const exportOval = async () => {
    const c = createCanvas(OUT_W, OUT_H);
    render(c, true);
    onDone(await encodePng(c));
  };

  const openStudio = async () => {
    const c = createCanvas(OUT_W, OUT_H);
    render(c, false);
    const png = await encodePng(c);
    setStudioSource(png.blob);
  };

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      drag.current = null;
    } else drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = e.currentTarget.getBoundingClientRect();
    const k = OUT_W / rect.width;
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      setZoom(Math.min(6, Math.max(0.5, pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d))));
    } else if (drag.current) {
      setPos({ x: drag.current.px + (e.clientX - drag.current.x) * k, y: drag.current.py + (e.clientY - drag.current.y) * k });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
  };

  if (studioSource) {
    return <CutoutStudio source={studioSource} onCancel={() => setStudioSource(null)} onDone={(img) => onDone(img)} />;
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-cream" role="dialog" aria-modal="true" aria-label="Mon visage">
      <header className="flex items-center justify-between gap-3 px-4 pt-[calc(0.6rem+var(--safe-top))] pb-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Annuler
        </Button>
        <h2 className="font-display text-2xl">Mon visage</h2>
        <Button size="sm" onClick={exportOval} disabled={!photo}>
          Valider
        </Button>
      </header>

      <input ref={camRef} type="file" accept="image/*" capture="user" className="hidden" data-testid="face-camera" onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="face-file" onChange={(e) => pick(e.target.files?.[0])} />

      <div className="flex min-h-0 flex-1 items-center justify-center px-6">
        {photo ? (
          <div className="relative w-full max-w-[300px]" style={{ aspectRatio: `${OUT_W} / ${OUT_H}` }}>
            <canvas
              ref={canvasRef}
              width={OUT_W}
              height={OUT_H}
              data-testid="face-canvas"
              className="absolute inset-0 size-full rounded-3xl"
              style={{ touchAction: "none" }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
            {/* Repère ovale : le visage (front → menton) doit le remplir. */}
            <svg viewBox={`0 0 ${OUT_W} ${OUT_H}`} className="pointer-events-none absolute inset-0 size-full">
              <defs>
                <mask id="oval-hole">
                  <rect width={OUT_W} height={OUT_H} fill="#fff" />
                  <ellipse cx={OUT_W / 2} cy={OUT_H / 2} rx={OUT_W / 2 - 4} ry={OUT_H / 2 - 4} fill="#000" />
                </mask>
              </defs>
              <rect width={OUT_W} height={OUT_H} fill="rgba(246,240,231,.78)" mask="url(#oval-hole)" />
              <ellipse cx={OUT_W / 2} cy={OUT_H / 2} rx={OUT_W / 2 - 4} ry={OUT_H / 2 - 4} fill="none" stroke="#c4497a" strokeWidth="3" strokeDasharray="10 8" />
              <line x1={OUT_W * 0.3} x2={OUT_W * 0.7} y1={OUT_H * 0.44} y2={OUT_H * 0.44} stroke="#c4497a" strokeOpacity=".45" strokeWidth="2" />
            </svg>
          </div>
        ) : (
          <div className="max-w-xs text-center">
            <p className="font-display text-2xl">Une photo de face</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Lumière du jour, visage bien de face, regard droit, cheveux dégagés si possible. La photo reste sur ce téléphone.
            </p>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line bg-ivory px-4 pt-3 pb-[calc(0.8rem+var(--safe-bottom))]">
        {photo && (
          <>
            <p className="text-xs leading-snug text-muted">Glissez la photo pour placer le visage dans l&apos;ovale, les yeux sur la ligne. Pincez pour zoomer.</p>
            <label className="flex items-center gap-3 text-xs text-muted">
              Zoom
              <input type="range" min={0.5} max={6} step={0.05} value={zoom} aria-label="Zoom de la photo" onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <label className="flex items-center gap-3 text-xs text-muted">
              Luminosité
              <input type="range" min={70} max={130} value={bright} aria-label="Luminosité" onChange={(e) => setBright(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <label className="flex items-center gap-3 text-xs text-muted">
              Bords adoucis
              <input type="range" min={0} max={40} value={feather} aria-label="Adoucissement de l'ovale" onChange={(e) => setFeather(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <Button variant="secondary" size="sm" className="w-full" icon={<Scissors className="size-4" />} onClick={openStudio}>
              Détourer précisément (cheveux) au lieu de l&apos;ovale
            </Button>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant={photo ? "ghost" : "primary"} size="sm" icon={<Camera className="size-4" />} onClick={() => camRef.current?.click()}>
            Prendre une photo
          </Button>
          <Button variant={photo ? "ghost" : "secondary"} size="sm" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
            Galerie
          </Button>
        </div>
      </div>
    </div>
  );
}
