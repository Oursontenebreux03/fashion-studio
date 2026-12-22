"use client";

import { Brush, Eraser, Eye, EyeOff, Hand, Lasso, Minus, Plus, Redo2, Trash2, Undo2, Wand, Waypoints } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { exportCutout, fullMask, keptRatio, paintMask, removeUniformBackground, type Mask } from "@/lib/images/cutout";
import { alphaMask } from "@/lib/images/incoming";
import { context2d, drawScaled, loadImage, MAX_CUTOUT, type EncodedImage } from "@/lib/images/process";
import { cn } from "@/lib/utils";
import { dist, distToSegment, fitView, polygonArea, simplify, toImage, toScreen, zoomAt, type Pt, type View } from "./geometry";
import { applyContour, rasterizePolygon, type ContourMode } from "./mask";
import { tr } from "@/lib/i18n";

/**
 * Studio de détourage plein écran.
 *
 *  - Zoom (pincer à deux doigts, molette, boutons) et déplacement, sans jamais déformer l'image.
 *  - Loupe flottante, dans le coin opposé au doigt, pendant le tracé.
 *  - Contour libre (au doigt) ou point par point ; une fois fermé, l'extérieur devient transparent.
 *    Le dernier contour reste modifiable (déplacer, ajouter, supprimer des points).
 *  - Gomme, pinceau de restauration, fond uni automatique, annuler / rétablir, adoucissement.
 *  - Aperçu sur différents fonds ; export en vrai PNG transparent.
 * La photo d'origine n'est jamais modifiée : seul le masque (l'opacité de chaque pixel) change.
 */

type Tool = "move" | "lasso" | "points" | "erase" | "restore" | "auto";
type Bg = "checker" | "white" | "black" | "gray" | "beige";

interface Work {
  w: number;
  h: number;
  source: Uint8ClampedArray; // pixels de la photo (lecture seule)
  sourceCanvas: HTMLCanvasElement;
  rgba: ImageData; // photo + opacité du masque
  masked: HTMLCanvasElement;
  /** Masque de départ : tout, ou l'opacité d'origine si l'image arrive déjà détourée. */
  base: Mask;
}

interface Contour {
  points: Pt[];
  closed: boolean;
  /** Masque avant application du contour : permet de modifier le contour après coup. */
  base: Mask | null;
}

interface Snapshot {
  mask: Mask;
  contour: Contour;
}

type Gesture =
  | { kind: "none" }
  | { kind: "pinch"; d0: number; mid0: Pt; view0: View }
  | { kind: "pan"; start: Pt; view0: View }
  | { kind: "lasso"; path: Pt[] }
  | { kind: "brush"; last: Pt }
  | { kind: "dragPoint"; index: number; moved: boolean; start: Pt }
  | { kind: "tap"; start: Pt; downAt: number };

const BG_COLORS: Record<Exclude<Bg, "checker">, string> = { white: "#ffffff", black: "#111111", gray: "#8a8a8a", beige: "#e8dccb" };
const LOUPE = 132; // taille CSS de la loupe
const LOUPE_ZOOM = 3;
const HISTORY_LIMIT = 10;
const EMPTY_CONTOUR: Contour = { points: [], closed: false, base: null };

export function CutoutStudio({ source, onCancel, onDone }: { source: Blob; onCancel: () => void; onDone: (cutout: EncodedImage) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);

  const work = useRef<Work | null>(null);
  const mask = useRef<Mask | null>(null);
  const contour = useRef<Contour>(EMPTY_CONTOUR);
  const history = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const view = useRef<View>({ scale: 1, ox: 0, oy: 0 });
  const userMovedView = useRef(false);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<Gesture>({ kind: "none" });
  const cursor = useRef<Pt | null>(null);
  const selected = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const fitScale = useRef(1);

  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [preCut, setPreCut] = useState(false); // image reçue avec un fond déjà transparent
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("lasso");
  const [mode, setMode] = useState<ContourMode>("keep");
  const [feather, setFeather] = useState(1);
  const [brush, setBrush] = useState(28);
  const [tolerance, setTolerance] = useState(22);
  const [bg, setBg] = useState<Bg>("checker");
  const [ghost, setGhost] = useState(true);
  const [loupeAt, setLoupeAt] = useState<null | "tl" | "tr" | "bl" | "br">(null);
  const [ui, setUi] = useState({ canUndo: false, canRedo: false, zoom: 100, kept: 100, points: 0, closed: false, hasSelection: false });
  const [saving, setSaving] = useState(false);

  // Les réglages courants, lus par les gestionnaires d'évènements.
  const live = useRef({ tool, mode, feather, brush, ghost, bg });
  live.current = { tool, mode, feather, brush, ghost, bg };

  const syncUi = useCallback(() => {
    const c = contour.current;
    setUi({
      canUndo: history.current.length > 0,
      canRedo: future.current.length > 0,
      zoom: Math.round((view.current.scale / fitScale.current) * 100),
      kept: mask.current ? Math.round(keptRatio(mask.current) * 100) : 100,
      points: c.points.length,
      closed: c.closed,
      hasSelection: selected.current !== null,
    });
  }, []);

  // ------------------------------------------------------------------ rendu

  const checker = useRef<CanvasPattern | null>(null);
  const drawScene = useCallback((ctx: CanvasRenderingContext2D, v: View, w: number, h: number, overlayScale = 1) => {
    const wk = work.current;
    if (!wk) return;
    const { bg: background, ghost: showGhost } = live.current;
    if (background === "checker") {
      if (!checker.current) {
        const t = document.createElement("canvas");
        t.width = t.height = 16;
        const tc = t.getContext("2d")!;
        tc.fillStyle = "#f4f1ec";
        tc.fillRect(0, 0, 16, 16);
        tc.fillStyle = "#e2dbd0";
        tc.fillRect(0, 0, 8, 8);
        tc.fillRect(8, 8, 8, 8);
        checker.current = ctx.createPattern(t, "repeat");
      }
      ctx.fillStyle = checker.current!;
    } else ctx.fillStyle = BG_COLORS[background];
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.scale, v.scale);
    // Au-delà d'un fort zoom, on affiche les pixels nets pour suivre précisément les bords.
    ctx.imageSmoothingEnabled = v.scale < 3;
    if (showGhost) {
      ctx.globalAlpha = 0.3;
      ctx.drawImage(wk.sourceCanvas, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(wk.masked, 0, 0);
    ctx.restore();

    // Contour et points (en repère écran).
    const c = contour.current;
    const g = gesture.current;
    const path = g.kind === "lasso" ? g.path : c.points;
    if (path.length) {
      const pts = path.map((p) => toScreen(v, p));
      const closed = g.kind === "lasso" ? false : c.closed;
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (closed) ctx.closePath();
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = 4 * overlayScale;
      ctx.stroke();
      ctx.strokeStyle = "#c4497a";
      ctx.lineWidth = 2 * overlayScale;
      ctx.stroke();
      if (g.kind !== "lasso") {
        pts.forEach((p, i) => {
          ctx.beginPath();
          ctx.arc(p.x, p.y, (i === selected.current ? 7 : 5) * overlayScale, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 && !closed ? "#c4497a" : i === selected.current ? "#1f1a17" : "#fff";
          ctx.fill();
          ctx.lineWidth = 2 * overlayScale;
          ctx.strokeStyle = "#c4497a";
          ctx.stroke();
        });
      }
    }
    // Taille de la gomme / du pinceau.
    if ((live.current.tool === "erase" || live.current.tool === "restore") && cursor.current) {
      const p = cursor.current;
      ctx.beginPath();
      ctx.arc(toScreen(v, p).x, toScreen(v, p).y, (live.current.brush / 2) * (v.scale / view.current.scale), 0, Math.PI * 2);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3 * overlayScale;
      ctx.stroke();
      ctx.strokeStyle = "#1f1a17";
      ctx.lineWidth = 1.2 * overlayScale;
      ctx.stroke();
    }
  }, []);

  const render = useCallback(() => {
    frame.current = null;
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box || !work.current) return;
    const dpr = window.devicePixelRatio || 1;
    const w = box.clientWidth;
    const h = box.clientHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, view.current, w, h);
    canvas.dataset.scale = String(view.current.scale);
    canvas.dataset.ox = String(view.current.ox);
    canvas.dataset.oy = String(view.current.oy);

    // Loupe : la zone sous le doigt, agrandie, centrée sur le point visé.
    const loupe = loupeRef.current;
    const at = cursor.current;
    if (loupe && at && loupe.style.display !== "none") {
      const lctx = loupe.getContext("2d")!;
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = Math.min(view.current.scale * LOUPE_ZOOM, 24);
      const lv: View = { scale: s, ox: LOUPE / 2 - at.x * s, oy: LOUPE / 2 - at.y * s };
      drawScene(lctx, lv, LOUPE, LOUPE, 1);
      lctx.strokeStyle = "rgba(31,26,23,0.85)";
      lctx.lineWidth = 1;
      lctx.beginPath();
      lctx.moveTo(LOUPE / 2, LOUPE / 2 - 10);
      lctx.lineTo(LOUPE / 2, LOUPE / 2 + 10);
      lctx.moveTo(LOUPE / 2 - 10, LOUPE / 2);
      lctx.lineTo(LOUPE / 2 + 10, LOUPE / 2);
      lctx.stroke();
    }
  }, [drawScene]);

  const schedule = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(render);
  }, [render]);

  /** Recopie l'opacité du masque dans l'image affichée (toute l'image ou une zone). */
  const recomposite = useCallback((x0 = 0, y0 = 0, x1?: number, y1?: number) => {
    const wk = work.current;
    const m = mask.current;
    if (!wk || !m) return;
    const X1 = Math.min(wk.w - 1, x1 ?? wk.w - 1);
    const Y1 = Math.min(wk.h - 1, y1 ?? wk.h - 1);
    const X0 = Math.max(0, x0);
    const Y0 = Math.max(0, y0);
    const d = wk.rgba.data;
    for (let y = Y0; y <= Y1; y++) {
      let i = y * wk.w + X0;
      for (let x = X0; x <= X1; x++, i++) d[i * 4 + 3] = Math.min(m[i], wk.source[i * 4 + 3]);
    }
    context2d(wk.masked).putImageData(wk.rgba, 0, 0, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1);
  }, []);

  // ------------------------------------------------------------------ historique

  const snapshot = (): Snapshot => ({ mask: mask.current!.slice(), contour: { ...contour.current, points: contour.current.points.slice() } });
  const pushHistory = () => {
    history.current.push(snapshot());
    if (history.current.length > HISTORY_LIMIT) history.current.shift();
    future.current = [];
  };
  const restore = (s: Snapshot) => {
    mask.current = s.mask;
    contour.current = s.contour;
    selected.current = null;
    recomposite();
    syncUi();
    schedule();
  };
  const undo = () => {
    const prev = history.current.pop();
    if (!prev) return;
    future.current.push({ mask: mask.current!, contour: contour.current });
    restore(prev);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    history.current.push({ mask: mask.current!, contour: contour.current });
    restore(next);
  };

  // ------------------------------------------------------------------ contour

  const applyCurrentContour = useCallback(() => {
    const wk = work.current;
    const c = contour.current;
    if (!wk || !c.closed || !c.base || c.points.length < 3) return;
    const poly = rasterizePolygon(c.points, wk.w, wk.h, live.current.feather);
    mask.current = applyContour(c.base, poly, live.current.mode);
    recomposite();
    syncUi();
    schedule();
  }, [recomposite, schedule, syncUi]);

  /** Ferme le contour : l'extérieur (ou l'intérieur en mode « retirer ») devient transparent. */
  const closeContour = (points: Pt[]) => {
    pushHistory();
    contour.current = { points, closed: true, base: mask.current!.slice() };
    selected.current = null;
    applyCurrentContour();
  };

  /** Fige le contour actuel (il n'est plus modifiable) avant une autre opération. */
  const commitContour = () => {
    if (contour.current.points.length) contour.current = EMPTY_CONTOUR;
    selected.current = null;
  };

  const deleteContour = () => {
    const c = contour.current;
    if (!c.points.length) return;
    pushHistory();
    if (c.closed && c.base) {
      mask.current = c.base.slice();
      recomposite();
    }
    contour.current = EMPTY_CONTOUR;
    selected.current = null;
    syncUi();
    schedule();
  };

  // Mode « garder / retirer » ou adoucissement modifiés : on réapplique le contour fermé.
  useEffect(() => {
    if (contour.current.closed && contour.current.base) applyCurrentContour();
  }, [mode, feather, applyCurrentContour]);

  useEffect(() => {
    schedule();
  }, [bg, ghost, tool, schedule]);

  // ------------------------------------------------------------------ chargement

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const img = await loadImage(source);
        const sourceCanvas = drawScaled(img, MAX_CUTOUT);
        const w = sourceCanvas.width;
        const h = sourceCanvas.height;
        const data = context2d(sourceCanvas).getImageData(0, 0, w, h);
        const masked = document.createElement("canvas");
        masked.width = w;
        masked.height = h;
        if (cancelled) return;
        work.current = { w, h, source: data.data.slice(), sourceCanvas, rgba: data, masked, base: alphaMask(data.data) ?? fullMask(w, h) };
        mask.current = work.current.base.slice();
        if (alphaMask(work.current.source)) {
          // Déjà détouré : seules des retouches sont utiles, et le fond uni n'existe plus.
          setPreCut(true);
          setStarted(true);
          setTool("erase");
        }
        recomposite();
        const box = boxRef.current!;
        view.current = fitView(w, h, box.clientWidth, box.clientHeight);
        fitScale.current = view.current.scale;
        setReady(true);
        syncUi();
        schedule();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : tr("Image illisible."));
      }
    })();
    return () => {
      cancelled = true;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      const wk = work.current;
      if (wk) wk.sourceCanvas.width = wk.masked.width = 0;
      work.current = null;
    };
  }, [source, recomposite, schedule, syncUi]);

  // Taille du canevas = taille de la zone d'affichage (en pixels physiques, pour la netteté).
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(() => {
      const canvas = canvasRef.current;
      const loupe = loupeRef.current;
      const dpr = window.devicePixelRatio || 1;
      if (canvas) {
        canvas.width = Math.round(box.clientWidth * dpr);
        canvas.height = Math.round(box.clientHeight * dpr);
      }
      if (loupe) loupe.width = loupe.height = Math.round(LOUPE * dpr);
      const wk = work.current;
      if (wk && !userMovedView.current) {
        view.current = fitView(wk.w, wk.h, box.clientWidth, box.clientHeight);
        fitScale.current = view.current.scale;
        syncUi();
      }
      schedule();
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [schedule, syncUi]);

  // ------------------------------------------------------------------ zoom

  const clampScale = (s: number) => Math.min(Math.max(s, fitScale.current * 0.5), Math.max(fitScale.current * 16, 12));

  const zoomBy = (factor: number, anchor?: Pt) => {
    const box = boxRef.current;
    if (!box) return;
    const a = anchor ?? { x: box.clientWidth / 2, y: box.clientHeight / 2 };
    view.current = zoomAt(view.current, a, clampScale(view.current.scale * factor));
    userMovedView.current = true;
    syncUi();
    schedule();
  };

  const fit = () => {
    const box = boxRef.current;
    const wk = work.current;
    if (!box || !wk) return;
    view.current = fitView(wk.w, wk.h, box.clientWidth, box.clientHeight);
    userMovedView.current = false;
    syncUi();
    schedule();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zoomBy n'utilise que des refs
  }, [ready]);

  // ------------------------------------------------------------------ pointeurs

  const local = (e: React.PointerEvent): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const placeLoupe = (p: Pt | null) => {
    const box = boxRef.current;
    if (!p || !box) return setLoupeAt(null);
    const left = p.x < box.clientWidth / 2;
    const top = p.y < LOUPE + 40;
    setLoupeAt(top ? (left ? "br" : "bl") : left ? "tr" : "tl");
  };

  const hitPoint = (p: Pt, touch: boolean): number => {
    const r = touch ? 22 : 12;
    const pts = contour.current.points;
    let best = -1;
    let bestD = r;
    pts.forEach((q, i) => {
      const d = dist(toScreen(view.current, q), p);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

  const paintAt = (from: Pt, to: Pt) => {
    const wk = work.current;
    const m = mask.current;
    if (!wk || !m) return;
    const radius = live.current.brush / 2 / view.current.scale;
    const value = live.current.tool === "erase" ? 0 : 255;
    const steps = Math.max(1, Math.ceil(dist(from, to) / Math.max(0.5, radius / 3)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      paintMask(m, wk.w, wk.h, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, radius, value as 0 | 255);
    }
    recomposite(Math.floor(Math.min(from.x, to.x) - radius - 2), Math.floor(Math.min(from.y, to.y) - radius - 2), Math.ceil(Math.max(from.x, to.x) + radius + 2), Math.ceil(Math.max(from.y, to.y) + radius + 2));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready || !started) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);

    // Deux doigts : pincer pour zoomer / déplacer. Le geste en cours est annulé proprement.
    if (pointers.current.size === 2) {
      const g = gesture.current;
      if (g.kind === "brush") undo();
      const [a, b] = [...pointers.current.values()];
      gesture.current = { kind: "pinch", d0: dist(a, b), mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view0: { ...view.current } };
      cursor.current = null;
      placeLoupe(null);
      schedule();
      return;
    }
    if (pointers.current.size > 2) return;

    const img = toImage(view.current, p);
    const t = live.current.tool;
    if (t === "move" || t === "auto") {
      gesture.current = { kind: "pan", start: p, view0: { ...view.current } };
      return;
    }
    cursor.current = img;
    placeLoupe(p);
    if (t === "lasso") {
      if (contour.current.points.length) commitContour();
      gesture.current = { kind: "lasso", path: [img] };
    } else if (t === "points") {
      const hit = hitPoint(p, e.pointerType !== "mouse");
      gesture.current = hit >= 0 ? { kind: "dragPoint", index: hit, moved: false, start: p } : { kind: "tap", start: p, downAt: Date.now() };
    } else {
      commitContour();
      pushHistory();
      gesture.current = { kind: "brush", last: img };
      paintAt(img, img);
    }
    syncUi();
    schedule();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready) return;
    const p = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    const img = toImage(view.current, p);

    if (g.kind === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = clampScale(g.view0.scale * (dist(a, b) / Math.max(1, g.d0)));
      const anchorImg = toImage(g.view0, g.mid0);
      view.current = { scale: s, ox: mid.x - anchorImg.x * s, oy: mid.y - anchorImg.y * s };
      userMovedView.current = true;
      syncUi();
      schedule();
      return;
    }
    if (g.kind === "pan") {
      view.current = { ...g.view0, ox: g.view0.ox + p.x - g.start.x, oy: g.view0.oy + p.y - g.start.y };
      userMovedView.current = true;
      schedule();
      return;
    }

    // Survol à la souris : aperçu de la gomme / du pinceau.
    if (g.kind === "none") {
      if (e.pointerType === "mouse" && (live.current.tool === "erase" || live.current.tool === "restore")) {
        cursor.current = img;
        schedule();
      }
      return;
    }

    cursor.current = img;
    placeLoupe(p);
    if (g.kind === "lasso") {
      const last = g.path[g.path.length - 1];
      if (dist(toScreen(view.current, last), p) >= 1.5) g.path.push(img);
    } else if (g.kind === "brush") {
      paintAt(g.last, img);
      g.last = img;
    } else if (g.kind === "dragPoint") {
      if (!g.moved && dist(p, g.start) > 3) {
        g.moved = true;
        pushHistory();
      }
      if (g.moved) {
        const wk = work.current!;
        contour.current.points[g.index] = { x: Math.max(0, Math.min(wk.w, img.x)), y: Math.max(0, Math.min(wk.h, img.y)) };
      }
    }
    schedule();
  };

  const endPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g.kind === "pinch") {
      if (pointers.current.size === 0) gesture.current = { kind: "none" };
      return;
    }
    if (pointers.current.size > 0) return;
    gesture.current = { kind: "none" };
    placeLoupe(null);
    if (e.pointerType !== "mouse") cursor.current = null;
    const p = local(e);
    const touch = e.pointerType !== "mouse";

    if (g.kind === "lasso") {
      const minArea = (12 / view.current.scale) ** 2;
      if (g.path.length >= 3 && Math.abs(polygonArea(g.path)) > minArea) {
        let eps = 0.9 / view.current.scale;
        let pts = simplify(g.path, eps);
        while (pts.length > 300) pts = simplify(g.path, (eps *= 1.6));
        closeContour(pts);
      }
    } else if (g.kind === "dragPoint") {
      if (g.moved) {
        if (contour.current.closed) applyCurrentContour();
      } else if (g.index === 0 && !contour.current.closed && contour.current.points.length >= 3) {
        closeContour(contour.current.points.slice());
      } else {
        selected.current = selected.current === g.index ? null : g.index;
      }
    } else if (g.kind === "tap" && dist(p, g.start) < 8) {
      const c = contour.current;
      const img = toImage(view.current, p);
      if (c.closed) {
        // Contour fermé : toucher près d'un segment insère un point à cet endroit.
        let best = -1;
        let bestD = touch ? 22 : 12;
        c.points.forEach((a, i) => {
          const b = c.points[(i + 1) % c.points.length];
          const { d } = distToSegment(p, toScreen(view.current, a), toScreen(view.current, b));
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        if (best >= 0) {
          pushHistory();
          c.points.splice(best + 1, 0, img);
          selected.current = best + 1;
          applyCurrentContour();
        } else selected.current = null;
      } else {
        if (!c.points.length) commitContour();
        pushHistory();
        contour.current = { ...contour.current, points: [...contour.current.points, img] };
      }
    }
    syncUi();
    schedule();
  };

  // ------------------------------------------------------------------ actions

  const runAuto = (tol = tolerance) => {
    const wk = work.current;
    if (!wk) return;
    commitContour();
    pushHistory();
    mask.current = removeUniformBackground(wk.source, wk.w, wk.h, tol);
    recomposite();
    syncUi();
    schedule();
  };

  const resetAll = () => {
    const wk = work.current;
    if (!wk) return;
    pushHistory();
    mask.current = wk.base.slice();
    contour.current = EMPTY_CONTOUR;
    selected.current = null;
    recomposite();
    syncUi();
    schedule();
  };

  const deleteSelectedPoint = () => {
    const i = selected.current;
    const c = contour.current;
    if (i === null) return;
    if (c.closed && c.points.length <= 3) return deleteContour();
    pushHistory();
    c.points = c.points.filter((_, j) => j !== i);
    selected.current = null;
    if (c.closed) applyCurrentContour();
    syncUi();
    schedule();
  };

  const save = async () => {
    const wk = work.current;
    const m = mask.current;
    if (!wk || !m) return;
    setSaving(true);
    setError(null);
    try {
      onDone(await exportCutout(wk.source, m, wk.w, wk.h));
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Enregistrement impossible."));
      setSaving(false);
    }
  };

  // ------------------------------------------------------------------ interface

  const hint: Record<Tool, string> = {
    move: tr("Glissez pour déplacer l'image. Pincez à deux doigts (ou molette) pour zoomer."),
    lasso: tr("Dessinez le contour du vêtement d'un seul trait : en relâchant, le contour se ferme et l'extérieur s'efface."),
    points: ui.closed
      ? tr("Glissez un point pour le déplacer, touchez un trait pour ajouter un point, touchez un point pour le sélectionner.")
      : tr("Touchez autour du vêtement pour placer des points, puis touchez le premier point (ou « Fermer ») pour fermer."),
    erase: tr("Glissez pour effacer. Zoomez pour les détails : la taille suit l'écran."),
    restore: tr("Glissez pour faire réapparaître une zone effacée par erreur."),
    auto: tr("Retire automatiquement un fond uni (drap, mur, sol) en partant des bords."),
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-cream" role="dialog" aria-modal="true" aria-label={tr("Détourage")}>
      <header className="flex items-center justify-between gap-3 px-4 pt-[calc(0.6rem+var(--safe-top))] pb-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {tr("Annuler")}
        </Button>
        <div className="text-center">
          <h2 className="font-display text-2xl leading-none">{tr("Détourage")}</h2>
          <p className="text-[11px] text-muted" data-testid="kept">
            {tr("{0} % conservé · zoom {1} %", ui.kept, ui.zoom)}
          </p>
        </div>
        <Button size="sm" onClick={save} disabled={!ready || saving || !started}>
          {saving ? "…" : tr("Valider")}
        </Button>
      </header>

      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          data-testid="cutout-canvas"
          className="absolute inset-0 size-full"
          style={{ touchAction: "none", cursor: tool === "move" || tool === "auto" ? "grab" : "crosshair" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse" && gesture.current.kind === "none") {
              cursor.current = null;
              schedule();
            }
          }}
        />

        {/* Loupe : toujours dans le coin opposé au doigt. */}
        <canvas
          ref={loupeRef}
          data-testid="loupe"
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute rounded-full border-4 border-ivory shadow-xl",
            // Sous les barres d'outils du haut, au-dessus de celles du bas.
            loupeAt === "tl" && "top-14 left-3",
            loupeAt === "tr" && "top-14 right-3",
            loupeAt === "bl" && "bottom-16 left-3",
            loupeAt === "br" && "right-3 bottom-16",
          )}
          style={{ width: LOUPE, height: LOUPE, display: loupeAt ? "block" : "none" }}
        />

        {/* Fond d'aperçu + affichage du fond supprimé */}
        <div className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-ivory/90 p-1 shadow" role="group" aria-label={tr("Fond d'aperçu")}>
          {(["checker", "white", "black", "gray", "beige"] as Bg[]).map((b) => (
            <button
              key={b}
              type="button"
              aria-label={{ checker: tr("Transparent"), white: tr("Blanc"), black: tr("Noir"), gray: tr("Gris"), beige: tr("Beige") }[b]}
              aria-pressed={bg === b}
              onClick={() => {
                setBg(b);
                // Un fond coloré sert à juger le résultat : on masque le fond supprimé.
                setGhost(b === "checker");
              }}
              className={cn("size-6 rounded-full border", bg === b ? "ring-2 ring-ink ring-offset-1" : "border-black/10", b === "checker" && "checkerboard")}
              style={b !== "checker" ? { background: BG_COLORS[b] } : undefined}
            />
          ))}
          <button
            type="button"
            aria-label={ghost ? tr("Masquer le fond supprimé") : tr("Montrer le fond supprimé")}
            aria-pressed={ghost}
            onClick={() => setGhost((g) => !g)}
            className="grid size-7 place-items-center rounded-full text-mocha"
          >
            {ghost ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        </div>

        {/* Annuler / rétablir */}
        <div className="absolute top-2 right-2 flex gap-1 rounded-full bg-ivory/90 p-1 shadow">
          <RoundBtn label={tr("Annuler l'action")} onClick={undo} disabled={!ui.canUndo}>
            <Undo2 />
          </RoundBtn>
          <RoundBtn label={tr("Rétablir l'action")} onClick={redo} disabled={!ui.canRedo}>
            <Redo2 />
          </RoundBtn>
        </div>

        {/* Zoom */}
        <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-ivory/90 p-1 shadow">
          <RoundBtn label={tr("Dézoomer")} onClick={() => zoomBy(1 / 1.5)}>
            <Minus />
          </RoundBtn>
          <button type="button" onClick={fit} className="min-w-12 text-xs font-medium tabular-nums" aria-label={tr("Ajuster à l'écran")}>
            {ui.zoom} %
          </button>
          <RoundBtn label={tr("Zoomer")} onClick={() => zoomBy(1.5)}>
            <Plus />
          </RoundBtn>
        </div>

        {!ready && !error && <p className="absolute inset-0 grid place-items-center text-sm text-muted">{tr("Préparation de la photo…")}</p>}

        {/* Choix de départ */}
        {ready && !started && (
          <div className="absolute inset-x-4 bottom-4 space-y-2 rounded-3xl bg-ivory p-4 shadow-2xl">
            <p className="font-display text-xl">{tr("Comment détourer ?")}</p>
            <Button
              className="w-full"
              icon={<Wand className="size-4" />}
              onClick={() => {
                setStarted(true);
                setTool("lasso");
                runAuto();
              }}
            >
              {tr("Fond uni automatique, puis retouches")}
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              icon={<Lasso className="size-4" />}
              onClick={() => {
                setStarted(true);
                setTool("lasso");
              }}
            >
              {tr("Manuel : tracer le contour")}
            </Button>
            <p className="text-center text-[11px] text-muted">{tr("La photo d'origine est conservée : vous pourrez tout rétablir.")}</p>
          </div>
        )}
      </div>

      {/* Réglages de l'outil : hauteur FIXE, pour que la photo ne bouge jamais pendant le tracé. */}
      <div className="h-[184px] shrink-0 space-y-3 overflow-y-auto border-t border-line bg-ivory px-4 pt-3 pb-2" data-testid="tool-panel">
        {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
        {started && ui.kept < 3 && <p className="text-center text-xs text-danger">{tr("Presque tout est effacé : annulez ou utilisez le pinceau.")}</p>}
        <p className="min-h-8 text-xs leading-snug text-muted" data-testid="tool-hint">
          {hint[tool]}
        </p>

        {(tool === "lasso" || tool === "points") && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Segmented<ContourMode>
                  label={tr("Effet du contour")}
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "keep", label: tr("Garder l'intérieur") },
                    { value: "remove", label: tr("Retirer l'intérieur") },
                  ]}
                />
              </div>
            </div>
            <label className="flex items-center gap-3 text-xs text-muted">
              {tr("Bords adoucis")}
              <input type="range" min={0} max={4} step={1} value={feather} aria-label={tr("Adoucissement des bords")} onChange={(e) => setFeather(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <div className="flex flex-wrap gap-2">
              {tool === "points" && !ui.closed && ui.points >= 3 && (
                <Button size="sm" onClick={() => closeContour(contour.current.points.slice())}>
                  {tr("Fermer le contour")}
                </Button>
              )}
              {ui.hasSelection && (
                <Button size="sm" variant="secondary" icon={<Trash2 className="size-4" />} onClick={deleteSelectedPoint}>
                  {tr("Supprimer le point")}
                </Button>
              )}
              {ui.closed && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    commitContour();
                    syncUi();
                    schedule();
                  }}
                >
                  {tr("Nouveau contour")}
                </Button>
              )}
              {ui.points > 0 && (
                <Button size="sm" variant="ghost" onClick={deleteContour}>
                  {tr("Effacer le contour")}
                </Button>
              )}
            </div>
          </div>
        )}

        {(tool === "erase" || tool === "restore") && (
          <label className="flex items-center gap-3 text-xs text-muted">
            {tr("Taille")}
            <input type="range" min={6} max={90} value={brush} aria-label={tr("Taille de l'outil")} onChange={(e) => setBrush(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
          </label>
        )}

        {tool === "auto" && (
          <div className="flex items-center gap-3">
            <label className="flex flex-1 items-center gap-3 text-xs text-muted">
              {tr("Tolérance")}
              <input type="range" min={5} max={60} value={tolerance} aria-label={tr("Tolérance du fond")} onChange={(e) => setTolerance(Number(e.target.value))} className="flex-1 accent-[var(--mocha)]" />
            </label>
            <Button size="sm" onClick={() => runAuto()}>
              {tr("Appliquer")}
            </Button>
          </div>
        )}
      </div>

      {/* Outils */}
      <nav className="flex justify-between border-t border-line bg-ivory px-2 pb-[calc(0.4rem+var(--safe-bottom))]" aria-label={tr("Outils de détourage")}>
        <ToolBtn label={tr("Déplacer")} active={tool === "move"} onClick={() => setTool("move")} icon={<Hand />} />
        <ToolBtn label={tr("Contour")} active={tool === "lasso"} onClick={() => setTool("lasso")} icon={<Lasso />} />
        <ToolBtn label={tr("Points")} active={tool === "points"} onClick={() => setTool("points")} icon={<Waypoints />} />
        <ToolBtn label={tr("Gomme")} active={tool === "erase"} onClick={() => setTool("erase")} icon={<Eraser />} />
        <ToolBtn label={tr("Pinceau")} active={tool === "restore"} onClick={() => setTool("restore")} icon={<Brush />} />
        {!preCut && <ToolBtn label={tr("Fond uni")} active={tool === "auto"} onClick={() => setTool("auto")} icon={<Wand />} />}
        <button type="button" onClick={resetAll} disabled={!ready} className="flex w-12 flex-col items-center gap-0.5 py-2 text-[10px] text-muted">
          <span className="text-base leading-5">↺</span>
          {tr("Tout rétablir")}
        </button>
      </nav>
    </div>
  );
}

function RoundBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid size-8 place-items-center rounded-full text-ink disabled:opacity-25 [&>svg]:size-4">
      {children}
    </button>
  );
}

function ToolBtn({ label, active, onClick, icon }: { label: string; active: boolean; onClick: () => void; icon: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn("flex w-12 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-medium", active ? "text-ink" : "text-taupe")}
    >
      <span className={cn("grid h-7 w-10 place-items-center rounded-full [&>svg]:size-5 [&>svg]:stroke-[1.6]", active && "bg-blush/80")}>{icon}</span>
      {label}
    </button>
  );
}
