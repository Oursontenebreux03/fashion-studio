"use client";

import { Camera, ImagePlus, Scissors, Sparkles, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cutoutHead, NoPersonError } from "@/lib/images/faceSegment";
import { context2d, createCanvas, drawScaled, encodePng, loadImage, type EncodedImage } from "@/lib/images/process";
import { CutoutStudio } from "../cutout/CutoutStudio";
import { tr } from "@/lib/i18n";

/**
 * Tête du personnage : photo (appareil ou galerie), recadrage (glisser, pincer), luminosité, puis
 *  - détourage AUTOMATIQUE (visage + cheveux, MediaPipe, sur le téléphone),
 *  - ou ovale aux bords adoucis,
 *  - ou détourage à la main avec le studio,
 *  - ou une photo déjà détourée (PNG transparent), utilisée telle quelle.
 * La photo reste sur le téléphone.
 */
const OUT_W = 400;
const OUT_H = 520;

export function FaceEditor({ onCancel, onDone }: { onCancel: () => void; onDone: (img: EncodedImage) => void }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pngRef = useRef<HTMLInputElement>(null);
  const autoRef = useRef<HTMLCanvasElement>(null);
  const [auto, setAuto] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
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
    setAuto(null);
    setMsg(null);
  };

  /** Photo déjà détourée : on garde sa transparence et on la recadre au plus près. */
  const pickCutout = async (f: File | undefined) => {
    if (!f) return;
    const img = drawScaled(await loadImage(f), 1200);
    const ctx = context2d(img);
    const d = ctx.getImageData(0, 0, img.width, img.height).data;
    let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++)
        if (d[(y * img.width + x) * 4 + 3] > 16) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return setMsg(tr("Cette image est entièrement transparente."));
    const out = createCanvas(x1 - x0 + 1, y1 - y0 + 1);
    context2d(out).drawImage(img, -x0, -y0);
    onDone(await encodePng(out));
  };

  const runAuto = async () => {
    const c = createCanvas(OUT_W, OUT_H);
    render(c, false);
    setBusy(true);
    setMsg(null);
    try {
      setAuto(await cutoutHead(c));
    } catch (e) {
      setMsg(
        e instanceof NoPersonError
          ? tr("Aucun visage reconnu sur cette photo. Essayez une photo bien de face, ou l'ovale, ou le détourage à la main.")
          : navigator.onLine
            ? tr("Le détourage automatique n'a pas pu démarrer sur cet appareil. Utilisez l'ovale ou le détourage à la main.")
            : tr("Le détourage automatique se télécharge une seule fois (~15 Mo) : connectez-vous à Internet pour la première utilisation."),
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const c = autoRef.current;
    if (!c || !auto) return;
    const ctx = context2d(c);
    ctx.clearRect(0, 0, OUT_W, OUT_H);
    ctx.drawImage(auto, 0, 0);
  }, [auto]);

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
    <div className="fixed inset-0 z-[70] flex flex-col bg-cream" role="dialog" aria-modal="true" aria-label={tr("Ma tête")}>
      <header className="flex items-center justify-between gap-3 px-4 pt-[calc(0.6rem+var(--safe-top))] pb-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {tr("Annuler")}
        </Button>
        <h2 className="font-display text-2xl">{tr("Ma tête")}</h2>
        <Button size="sm" onClick={exportOval} disabled={!photo || Boolean(auto)}>
          {tr("Valider")}
        </Button>
      </header>

      <input ref={camRef} type="file" accept="image/*" capture="user" className="hidden" data-testid="face-camera" onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="face-file" onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={pngRef} type="file" accept="image/png,image/webp" className="hidden" data-testid="face-png" onChange={(e) => pickCutout(e.target.files?.[0])} />

      <div className="flex min-h-0 flex-1 items-center justify-center px-6">
        {auto ? (
          <div className="relative w-full max-w-[300px] rounded-3xl bg-[repeating-conic-gradient(#e9e2d6_0_25%,#f6f0e7_0_50%)] bg-[length:24px_24px]" style={{ aspectRatio: `${OUT_W} / ${OUT_H}` }}>
            <canvas ref={autoRef} width={OUT_W} height={OUT_H} data-testid="face-auto" className="absolute inset-0 size-full" />
          </div>
        ) : photo ? (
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
            <p className="font-display text-2xl">{tr("Une photo de face")}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {tr("Lumière du jour, visage bien de face, regard droit, fond simple. Grimaces bienvenues : c'est pour rire ! La photo reste sur ce téléphone.")}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line bg-ivory px-4 pt-3 pb-[calc(0.8rem+var(--safe-bottom))]">
        {msg && (
          <p role="status" className="rounded-xl bg-blush/40 px-3 py-2 text-xs leading-snug">
            {msg}
          </p>
        )}
        {auto && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAuto(null)}>
              {tr("Retour au recadrage")}
            </Button>
            <Button size="sm" onClick={async () => onDone(await encodePng(auto))}>
              {tr("Utiliser cette tête")}
            </Button>
          </div>
        )}
        {photo && !auto && (
          <>
            <p className="text-xs leading-snug text-muted">{tr("Placez le visage dans l'ovale, les yeux sur la ligne, le menton en bas (glisser, pincer). « Valider » garde l'ovale ; « Détourage auto » garde aussi les cheveux.")}</p>
            <label className="flex items-center gap-3 text-xs text-muted">
              {tr("Zoom")}
              <input type="range" min={0.5} max={6} step={0.05} value={zoom} aria-label={tr("Zoom de la photo")} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <label className="flex items-center gap-3 text-xs text-muted">
              {tr("Luminosité")}
              <input type="range" min={70} max={130} value={bright} aria-label={tr("Luminosité")} onChange={(e) => setBright(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <label className="flex items-center gap-3 text-xs text-muted">
              {tr("Bords adoucis")}
              <input type="range" min={0} max={40} value={feather} aria-label={tr("Adoucissement de l'ovale")} onChange={(e) => setFeather(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="blush" size="sm" icon={<Sparkles className="size-4" />} onClick={runAuto} disabled={busy}>
                {busy ? tr("Détourage…") : tr("Détourage auto")}
              </Button>
              <Button variant="secondary" size="sm" icon={<Scissors className="size-4" />} onClick={openStudio}>
                {tr("À la main")}
              </Button>
            </div>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant={photo ? "ghost" : "primary"} size="sm" icon={<Camera className="size-4" />} onClick={() => camRef.current?.click()}>
            {tr("Prendre une photo")}
          </Button>
          <Button variant={photo ? "ghost" : "secondary"} size="sm" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
            {tr("Galerie")}
          </Button>
        </div>
        {!photo && (
          <Button variant="ghost" size="sm" className="w-full" icon={<Upload className="size-4" />} onClick={() => pngRef.current?.click()}>
            {tr("J'ai déjà une photo détourée (PNG)")}
          </Button>
        )}
      </div>
    </div>
  );
}
