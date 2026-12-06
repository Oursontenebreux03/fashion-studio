"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BringToFront,
  Check,
  Download,
  Info,
  Minus,
  Plus,
  Replace,
  RotateCcw,
  RotateCw,
  Save,
  ScanFace,
  Scissors,
  SendToBack,
  Shirt,
  Trash2,
  Undo2,
  UserRound,
  WandSparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  BODY_COLORS,
  cartoonHeadDataUrl,
  defaultHead,
  headSizeOf,
  headSizes,
  mannequinDataUrl,
  ownHead,
  POSES,
  scaleHead,
  SKINS,
  STAGE,
  startHead,
  STYLES,
  type BodySpec,
  type BodyStyle,
  type HeadBox,
  type MannequinSpec,
  type Pose,
} from "./mannequin";
import { bodyFiles, PHOTO_BODIES, photoBody, toStage } from "./photoBodies";
import { PhotoGuideSheet } from "./PhotoGuideSheet";
import { autoPlace, FACE_Z, GROUPS, replacedZones, Z, zoneOf, ZONE_LABELS, type Zone } from "./placement";
import { TONES } from "./skinTone";
import {
  activeOf,
  addCharacter,
  bodySpec,
  colorOf,
  deleteCharacter,
  headAspect,
  loadFitting,
  removeFaceImage,
  saveFitting,
  saveFittingOutfit,
  setFaceImage,
  updateCharacter,
  type Character,
} from "./store";
import { usePhotoBody } from "./usePhotoBody";

interface LayerImage {
  url: string;
  aspect: number;
  cutout: boolean;
}

type Sel = string | "face" | null;

/** Accessoires qui suivent la tête quand on la déplace ou l'agrandit. */
const HEAD_ZONES: Zone[] = ["hat", "glasses", "earring"];

const TONE_GRADIENT = `linear-gradient(90deg, ${TONES.map((t) => `rgb(${t.rgb.join(",")})`).join(", ")})`;

/** « Brune », « Entre Brune et Foncée », « Couleur d'origine ». */
function toneLabel(tone: number | undefined): string {
  if (tone === undefined) return "Couleur d'origine";
  const i = Math.round(tone);
  if (Math.abs(tone - i) < 0.01) return TONES[i].label;
  return `Entre ${TONES[Math.floor(tone)].label.toLowerCase()} et ${TONES[Math.ceil(tone)].label.toLowerCase()}`;
}

/**
 * Cabine : un personnage (corps réaliste à la teinte de peau réglable, stickman ou petit mannequin,
 * avec votre photo en grosse tête) que l'on habille avec les vraies photos du dressing. Chaque pièce est posée
 * sur la bonne zone du corps, puis ajustable (glisser, pincer, tourner, avant / derrière).
 * Assemblage d'images 100 % local, hors connexion.
 */
export function FittingRoomView({ initialOutfitId, initialPieces }: { initialOutfitId?: string; initialPieces?: string[] }) {
  const toast = useToast();
  const engine = useEngineItems();
  const dna = useStyleDNA();
  const fit = useLiveQuery(loadFitting);
  const char: Character | undefined = fit ? activeOf(fit) : undefined;
  const faceUrl = useImageUrl(char?.faceImageId);
  const svgRef = useRef<SVGSVGElement>(null);

  const [layers, setLayers] = useState<FittingLayer[]>([]);
  const [head, setHead] = useState<HeadBox | null>(null);
  const [selected, setSelected] = useState<Sel>(null);
  const [group, setGroup] = useState(GROUPS[0].id);
  const [images, setImages] = useState<Map<string, LayerImage>>(new Map());
  const [editingOutfit, setEditingOutfit] = useState<{ id: string; name: string } | null>(null);
  const [charOpen, setCharOpen] = useState(false);
  const [faceEditor, setFaceEditor] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [guideZone, setGuideZone] = useState<Zone | null>(null);
  const [confirm, setConfirm] = useState<null | "face" | "character">(null);
  const [ready, setReady] = useState(false);
  const loadedCharId = useRef<string | null>(null);

  // Teinte en cours de réglage (affichée tout de suite, enregistrée juste après).
  const [toneDraft, setToneDraft] = useState<{ id: string; tone: number | undefined } | null>(null);
  const toneTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const spec: MannequinSpec = { ...(char ? bodySpec(char) : { style: "doll", pose: "relaxed" }), skin: char ? colorOf(char) : SKINS[1] };
  const isPhoto = spec.style === "photo";
  const tone = toneDraft && toneDraft.id === char?.id ? toneDraft.tone : char?.tone;
  const photo = photoBody(spec.photo);
  const { layers: photoLayers, failed: photoFailed } = usePhotoBody(isPhoto ? photo.id : undefined, tone);
  const photoRect = toStage(photo).rect(photo.bodyBox);
  const feetShadow = { cx: toStage(photo).x((photo.feet[0] + photo.feet[1]) / 2), rx: ((photo.feet[1] - photo.feet[0]) / 2) * toStage(photo).s + 14 };
  const showPhoto = Boolean(char?.useFace && char?.faceImageId && faceUrl);
  const hAspect = char ? headAspect(char) : 400 / 520;
  const headBox: HeadBox = head ?? char?.head ?? defaultHead("big");
  const headSrc = showPhoto ? faceUrl! : isPhoto ? (spec.ownHead ? photoLayers?.head : undefined) : cartoonHeadDataUrl(spec);
  const sizes = headSizes(spec);
  const byId = engine?.byId;

  // La tête affichée suit le personnage actif (changement de personnage, nouvelle photo…).
  useEffect(() => {
    if (!char) return;
    if (loadedCharId.current !== `${char.id}|${char.faceImageId ?? ""}`) {
      loadedCharId.current = `${char.id}|${char.faceImageId ?? ""}`;
      setHead(char.head);
    }
  }, [char]);

  // ------------------------------------------------------------------ images des pièces

  const imagesRef = useRef(images);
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
  useEffect(
    () => () => {
      for (const img of imagesRef.current.values()) URL.revokeObjectURL(img.url);
    },
    [],
  );

  const place = useCallback(
    (it: EngineItem, img: LayerImage | undefined, s: BodySpec, h: HeadBox, asp: number): FittingLayer | null => {
      if (!img) return null;
      const zone = zoneOf(it);
      return { itemId: it.id, zone, z: Z[zone], ...autoPlace(zone, img.aspect, s, `${it.subcategory ?? ""} ${it.name}`, h, asp) };
    },
    [],
  );

  // ------------------------------------------------------------------ ouverture

  useEffect(() => {
    if (!engine || !fit || ready) return;
    (async () => {
      let c = activeOf(fit);
      let h = c.head;
      let start: FittingLayer[] = fit.current ?? [];
      let pieces = initialPieces ?? (fit.pendingItemIds?.length ? fit.pendingItemIds : undefined);
      if (fit.pendingItemIds) await saveFitting({ pendingItemIds: undefined });
      if (initialOutfitId) {
        const o = await getDB().outfits.get(initialOutfitId);
        if (o) {
          setEditingOutfit({ id: o.id, name: o.name });
          const look = o.fitting;
          if (look?.style) {
            // Tenue de la cabine : on retrouve le personnage et la position de chaque pièce.
            const target = fit.characters.find((x) => x.id === look.characterId) ?? c;
            const patch: Partial<Character> = { style: look.style, pose: look.pose, useFace: look.withFace, ...(look.head ? { head: look.head } : {}) };
            if (look.style === "photo") {
              patch.photoBody = photoBody(look.photoBody).id;
              patch.tone = look.tone;
              // La photo de visage a été ajoutée ou retirée depuis : la tête repart à sa place normale.
              const now = { ...target, ...patch };
              if (bodySpec(now).ownHead !== Boolean(look.ownHead)) patch.head = startHead(bodySpec(now), headAspect(now));
            } else if (look.style === "stick") patch.body = look.skin;
            else patch.skin = look.skin;
            setToneDraft(null);
            await updateCharacter(target.id, patch);
            await saveFitting({ activeId: target.id });
            c = { ...target, ...patch };
            h = c.head;
            loadedCharId.current = `${c.id}|${c.faceImageId ?? ""}`;
            setHead(h);
            start = look.layers.filter((l) => engine.byId.has(l.itemId));
            pieces = undefined;
          } else pieces = o.itemIds; // tenue classique ou de l'ancienne cabine : pose automatique
        }
      }
      if (pieces?.length) {
        const imgs = await ensureImages(pieces);
        start = pieces
          .map((id) => engine.byId.get(id))
          .filter((x): x is EngineItem => Boolean(x))
          .map((it) => place(it, imgs.get(it.id), bodySpec(c), h, headAspect(c)))
          .filter((x): x is FittingLayer => Boolean(x));
      }
      await ensureImages(start.map((l) => l.itemId));
      setLayers(start.filter((l) => engine.byId.has(l.itemId)));
      setReady(true);
    })();
  }, [engine, fit, ready, initialOutfitId, initialPieces, ensureImages, place]);

  // L'essayage en cours et la tête sont gardés : on les retrouve en revenant dans la cabine.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => saveFitting({ current: layers }), 400);
    return () => clearTimeout(t);
  }, [layers, ready]);
  useEffect(() => {
    if (!ready || !head || !char) return;
    const id = char.id;
    const t = setTimeout(() => updateCharacter(id, { head }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand la tête bouge
  }, [head, ready]);

  // ------------------------------------------------------------------ tête

  /** Déplace / agrandit / tourne la tête ; chapeau, lunettes et boucles d'oreilles suivent. */
  const moveHead = (next: HeadBox) => {
    const old = headBox;
    const k = next.w / Math.max(1, old.w);
    const dr = next.rot - old.rot;
    const rad = (dr * Math.PI) / 180;
    setHead(next);
    setLayers((ls) =>
      ls.map((l) => {
        if (!HEAD_ZONES.includes(l.zone as Zone)) return l;
        const ox = (l.x - old.x) * k;
        const oy = (l.y - old.y) * k;
        return {
          ...l,
          x: Math.round(next.x + ox * Math.cos(rad) - oy * Math.sin(rad)),
          y: Math.round(next.y + ox * Math.sin(rad) + oy * Math.cos(rad)),
          w: l.w * k,
          rot: Math.round((l.rot + dr) * 10) / 10,
        };
      }),
    );
  };

  const setHeadWidth = (w: number) => {
    // On agrandit la tête en gardant le menton posé sur le cou.
    const min = spec.ownHead ? sizes[0].w * 0.8 : 50;
    moveHead(scaleHead(headBox, Math.max(min, Math.min(340, w)), hAspect, spec.ownHead ? photo.id : undefined));
  };

  // ------------------------------------------------------------------ actions sur les pièces

  const toggleItem = async (it: EngineItem) => {
    if (!char) return;
    if (layers.some((l) => l.itemId === it.id)) {
      setLayers((ls) => ls.filter((l) => l.itemId !== it.id));
      if (selected === it.id) setSelected(null);
      return;
    }
    const imgs = await ensureImages([it.id]);
    const layer = place(it, imgs.get(it.id), spec, headBox, hAspect);
    if (!layer) return toast.show("Ajoutez d'abord une photo à cette pièce.");
    const drop = replacedZones(layer.zone as Zone);
    setLayers((ls) => [...ls.filter((l) => !drop.includes(l.zone as Zone)), layer]);
    setSelected(it.id);
    if (!imgs.get(it.id)?.cutout) toast.show("Photo non détourée : le fond apparaît. Touchez « Détourer » pour un meilleur rendu.");
  };

  const update = (id: Sel, patch: Partial<FittingLayer> | Partial<HeadBox>) => {
    if (!id) return;
    if (id === "face") return moveHead({ ...headBox, ...(patch as Partial<HeadBox>) });
    setLayers((ls) => ls.map((l) => (l.itemId === id ? { ...l, ...(patch as Partial<FittingLayer>) } : l)));
  };

  const current = selected && selected !== "face" ? layers.find((l) => l.itemId === selected) : undefined;
  const target = selected === "face" ? headBox : current;

  const scaleBy = (k: number) => {
    if (selected === "face") return setHeadWidth(headBox.w * k);
    if (target) update(selected, { w: Math.max(6, Math.min(700, target.w * k)) });
  };
  const rotateBy = (d: number) => target && update(selected, { rot: Math.round((target.rot + d) * 10) / 10 });
  const nudge = (dx: number, dy: number) => target && update(selected, { x: target.x + dx, y: target.y + dy });
  const toFront = () => current && update(selected, { z: Math.max(FACE_Z, ...layers.filter((l) => l.itemId !== selected).map((l) => l.z)) + 1 });
  const toBack = () => current && update(selected, { z: Math.min(...layers.filter((l) => l.itemId !== selected).map((l) => l.z), 10) - 1 });
  const replace = () => {
    if (selected === "face") return moveHead(spec.ownHead ? ownHead(photo.id, headBox.w / sizes[0].w) : defaultHead(headBox.w, hAspect));
    const it = current && byId?.get(current.itemId);
    const fresh = it && place(it, images.get(it.id), spec, headBox, hAspect);
    if (fresh) update(selected, { ...fresh, z: current!.z });
  };
  const removeSelected = () => {
    if (selected === "face") return;
    setLayers((ls) => ls.filter((l) => l.itemId !== selected));
    setSelected(null);
  };
  const swapPiece = () => {
    if (!current) return;
    const g = GROUPS.find((x) => x.zones.includes(current.zone as Zone));
    if (g) setGroup(g.id);
    setSelected(null);
    toast.show("Choisissez une autre pièce ci-dessous : elle remplacera celle-ci.");
  };

  const reset = () => {
    const prev = layers;
    setLayers([]);
    setSelected(null);
    toast.show("Personnage déshabillé.", { action: { label: "Annuler", onClick: () => setLayers(prev) } });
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
    const next = its.map((it) => place(it, imgs.get(it.id), spec, headBox, hAspect)).filter((x): x is FittingLayer => Boolean(x));
    setLayers(next);
    setSelected(null);
    setEditingOutfit(null);
    const missing = its.length - next.length;
    toast.show(missing ? `Tenue générée (${missing} pièce${missing > 1 ? "s" : ""} sans photo non affichée${missing > 1 ? "s" : ""}).` : "Tenue générée.");
  };

  /** Replace toutes les pièces pour un nouveau corps, une nouvelle pose ou une autre tête. */
  const replaceAll = (s: BodySpec, h: HeadBox, asp: number) => {
    if (!layers.length || !byId) return;
    setLayers((ls) =>
      ls.map((l) => {
        const it = byId.get(l.itemId);
        const fresh = it && place(it, images.get(l.itemId), s, h, asp);
        return fresh ? { ...fresh, z: l.z } : l;
      }),
    );
  };

  const changeChar = async (patch: Partial<Pick<Character, "style" | "pose" | "skin" | "body" | "useFace" | "name" | "photoBody">>) => {
    if (!char) return;
    const next = { ...char, ...patch };
    const s = bodySpec(next);
    let h = headBox;
    // La tête d'origine d'un corps photo a sa propre place ; les autres têtes gardent la leur.
    if (s.ownHead) h = spec.ownHead ? (next.photoBody !== char.photoBody ? ownHead(next.photoBody, headBox.w / sizes[0].w) : headBox) : startHead(s);
    else if (spec.ownHead) h = startHead(s, headAspect(next));
    if (h !== headBox) setHead(h);
    await updateCharacter(char.id, h === headBox ? patch : { ...patch, head: h });
    if (h !== headBox || patch.style || patch.pose || patch.photoBody) replaceAll(s, h, headAspect(next));
  };

  /** Teinte de peau du corps photo (sans valeur : couleur d'origine). */
  const setTone = (value: number | undefined) => {
    if (!char) return;
    const id = char.id;
    setToneDraft({ id, tone: value });
    clearTimeout(toneTimer.current);
    toneTimer.current = setTimeout(() => updateCharacter(id, { tone: value }), 150);
  };

  const switchChar = async (id: string) => {
    if (!fit || id === char?.id) return;
    const next = fit.characters.find((c) => c.id === id);
    if (!next) return;
    await saveFitting({ activeId: id });
    // Les pièces passent sur le nouveau personnage (même tenue, autre corps / autre tête).
    if (layers.length && byId) {
      setLayers((ls) =>
        ls.map((l) => {
          const it = byId.get(l.itemId);
          const fresh = it && place(it, images.get(l.itemId), bodySpec(next), next.head, headAspect(next));
          return fresh ? { ...fresh, z: l.z } : l;
        }),
      );
    }
    setSelected(null);
  };

  const save = async () => {
    if (!char) return;
    const slots = Object.fromEntries(layers.map((l) => [l.itemId, byId?.get(l.itemId)?.slot ?? "accessory"]));
    const id = await saveFittingOutfit({
      id: editingOutfit?.id,
      name: saveName,
      look: { style: spec.style, characterId: char.id, pose: spec.pose, skin: spec.skin, withFace: char.useFace, head: headBox, layers, ...(isPhoto ? { photoBody: photo.id, tone, ownHead: spec.ownHead } : {}) },
      slots,
    });
    await updateCharacter(char.id, { head: headBox });
    setEditingOutfit({ id, name: saveName });
    setSaveOpen(false);
    toast.show(editingOutfit ? "Tenue mise à jour." : "Tenue enregistrée dans « Tenues ».");
  };

  const exportImage = async () => {
    if (isPhoto && !photoLayers) return toast.show("Le mannequin se prépare, réessayez dans un instant.");
    const scale = 2;
    // On recadre l'image autour du personnage (la tête peut être petite ou énorme).
    const top = Math.max(0, Math.min(headBox.y - headBox.w / hAspect / 2, ...layers.map((l) => l.y - l.w / (images.get(l.itemId)?.aspect ?? 1) / 2)) - 30);
    const c = document.createElement("canvas");
    c.width = STAGE.w * scale;
    c.height = (STAGE.h - top) * scale;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f6f0e7";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(scale, scale);
    ctx.translate(0, -top);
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
    if (isPhoto) {
      ctx.fillStyle = "rgba(0,0,0,.08)";
      ctx.beginPath();
      ctx.ellipse(feetShadow.cx, 936, feetShadow.rx, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      await draw(photoLayers!.body, photoRect.x + photoRect.w / 2, photoRect.y + photoRect.h / 2, photoRect.w, photoRect.h);
    } else await draw(mannequinDataUrl(spec), STAGE.w / 2, STAGE.h / 2, STAGE.w, STAGE.h);
    for (const e of entries) {
      if (e.kind === "face") {
        if (headSrc) await draw(headSrc, headBox.x, headBox.y, headBox.w, headBox.w / hAspect, headBox.rot);
      } else {
        const img = images.get(e.layer.itemId);
        if (img) await draw(img.url, e.layer.x, e.layer.y, e.layer.w, e.layer.w / img.aspect, e.layer.rot);
      }
    }
    ctx.fillStyle = "rgba(122,93,75,.7)";
    ctx.font = "11px sans-serif";
    ctx.fillText("Fashion Studio · Cabine", 10, STAGE.h - 10);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (blob) await shareOrDownload(blob, `look-${todayISODate()}.png`, "Mon look");
  };

  // ------------------------------------------------------------------ gestes (glisser, pincer, tourner)

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [frozenTop, setFrozenTop] = useState<number | null>(null);
  const gesture = useRef<null | { kind: "drag"; id: Sel; start: { x: number; y: number }; x0: number; y0: number } | { kind: "pinch"; id: Sel; d0: number; a0: number; w0: number; rot0: number }>(null);

  const svgPoint = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  const targetOf = (id: Sel) => (id === "face" ? headBox : layers.find((l) => l.itemId === id));

  const startPinch = (id: Sel) => {
    const t = targetOf(id);
    if (!t || pointers.current.size < 2) return;
    const [a, b] = [...pointers.current.values()];
    gesture.current = { kind: "pinch", id, d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x), w0: t.w, rot0: t.rot };
  };

  const onLayerDown = (id: Sel) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setFrozenTop((t) => t ?? liveTop);
    svgRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, svgPoint(e));
    setSelected(id);
    if (pointers.current.size >= 2) return startPinch(id);
    const t = targetOf(id);
    if (t) gesture.current = { kind: "drag", id, start: svgPoint(e), x0: t.x, y0: t.y };
  };

  const onStageDown = (e: React.PointerEvent) => {
    setFrozenTop((t) => t ?? liveTop);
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
    if (pointers.current.size === 0) {
      gesture.current = null;
      setFrozenTop(null);
    }
    else if (gesture.current?.kind === "pinch") gesture.current = null;
  };

  // ------------------------------------------------------------------ rendu

  const entries: Array<{ kind: "layer"; z: number; layer: FittingLayer } | { kind: "face"; z: number }> = layers.map((l) => ({ kind: "layer" as const, z: l.z, layer: l }));
  entries.push({ kind: "face", z: FACE_Z });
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
          Ajoutez des vêtements avec leur photo (idéalement détourée) pour habiller votre personnage.
        </EmptyState>
      </PageTransition>
    );
  }

  const selItem = current && byId?.get(current.itemId);
  const selImg = current && images.get(current.itemId);
  const headH = headBox.w / hAspect;
  const sizeId = headSizeOf(headBox.w, sizes);
  // Cadrage automatique autour du personnage (petite ou énorme tête), figé pendant un geste.
  const liveTop = Math.max(0, Math.floor((Math.min(headBox.y - headH / 2, ...layers.map((l) => l.y - l.w / (images.get(l.itemId)?.aspect ?? 1) / 2)) - 40) / 20) * 20);
  const vTop = frozenTop ?? liveTop;
  const vBottom = STAGE.h - 30;

  return (
    <PageTransition>
      <PageHeader
        eyebrow={editingOutfit ? `Modification · ${editingOutfit.name}` : (char?.name ?? "Essayage")}
        title="Cabine"
        action={
          <Button size="sm" variant="secondary" icon={<UserRound className="size-4" />} onClick={() => setCharOpen(true)}>
            Personnage
          </Button>
        }
      />

      <div className="space-y-3 px-5">
        {/* Scène */}
        <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-gradient-to-b from-ivory to-sand/50" style={{ height: "min(56dvh, 520px)" }}>
          <svg
            ref={svgRef}
            viewBox={`0 ${vTop} ${STAGE.w} ${vBottom - vTop}`}
            className="size-full select-none"
            style={{ touchAction: "none" }}
            data-testid="stage"
            data-style={spec.style}
            data-body={isPhoto ? photoLayers?.id : undefined}
            data-tone={isPhoto && photoLayers ? (photoLayers.tone ?? "origine") : undefined}
            onPointerDown={onStageDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {!isPhoto && <image href={mannequinDataUrl(spec)} x={0} y={0} width={STAGE.w} height={STAGE.h} pointerEvents="none" />}
            {isPhoto && photoLayers && (
              <>
                <ellipse cx={feetShadow.cx} cy={936} rx={feetShadow.rx} ry={9} fill="#000" opacity={0.08} />
                <image href={photoLayers.body} x={photoRect.x} y={photoRect.y} width={photoRect.w} height={photoRect.h} preserveAspectRatio="none" pointerEvents="none" data-testid="photo-body" />
              </>
            )}
            {entries.map((e) => {
              if (e.kind === "face") {
                return (
                  <g
                    key="face"
                    transform={`translate(${headBox.x} ${headBox.y}) rotate(${headBox.rot})`}
                    onPointerDown={onLayerDown("face")}
                    data-testid="layer-face"
                    data-photo={showPhoto ? "1" : "0"}
                    data-x={headBox.x}
                    data-y={headBox.y}
                    data-w={Math.round(headBox.w)}
                    style={{ cursor: "move" }}
                  >
                    {headSrc && <image href={headSrc} x={-headBox.w / 2} y={-headH / 2} width={headBox.w} height={headH} preserveAspectRatio="none" />}
                    {selected === "face" && <rect x={-headBox.w / 2} y={-headH / 2} width={headBox.w} height={headH} fill="none" stroke="#c4497a" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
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
          <button
            type="button"
            onClick={() => setSelected("face")}
            className={cn("absolute top-2 left-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow", selected === "face" ? "bg-ink text-ivory" : "bg-ivory/90 text-mocha")}
          >
            <ScanFace className="size-4" /> Tête
          </button>
          {isPhoto && !photoLayers && (
            <p role="status" className="absolute inset-x-0 bottom-4 text-center text-xs text-muted">
              {photoFailed ? "Image du mannequin introuvable. Connectez-vous une fois à Internet, puis rouvrez la cabine." : "Préparation du mannequin…"}
            </p>
          )}
        </div>

        {/* Réglages de l'élément sélectionné */}
        {selected === "face" ? (
          <div className="rounded-2xl border border-line bg-ivory p-3" data-testid="head-controls">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Tête de {char?.name}</p>
              <button type="button" className="text-xs font-medium text-mocha" onClick={() => setSelected(null)}>
                <Check className="mr-1 inline size-3.5" /> OK
              </button>
            </div>
            <div className="mb-2 grid grid-cols-3 gap-1.5" role="group" aria-label="Taille de la tête">
              {sizes.map((s) => (
                <ChoiceChip key={s.id} selected={sizeId === s.id} onClick={() => setHeadWidth(s.w)}>
                  {s.label}
                </ChoiceChip>
              ))}
            </div>
            <label className="mb-2 flex items-center gap-3 text-xs text-muted">
              Taille
              <input
                type="range"
                min={spec.ownHead ? Math.round(sizes[0].w * 0.8) : 50}
                max={340}
                value={Math.round(headBox.w)}
                aria-label="Taille de la tête"
                onChange={(e) => setHeadWidth(Number(e.target.value))}
                className="flex-1 accent-[var(--mocha)]"
              />
            </label>
            <div className="grid grid-cols-8 gap-1">
              <Ctl label="Réduire" onClick={() => scaleBy(1 / 1.08)}><Minus /></Ctl>
              <Ctl label="Agrandir" onClick={() => scaleBy(1.08)}><Plus /></Ctl>
              <Ctl label="Pencher à gauche" onClick={() => rotateBy(-4)}><RotateCcw /></Ctl>
              <Ctl label="Pencher à droite" onClick={() => rotateBy(4)}><RotateCw /></Ctl>
              <Ctl label="Monter" onClick={() => nudge(0, -3)}><ArrowUp /></Ctl>
              <Ctl label="Descendre" onClick={() => nudge(0, 3)}><ArrowDown /></Ctl>
              <Ctl label="Recentrer la tête" onClick={replace}><Undo2 /></Ctl>
              <Ctl label="Changer la photo" onClick={() => setFaceEditor(true)}><ScanFace /></Ctl>
            </div>
            <p className="mt-1 text-[11px] text-muted">Glissez la tête pour la déplacer · pincez pour l&apos;agrandir et la pencher. Chapeau et lunettes suivent.</p>
          </div>
        ) : target ? (
          <div className="rounded-2xl border border-line bg-ivory p-3" data-testid="layer-controls">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">
                {selItem?.name}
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
              <Ctl label="Mettre devant" onClick={toFront}><BringToFront /></Ctl>
              <Ctl label="Mettre derrière" onClick={toBack}><SendToBack /></Ctl>
              <Ctl label="Replacer automatiquement" onClick={replace}><Undo2 /></Ctl>
              <Ctl label="Retirer du personnage" onClick={removeSelected}><Trash2 /></Ctl>
              <Ctl label="Vers la gauche" onClick={() => nudge(-2, 0)}><ArrowLeft /></Ctl>
              <Ctl label="Vers le haut" onClick={() => nudge(0, -2)}><ArrowUp /></Ctl>
              <Ctl label="Vers le bas" onClick={() => nudge(0, 2)}><ArrowDown /></Ctl>
              <Ctl label="Vers la droite" onClick={() => nudge(2, 0)}><ArrowRight /></Ctl>
              <Ctl label="Remplacer par une autre pièce" onClick={swapPiece} wide><Replace /></Ctl>
              <Ctl label="Conseils photo" onClick={() => current && setGuideZone(current.zone as Zone)} wide><Info /></Ctl>
            </div>
            {selImg && !selImg.cutout && current && (
              <ButtonLink size="sm" variant="blush" className="mt-2" href={`/dressing/modifier/?id=${current.itemId}`} icon={<Scissors className="size-4" />}>
                Détourer cette photo
              </ButtonLink>
            )}
            <p className="mt-1 text-[11px] text-muted">Glissez pour déplacer · pincez à deux doigts pour agrandir et tourner · flèches pour ajuster au millimètre.</p>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            <Button size="sm" variant="blush" icon={<WandSparkles className="size-4" />} onClick={generate} disabled={!engine}>
              Générer
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<Save className="size-4" />}
              disabled={!layers.length}
              onClick={() => {
                setSaveName(editingOutfit?.name ?? `Look de ${char?.name ?? "cabine"} du ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`);
                setSaveOpen(true);
              }}
            >
              Enregistrer
            </Button>
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} onClick={exportImage}>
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

      {/* Personnages */}
      <BottomSheet open={charOpen} onClose={() => setCharOpen(false)} title="Mon personnage">
        {fit && char && (
          <div className="-mx-5 max-h-[66dvh] space-y-5 overflow-y-auto px-5 pb-2">
            <div>
              <p className="eyebrow mb-2">Personnages</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Personnages">
                {fit.characters.map((c) => (
                  <ChoiceChip key={c.id} selected={c.id === char.id} onClick={() => switchChar(c.id)}>
                    {c.name}
                  </ChoiceChip>
                ))}
                <ChoiceChip
                  selected={false}
                  onClick={async () => {
                    await addCharacter(`Personnage ${fit.characters.length + 1}`, char.style);
                    toast.show("Nouveau personnage : donnez-lui un nom et une tête.");
                  }}
                >
                  <Plus className="size-3.5" /> Nouveau
                </ChoiceChip>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <TextInput aria-label="Nom du personnage" defaultValue={char.name} key={char.id} maxLength={30} onBlur={(e) => e.target.value.trim() && changeChar({ name: e.target.value.trim() })} />
                {fit.characters.length > 1 && (
                  <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirm("character")}>
                    Supprimer
                  </Button>
                )}
              </div>
            </div>
            <div>
              <p className="eyebrow mb-2">Corps</p>
              <Segmented<BodyStyle> label="Corps" value={char.style} onChange={(s) => changeChar({ style: s })} options={STYLES.map((s) => ({ value: s.id, label: s.label }))} />
            </div>
            {isPhoto ? (
              <>
                <div>
                  <p className="eyebrow mb-2">Silhouette</p>
                  {(["Femme", "Homme"] as const).map((who) => (
                    <div key={who} className="mb-2 grid grid-cols-4 gap-2" role="group" aria-label={who}>
                      {PHOTO_BODIES.filter((b) => b.who === who).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          aria-label={`${who}, ${b.label.toLowerCase()}`}
                          aria-pressed={photo.id === b.id}
                          onClick={() => changeChar({ photoBody: b.id })}
                          className={cn("rounded-2xl border p-1.5 text-center text-[11px] transition-colors", photo.id === b.id ? "border-ink bg-blush/40" : "border-line bg-ivory text-muted")}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- vignette locale, export statique */}
                          <img src={bodyFiles(b.id).mini} alt="" width={108} height={263} className="mx-auto h-28 w-auto" />
                          {b.label}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="eyebrow">Teinte de peau</p>
                    <span className="text-xs text-muted" data-testid="tone-label">
                      {toneLabel(tone)}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-2" role="group" aria-label="Teinte de peau">
                    {TONES.map((t, i) => (
                      <button
                        key={t.label}
                        type="button"
                        aria-label={t.label}
                        title={t.label}
                        aria-pressed={tone === i}
                        onClick={() => setTone(i)}
                        className={cn("mx-auto aspect-square w-full max-w-10 rounded-full border", tone === i ? "ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-black/10")}
                        style={{ background: `rgb(${t.rgb.join(",")})` }}
                      />
                    ))}
                  </div>
                  <label className="mt-3 flex items-center gap-3 text-xs text-muted">
                    Réglage fin
                    <input
                      type="range"
                      min={0}
                      max={TONES.length - 1}
                      step={0.05}
                      value={tone ?? 2}
                      aria-label="Réglage fin de la teinte"
                      aria-valuetext={toneLabel(tone)}
                      onChange={(e) => setTone(Number(e.target.value))}
                      className={cn("h-2 flex-1 appearance-none rounded-full accent-[var(--mocha)]", tone === undefined && "opacity-60")}
                      style={{ background: TONE_GRADIENT }}
                    />
                  </label>
                  <Button size="sm" variant="ghost" className="mt-2" icon={<Undo2 className="size-4" />} disabled={tone === undefined} onClick={() => setTone(undefined)}>
                    Couleur d&apos;origine
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="eyebrow mb-2">Pose</p>
                  <Segmented<Pose> label="Pose" value={char.pose} onChange={(p) => changeChar({ pose: p })} options={POSES.map((p) => ({ value: p.id, label: p.label }))} />
                  <p className="mt-1 text-xs text-muted">{POSES.find((p) => p.id === char.pose)?.hint}</p>
                </div>
                <div>
                  <p className="eyebrow mb-2">{char.style === "stick" ? "Couleur du corps" : "Teinte de peau"}</p>
                  <div className="flex flex-wrap gap-3" role="group" aria-label={char.style === "stick" ? "Couleur du corps" : "Teinte de peau"}>
                    {(char.style === "stick" ? BODY_COLORS : SKINS).map((s, i) => {
                      const on = (char.style === "stick" ? char.body : char.skin) === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          aria-label={`Couleur ${i + 1}`}
                          aria-pressed={on}
                          onClick={() => changeChar(char.style === "stick" ? { body: s } : { skin: s })}
                          className={cn("size-10 rounded-full border", on ? "ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-black/10")}
                          style={{ background: s }}
                        />
                      );
                    })}
                  </div>
                </div>
              </>
            )}
            <div className="rounded-2xl border border-line p-3">
              <p className="eyebrow mb-2">Ma tête</p>
              <div className="flex items-center gap-3">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-sand/60">
                  {faceUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- image locale (Blob)
                    <img src={faceUrl} alt="Ma tête" className="size-full object-contain" />
                  ) : (
                    <ScanFace className="size-6 text-mocha" />
                  )}
                </div>
                <div className="flex flex-1 flex-wrap gap-2">
                  <Button size="sm" onClick={() => setFaceEditor(true)}>
                    {char.faceImageId ? "Changer" : "Ajouter ma tête"}
                  </Button>
                  {char.faceImageId && (
                    <Button size="sm" variant="ghost" onClick={() => setConfirm("face")}>
                      Supprimer
                    </Button>
                  )}
                </div>
              </div>
              {char.faceImageId && <ToggleRow label={isPhoto ? "Afficher ma photo (sinon la tête du mannequin)" : "Afficher ma photo (sinon tête dessinée)"} checked={char.useFace} onChange={(v) => changeChar({ useFace: v })} />}
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Votre photo reste sur ce téléphone, elle n&apos;est jamais envoyée sur Internet. Elle fait partie de vos sauvegardes ZIP :
                ne partagez pas ces fichiers à la légère.
              </p>
            </div>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={saveOpen} onClose={() => setSaveOpen(false)} title={editingOutfit ? "Mettre à jour la tenue" : "Enregistrer la tenue"}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextInput aria-label="Nom de la tenue" value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={60} autoFocus />
          <p className="mt-2 text-xs text-muted">La tenue garde le personnage, sa tête et la position de chaque pièce : vous la retrouverez telle quelle, ici et dans « Tenues ».</p>
          <Button type="submit" className="mt-4 w-full">
            Enregistrer
          </Button>
        </form>
      </BottomSheet>

      {guideZone && <PhotoGuideSheet open zone={guideZone} onClose={() => setGuideZone(null)} />}

      <ConfirmSheet
        open={confirm !== null}
        title={confirm === "face" ? "Supprimer ma photo ?" : `Supprimer ${char?.name ?? "ce personnage"} ?`}
        confirmLabel="Supprimer"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (!char) return;
          if (confirm === "face") {
            await removeFaceImage(char.id);
            toast.show("Photo supprimée du téléphone.");
          } else {
            await deleteCharacter(char.id);
            toast.show("Personnage supprimé.");
          }
          setConfirm(null);
        }}
      >
        {confirm === "face"
          ? `La photo sera effacée de ce téléphone. Le personnage retrouvera ${isPhoto ? "la tête du mannequin" : "une tête dessinée"}.`
          : "Le personnage et sa photo seront effacés de ce téléphone. Les tenues enregistrées sont conservées."}
      </ConfirmSheet>

      {faceEditor && char && (
        <FaceEditor
          onCancel={() => setFaceEditor(false)}
          onDone={async (img: EncodedImage) => {
            await setFaceImage(char.id, img);
            setFaceEditor(false);
            setCharOpen(false);
            setSelected("face");
            toast.show("Tête ajoutée : choisissez sa taille, déplacez-la, penchez-la.");
          }}
        />
      )}
      {ready && <span hidden data-testid="fitting-ready" />}
    </PageTransition>
  );
}

function Ctl({ label, onClick, disabled, wide, children }: { label: string; onClick: () => void; disabled?: boolean; wide?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn("grid h-9 place-items-center rounded-xl bg-sand/60 text-ink disabled:opacity-25 [&>svg]:size-4", wide && "col-span-2")}
    >
      {children}
    </button>
  );
}
