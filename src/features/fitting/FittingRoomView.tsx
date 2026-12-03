"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  BringToFront,
  Check,
  Download,
  Info,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  ScanFace,
  Scissors,
  SendToBack,
  Settings2,
  Shirt,
  Trash2,
  Undo2,
  WandSparkles,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChoiceChip, TextInput, ToggleRow } from "@/components/ui/Form";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { useImageUrl } from "@/hooks/useImageUrl";
import { getDB, type FittingLayer } from "@/lib/db";
import type { EncodedImage } from "@/lib/images/process";
import { shareOrDownload } from "@/lib/shareFile";
import { cn, todayISODate } from "@/lib/utils";
import { generateOutfits, type EngineItem } from "../generator/engine";
import { currentSeason } from "../generator/rules";
import { useEngineItems } from "../generator/useEngineItems";
import { PieceImage } from "../outfits/PieceImage";
import { useStyleDNA } from "../style/useStyleDNA";
import { FaceEditor } from "./FaceEditor";
import { mannequinDataUrl, MORPHS, POSES, SKINS, STAGE, type Morph, type Pose } from "./mannequin";
import { PhotoGuideSheet } from "./PhotoGuideSheet";
import { autoPlace, FACE_Z, GROUPS, replacedZones, Z, zoneOf, ZONE_LABELS, type Zone } from "./placement";
import { DEFAULT_FACE, FITTING_KEY, removeFaceImage, saveFitting, saveFittingOutfit, setFaceImage, type FaceTransform, type FittingState } from "./store";

interface LayerImage {
  url: string;
  aspect: number;
  cutout: boolean;
}

type Sel = string | "face" | null;

/**
 * Cabine d'essayage : un mannequin personnalisé (morphologie, pose, teinte, visage) porte les
 * pièces du dressing, posées automatiquement sur la bonne zone du corps puis ajustables
 * (glisser, pincer, tourner, avant / derrière). Aperçu en PHOTOMONTAGE, 100 % local.
 */
export function FittingRoomView({ initialOutfitId, initialPieces }: { initialOutfitId?: string; initialPieces?: string[] }) {
  const toast = useToast();
  const engine = useEngineItems();
  const dna = useStyleDNA();
  const fit = useLiveQuery(async () => ((await getDB().settings.get(FITTING_KEY))?.value as FittingState | undefined) ?? null);
  const faceUrl = useImageUrl(fit?.faceImageId);
  const svgRef = useRef<SVGSVGElement>(null);

  const [layers, setLayers] = useState<FittingLayer[]>([]);
  const [selected, setSelected] = useState<Sel>(null);
  const [group, setGroup] = useState(GROUPS[0].id);
  const [images, setImages] = useState<Map<string, LayerImage>>(new Map());
  const [editingOutfit, setEditingOutfit] = useState<{ id: string; name: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [faceEditor, setFaceEditor] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [guideZone, setGuideZone] = useState<Zone | null>(null);
  const [confirmFaceDelete, setConfirmFaceDelete] = useState(false);
  const [ready, setReady] = useState(false);

  const spec = useMemo(() => ({ morph: fit?.morph ?? "medium", pose: fit?.pose ?? "relaxed", skin: fit?.skin ?? SKINS[1] }), [fit?.morph, fit?.pose, fit?.skin]);
  const showFace = Boolean(fit?.useFace && fit?.faceImageId && faceUrl);
  const face: FaceTransform = fit?.face ?? DEFAULT_FACE;
  const byId = engine?.byId;

  // ------------------------------------------------------------------ images des pièces

  const loadImage = useCallback(async (it: EngineItem): Promise<LayerImage | null> => {
    const id = it.imageCutoutId ?? (await getDB().items.get(it.id))?.imageOriginalId;
    if (!id) return null;
    const rec = await getDB().images.get(id);
    if (!rec) return null;
    return { url: URL.createObjectURL(rec.blob), aspect: rec.width / Math.max(1, rec.height), cutout: Boolean(it.imageCutoutId) };
  }, []);

  const ensureImages = useCallback(
    async (ids: string[]) => {
      if (!byId) return new Map<string, LayerImage>();
      const next = new Map(imagesRef.current);
      for (const id of ids) {
        if (next.has(id)) continue;
        const it = byId.get(id);
        const img = it ? await loadImage(it) : null;
        if (img) next.set(id, img);
      }
      imagesRef.current = next;
      setImages(next);
      return next;
    },
    [byId, loadImage],
  );
  const imagesRef = useRef(images);
  useEffect(
    () => () => {
      for (const img of imagesRef.current.values()) URL.revokeObjectURL(img.url);
    },
    [],
  );

  const place = useCallback(
    (it: EngineItem, img: LayerImage | undefined, s: { morph: Morph; pose: Pose }): FittingLayer | null => {
      if (!img) return null;
      const zone = zoneOf(it);
      return { itemId: it.id, zone, z: Z[zone], ...autoPlace(zone, img.aspect, s, `${it.subcategory ?? ""} ${it.name}`) };
    },
    [],
  );

  // ------------------------------------------------------------------ ouverture

  useEffect(() => {
    if (!engine || fit === undefined || ready) return;
    (async () => {
      const state = fit ?? (await (await import("./store")).loadFitting());
      let start: FittingLayer[] = state.current ?? [];
      let pieces = initialPieces;
      if (initialOutfitId) {
        const o = await getDB().outfits.get(initialOutfitId);
        if (o) {
          setEditingOutfit({ id: o.id, name: o.name });
          if (o.fitting) {
            await saveFitting({ morph: o.fitting.morph, pose: o.fitting.pose, skin: o.fitting.skin, useFace: o.fitting.withFace });
            start = o.fitting.layers.filter((l) => engine.byId.has(l.itemId));
          } else pieces = o.itemIds;
        }
      }
      if (pieces?.length) {
        const imgs = await ensureImages(pieces);
        start = pieces
          .map((id) => engine.byId.get(id))
          .filter((x): x is EngineItem => Boolean(x))
          .map((it) => place(it, imgs.get(it.id), state))
          .filter((x): x is FittingLayer => Boolean(x));
      }
      await ensureImages(start.map((l) => l.itemId));
      setLayers(start.filter((l) => engine.byId.has(l.itemId)));
      setReady(true);
    })();
  }, [engine, fit, ready, initialOutfitId, initialPieces, ensureImages, place]);

  // L'essayage en cours est gardé : on le retrouve en revenant dans la cabine.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => saveFitting({ current: layers }), 400);
    return () => clearTimeout(t);
  }, [layers, ready]);

  // ------------------------------------------------------------------ actions sur les pièces

  const toggleItem = async (it: EngineItem) => {
    if (layers.some((l) => l.itemId === it.id)) {
      setLayers((ls) => ls.filter((l) => l.itemId !== it.id));
      if (selected === it.id) setSelected(null);
      return;
    }
    const imgs = await ensureImages([it.id]);
    const layer = place(it, imgs.get(it.id), spec);
    if (!layer) return toast.show("Ajoutez d'abord une photo à cette pièce.");
    const drop = replacedZones(layer.zone as Zone);
    setLayers((ls) => [...ls.filter((l) => !drop.includes(l.zone as Zone)), layer]);
    setSelected(it.id);
    if (!imgs.get(it.id)?.cutout) toast.show("Photo non détourée : le fond apparaît. Touchez « Détourer » pour un meilleur rendu.");
  };

  const update = (id: Sel, patch: Partial<FittingLayer> | Partial<FaceTransform>) => {
    if (!id) return;
    if (id === "face") return saveFitting({ face: { ...face, ...(patch as Partial<FaceTransform>) } });
    setLayers((ls) => ls.map((l) => (l.itemId === id ? { ...l, ...(patch as Partial<FittingLayer>) } : l)));
  };

  const current = selected && selected !== "face" ? layers.find((l) => l.itemId === selected) : undefined;
  const target = selected === "face" ? face : current;

  const scaleBy = (k: number) => target && update(selected, { w: Math.max(6, Math.min(700, target.w * k)) });
  const rotateBy = (d: number) => target && update(selected, { rot: Math.round((target.rot + d) * 10) / 10 });
  const toFront = () => {
    if (!current) return;
    update(selected, { z: Math.max(FACE_Z, ...layers.filter((l) => l.itemId !== selected).map((l) => l.z)) + 1 });
  };
  const toBack = () => {
    if (!current) return;
    update(selected, { z: Math.min(...layers.filter((l) => l.itemId !== selected).map((l) => l.z), 10) - 1 });
  };
  const replace = () => {
    if (selected === "face") return saveFitting({ face: { ...DEFAULT_FACE } });
    const it = current && byId?.get(current.itemId);
    const fresh = it && place(it, images.get(it.id), spec);
    if (fresh) update(selected, { ...fresh, z: current!.z });
  };
  const removeSelected = () => {
    if (selected === "face") {
      saveFitting({ useFace: false });
      setSelected(null);
      return;
    }
    setLayers((ls) => ls.filter((l) => l.itemId !== selected));
    setSelected(null);
  };

  const reset = () => {
    const prev = layers;
    setLayers([]);
    setSelected(null);
    toast.show("Mannequin déshabillé.", { action: { label: "Annuler", onClick: () => setLayers(prev) } });
  };

  const generate = async () => {
    if (!engine) return;
    const [p] = generateOutfits({
      items: engine.items,
      season: currentSeason(),
      recentSignatures: engine.recentSignatures,
      recentItemUse: engine.recentItemUse,
      today: todayISODate(),
      preferences: dna?.preferences,
    });
    if (!p) return toast.show("Ajoutez au moins un haut, un bas et des chaussures pour générer une tenue.");
    const its = Object.values(p.look) as EngineItem[];
    const imgs = await ensureImages(its.map((i) => i.id));
    const next = its.map((it) => place(it, imgs.get(it.id), spec)).filter((x): x is FittingLayer => Boolean(x));
    setLayers(next);
    setSelected(null);
    setEditingOutfit(null);
    const missing = its.length - next.length;
    toast.show(missing ? `Tenue générée (${missing} pièce${missing > 1 ? "s" : ""} sans photo non affichée${missing > 1 ? "s" : ""}).` : "Tenue générée.");
  };

  const changeSpec = async (patch: Partial<Pick<FittingState, "morph" | "pose" | "skin">>) => {
    const s = { ...spec, ...patch };
    await saveFitting(patch);
    if ((patch.morph || patch.pose) && layers.length && byId) {
      setLayers((ls) => ls.map((l) => {
        const it = byId.get(l.itemId);
        const fresh = it && place(it, images.get(l.itemId), s);
        return fresh ? { ...fresh, z: l.z } : l;
      }));
      toast.show("Pièces replacées pour la nouvelle silhouette.");
    }
  };

  const save = async () => {
    const slots = Object.fromEntries(layers.map((l) => [l.itemId, byId?.get(l.itemId)?.slot ?? "accessory"]));
    const id = await saveFittingOutfit({
      id: editingOutfit?.id,
      name: saveName,
      look: { morph: spec.morph, pose: spec.pose, skin: spec.skin, withFace: Boolean(fit?.useFace), layers },
      slots,
    });
    setEditingOutfit({ id, name: saveName });
    setSaveOpen(false);
    toast.show(editingOutfit ? "Tenue mise à jour." : "Tenue enregistrée dans « Tenues ».");
  };

  const exportImage = async () => {
    const scale = 2;
    const c = document.createElement("canvas");
    c.width = STAGE.w * scale;
    c.height = STAGE.h * scale;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f6f0e7";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(scale, scale);
    const draw = async (src: string, x: number, y: number, w: number, h: number, rot = 0) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    };
    await draw(mannequinDataUrl(spec, !showFace), STAGE.w / 2, STAGE.h / 2, STAGE.w, STAGE.h);
    for (const e of entries) {
      if (e.kind === "face") await draw(faceUrl!, face.x, face.y, face.w, face.w / faceAspect, face.rot);
      else {
        const img = images.get(e.layer.itemId);
        if (img) await draw(img.url, e.layer.x, e.layer.y, e.layer.w, e.layer.w / img.aspect, e.layer.rot);
      }
    }
    ctx.fillStyle = "rgba(122,93,75,.7)";
    ctx.font = "11px sans-serif";
    ctx.fillText("Aperçu photomontage · Fashion Studio", 10, STAGE.h - 10);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (blob) await shareOrDownload(blob, `look-${todayISODate()}.png`, "Mon look");
  };

  // ------------------------------------------------------------------ gestes (glisser, pincer, tourner)

  const faceAspect = 400 / 520;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<null | { kind: "drag"; id: Sel; start: { x: number; y: number }; x0: number; y0: number } | { kind: "pinch"; id: Sel; d0: number; a0: number; w0: number; rot0: number }>(null);

  const svgPoint = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  const startPinch = (id: Sel) => {
    const t = id === "face" ? face : layers.find((l) => l.itemId === id);
    if (!t || pointers.current.size < 2) return;
    const [a, b] = [...pointers.current.values()];
    gesture.current = { kind: "pinch", id, d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x), w0: t.w, rot0: t.rot };
  };

  const onLayerDown = (id: Sel) => (e: React.PointerEvent) => {
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, svgPoint(e));
    setSelected(id);
    const t = id === "face" ? face : layers.find((l) => l.itemId === id);
    if (pointers.current.size >= 2) return startPinch(id);
    if (t) gesture.current = { kind: "drag", id, start: svgPoint(e), x0: t.x, y0: t.y };
  };

  const onStageDown = (e: React.PointerEvent) => {
    svgRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, svgPoint(e));
    if (pointers.current.size >= 2 && selected) return startPinch(selected);
    if (pointers.current.size === 1) setSelected(null);
  };

  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, svgPoint(e));
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      update(g.id, { w: Math.max(6, Math.min(700, (g.w0 * d) / Math.max(1, g.d0))), rot: Math.round((g.rot0 + ((ang - g.a0) * 180) / Math.PI) * 10) / 10 });
    } else if (g.kind === "drag") {
      const p = svgPoint(e);
      update(g.id, { x: Math.round(g.x0 + p.x - g.start.x), y: Math.round(g.y0 + p.y - g.start.y) });
    }
  };

  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    else if (gesture.current?.kind === "pinch") gesture.current = null;
  };

  // ------------------------------------------------------------------ rendu

  const entries: Array<{ kind: "layer"; z: number; layer: FittingLayer } | { kind: "face"; z: number }> = layers.map((l) => ({ kind: "layer" as const, z: l.z, layer: l }));
  if (showFace) entries.push({ kind: "face", z: FACE_Z });
  entries.sort((a, b) => a.z - b.z);

  const groupZones = GROUPS.find((g) => g.id === group)!.zones;
  const groupItems = (engine?.items ?? []).filter((it) => groupZones.includes(zoneOf(it)));
  const countIn = (zones: Zone[]) => (engine?.items ?? []).filter((it) => zones.includes(zoneOf(it))).length;

  if (engine && engine.items.length === 0) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Essayage" title="Cabine" />
        <EmptyState
          icon={<Shirt className="size-7" strokeWidth={1.4} />}
          title="Votre cabine vous attend"
          action={
            <ButtonLink href="/dressing/nouveau/" icon={<Plus className="size-4" />}>
              Ajouter un vêtement
            </ButtonLink>
          }
        >
          Ajoutez des vêtements avec leur photo (idéalement détourée) pour les essayer sur le mannequin.
        </EmptyState>
      </PageTransition>
    );
  }

  const selItem = current && byId?.get(current.itemId);
  const selImg = current && images.get(current.itemId);

  return (
    <PageTransition>
      <PageHeader
        eyebrow={editingOutfit ? `Modification · ${editingOutfit.name}` : "Essayage"}
        title="Cabine"
        action={
          <Button size="sm" variant="secondary" icon={<Settings2 className="size-4" />} onClick={() => setSettingsOpen(true)}>
            Mannequin
          </Button>
        }
      />

      <div className="space-y-3 px-5">
        {/* Scène */}
        <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-gradient-to-b from-ivory to-sand/50" style={{ height: "min(56dvh, 520px)" }}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${STAGE.w} ${STAGE.h}`}
            className="size-full select-none"
            style={{ touchAction: "none" }}
            data-testid="stage"
            onPointerDown={onStageDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <image href={mannequinDataUrl(spec, !showFace)} x={0} y={0} width={STAGE.w} height={STAGE.h} pointerEvents="none" />
            {entries.map((e) => {
              if (e.kind === "face") {
                const h = face.w / faceAspect;
                return (
                  <g key="face" transform={`translate(${face.x} ${face.y}) rotate(${face.rot})`} onPointerDown={onLayerDown("face")} data-testid="layer-face" style={{ cursor: "move" }}>
                    <image href={faceUrl} x={-face.w / 2} y={-h / 2} width={face.w} height={h} preserveAspectRatio="none" />
                    {selected === "face" && <rect x={-face.w / 2} y={-h / 2} width={face.w} height={h} fill="none" stroke="#c4497a" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
                  </g>
                );
              }
              const l = e.layer;
              const img = images.get(l.itemId);
              if (!img) return null;
              const h = l.w / img.aspect;
              return (
                <g
                  key={l.itemId}
                  transform={`translate(${l.x} ${l.y}) rotate(${l.rot})`}
                  onPointerDown={onLayerDown(l.itemId)}
                  data-testid="layer"
                  data-item={l.itemId}
                  data-zone={l.zone}
                  data-x={l.x}
                  data-y={l.y}
                  data-w={Math.round(l.w)}
                  data-z={l.z}
                  style={{ cursor: "move" }}
                >
                  <image href={img.url} x={-l.w / 2} y={-h / 2} width={l.w} height={h} preserveAspectRatio="none" />
                  {selected === l.itemId && <rect x={-l.w / 2} y={-h / 2} width={l.w} height={h} fill="none" stroke="#c4497a" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
                </g>
              );
            })}
          </svg>
          {!showFace && fit && !fit.faceImageId && (
            <button type="button" onClick={() => setFaceEditor(true)} className="absolute top-2 left-2 flex items-center gap-1.5 rounded-full bg-ivory/90 px-3 py-1.5 text-xs font-medium text-mocha shadow">
              <ScanFace className="size-4" /> Mon visage
            </button>
          )}
          <p className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-[10px] text-muted">Aperçu photomontage : les pièces sont posées à plat, sans épouser le corps.</p>
        </div>

        {/* Pièce sélectionnée : ajustements */}
        {target ? (
          <div className="rounded-2xl border border-line bg-ivory p-3" data-testid="layer-controls">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">
                {selected === "face" ? "Mon visage" : selItem?.name}
                <span className="ml-1.5 text-xs font-normal text-muted">{current ? ZONE_LABELS[current.zone as Zone] : ""}</span>
              </p>
              <button type="button" className="text-xs font-medium text-mocha" onClick={() => setSelected(null)}>
                <Check className="mr-1 inline size-3.5" /> OK
              </button>
            </div>
            <div className="grid grid-cols-8 gap-1">
              <Ctl label="Réduire" onClick={() => scaleBy(1 / 1.06)}><Minus /></Ctl>
              <Ctl label="Agrandir" onClick={() => scaleBy(1.06)}><Plus /></Ctl>
              <Ctl label="Tourner à gauche" onClick={() => rotateBy(-3)}><RotateCcw /></Ctl>
              <Ctl label="Tourner à droite" onClick={() => rotateBy(3)}><RotateCw /></Ctl>
              <Ctl label="Mettre devant" onClick={toFront} disabled={!current}><BringToFront /></Ctl>
              <Ctl label="Mettre derrière" onClick={toBack} disabled={!current}><SendToBack /></Ctl>
              <Ctl label="Replacer automatiquement" onClick={replace}><Undo2 /></Ctl>
              <Ctl label="Retirer du mannequin" onClick={removeSelected}><Trash2 /></Ctl>
            </div>
            {current && (
              <div className="mt-2 flex flex-wrap gap-2">
                {selImg && !selImg.cutout && (
                  <ButtonLink size="sm" variant="blush" href={`/dressing/modifier/?id=${current.itemId}`} icon={<Scissors className="size-4" />}>
                    Détourer
                  </ButtonLink>
                )}
                <Button size="sm" variant="ghost" icon={<Info className="size-4" />} onClick={() => setGuideZone(current.zone as Zone)}>
                  Conseils photo
                </Button>
              </div>
            )}
            <p className="mt-1 text-[11px] text-muted">Glissez pour déplacer · pincez à deux doigts pour agrandir et tourner.</p>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            <Button size="sm" variant="blush" icon={<WandSparkles className="size-4" />} onClick={generate} disabled={!engine}>
              Générer
            </Button>
            <Button size="sm" variant="secondary" icon={<Save className="size-4" />} disabled={!layers.length} onClick={() => {
              setSaveName(editingOutfit?.name ?? `Look cabine du ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`);
              setSaveOpen(true);
            }}>
              Enregistrer
            </Button>
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} disabled={!layers.length && !showFace} onClick={exportImage}>
              Image
            </Button>
            <Button size="sm" variant="ghost" onClick={reset} disabled={!layers.length}>
              Recommencer
            </Button>
          </div>
        )}

        {/* Zones du corps + pièces du dressing */}
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Zones du corps">
          {GROUPS.map((g) => (
            <ChoiceChip key={g.id} selected={group === g.id} onClick={() => setGroup(g.id)}>
              {g.label}
              <span className="opacity-60">{countIn(g.zones)}</span>
            </ChoiceChip>
          ))}
        </div>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-2" data-testid="piece-picker">
          {groupItems.map((it) => {
            const on = layers.some((l) => l.itemId === it.id);
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => toggleItem(it)}
                aria-pressed={on}
                aria-label={`${on ? "Retirer" : "Essayer"} ${it.name}`}
                className={cn("relative w-20 shrink-0 rounded-2xl border p-1 text-left transition-colors", on ? "border-ink bg-blush/40" : "border-line bg-ivory")}
              >
                <PieceImage thumbId={it.imageThumbId} cutout={Boolean(it.imageCutoutId)} className="aspect-square rounded-xl" padding="p-1" />
                <p className="mt-1 truncate px-0.5 text-[10.5px]">{it.name}</p>
                {!it.imageCutoutId && it.imageThumbId && <span className="absolute top-1.5 right-1.5 rounded-full bg-ivory/90 px-1.5 text-[9px] text-mocha">fond</span>}
                {on && <Check className="absolute top-1.5 left-1.5 size-4 rounded-full bg-ink p-0.5 text-ivory" />}
              </button>
            );
          })}
          {groupItems.length === 0 && <p className="py-4 text-sm text-muted">Aucune pièce de ce type dans votre dressing.</p>}
        </div>
        {groupItems.length > 0 && (
          <button type="button" className="mx-auto flex items-center gap-1 text-xs font-medium text-mocha" onClick={() => setGuideZone(groupZones[0])}>
            <Info className="size-3.5" /> Comment photographier ces pièces pour la cabine ?
          </button>
        )}
      </div>

      {/* Réglages du mannequin */}
      <BottomSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Mon mannequin">
        <div className="-mx-5 max-h-[66dvh] space-y-5 overflow-y-auto px-5 pb-2">
          <div>
            <p className="eyebrow mb-2">Silhouette</p>
            <Segmented<Morph> label="Silhouette" value={spec.morph} onChange={(m) => changeSpec({ morph: m })} options={MORPHS.map((m) => ({ value: m.id, label: m.label }))} />
          </div>
          <div>
            <p className="eyebrow mb-2">Pose</p>
            <Segmented<Pose> label="Pose" value={spec.pose} onChange={(p) => changeSpec({ pose: p })} options={POSES.map((p) => ({ value: p.id, label: p.label }))} />
            <p className="mt-1 text-xs text-muted">{POSES.find((p) => p.id === spec.pose)?.hint}</p>
          </div>
          <div>
            <p className="eyebrow mb-2">Teinte de peau</p>
            <div className="flex gap-3" role="group" aria-label="Teinte de peau">
              {SKINS.map((s, i) => (
                <button key={s} type="button" aria-label={`Teinte ${i + 1}`} aria-pressed={spec.skin === s} onClick={() => changeSpec({ skin: s })} className={cn("size-10 rounded-full border", spec.skin === s ? "ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-black/10")} style={{ background: s }} />
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-line p-3">
            <p className="eyebrow mb-2">Mon visage</p>
            <div className="flex items-center gap-3">
              <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-sand/60">
                {faceUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
                  <img src={faceUrl} alt="Mon visage" className="size-full object-cover" />
                ) : (
                  <ScanFace className="size-6 text-mocha" />
                )}
              </div>
              <div className="flex flex-1 flex-wrap gap-2">
                <Button size="sm" onClick={() => setFaceEditor(true)}>
                  {fit?.faceImageId ? "Changer" : "Ajouter mon visage"}
                </Button>
                {fit?.faceImageId && (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmFaceDelete(true)}>
                    Supprimer
                  </Button>
                )}
              </div>
            </div>
            {fit?.faceImageId && (
              <ToggleRow label="Afficher mon visage sur le mannequin" checked={Boolean(fit?.useFace)} onChange={(v) => saveFitting({ useFace: v })} />
            )}
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Votre visage reste sur ce téléphone, il n&apos;est jamais envoyé sur Internet. Il fait partie de vos sauvegardes ZIP :
              ne partagez pas ces fichiers à la légère.
            </p>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet open={saveOpen} onClose={() => setSaveOpen(false)} title={editingOutfit ? "Mettre à jour la tenue" : "Enregistrer la tenue"}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextInput aria-label="Nom de la tenue" value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={60} autoFocus />
          <p className="mt-2 text-xs text-muted">La tenue garde la position de chaque pièce : vous la retrouverez telle quelle dans la cabine, et dans « Tenues ».</p>
          <Button type="submit" className="mt-4 w-full">
            Enregistrer
          </Button>
        </form>
      </BottomSheet>

      {guideZone && <PhotoGuideSheet open zone={guideZone} onClose={() => setGuideZone(null)} />}

      <ConfirmSheet
        open={confirmFaceDelete}
        title="Supprimer mon visage ?"
        confirmLabel="Supprimer"
        danger
        onCancel={() => setConfirmFaceDelete(false)}
        onConfirm={async () => {
          await removeFaceImage();
          setConfirmFaceDelete(false);
          toast.show("Visage supprimé du téléphone.");
        }}
      >
        La photo de votre visage sera effacée de ce téléphone. Le mannequin retrouvera son visage stylisé.
      </ConfirmSheet>

      {faceEditor && (
        <FaceEditor
          onCancel={() => setFaceEditor(false)}
          onDone={async (img: EncodedImage) => {
            await setFaceImage(img);
            setFaceEditor(false);
            setSettingsOpen(false);
            setSelected("face");
            toast.show("Visage ajouté : ajustez-le si besoin (glisser, pincer).");
          }}
        />
      )}
      {ready && <span hidden data-testid="fitting-ready" />}
      <Link href="/tenues/" hidden aria-hidden>
        Tenues
      </Link>
    </PageTransition>
  );
}

function Ctl({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid h-9 place-items-center rounded-xl bg-sand/60 text-ink disabled:opacity-25 [&>svg]:size-4">
      {children}
    </button>
  );
}
