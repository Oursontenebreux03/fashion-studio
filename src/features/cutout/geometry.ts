/**
 * Géométrie de l'éditeur de détourage.
 *
 * Deux repères :
 *  - « image » : pixels de la photo de travail (c'est là que vivent le masque et le contour) ;
 *  - « écran » : pixels CSS du canevas affiché.
 * La vue est une simple homothétie : écran = décalage + image × échelle. Toutes les conversions
 * passent par ces deux fonctions, ce qui garantit que le tracé tombe exactement au même endroit
 * de la photo, quel que soit le zoom ou le déplacement.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface View {
  scale: number;
  ox: number;
  oy: number;
}

export const toImage = (v: View, p: Pt): Pt => ({ x: (p.x - v.ox) / v.scale, y: (p.y - v.oy) / v.scale });
export const toScreen = (v: View, p: Pt): Pt => ({ x: v.ox + p.x * v.scale, y: v.oy + p.y * v.scale });

/** Vue qui affiche toute l'image, centrée, avec une petite marge. */
export function fitView(imgW: number, imgH: number, boxW: number, boxH: number, margin = 0.92): View {
  const scale = Math.min(boxW / imgW, boxH / imgH) * margin;
  return { scale, ox: (boxW - imgW * scale) / 2, oy: (boxH - imgH * scale) / 2 };
}

/** Zoom autour d'un point de l'écran (le point de l'image sous ce point ne bouge pas). */
export function zoomAt(v: View, anchor: Pt, nextScale: number): View {
  const img = toImage(v, anchor);
  return { scale: nextScale, ox: anchor.x - img.x * nextScale, oy: anchor.y - img.y * nextScale };
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Distance d'un point à un segment [a, b]. */
export function distToSegment(p: Pt, a: Pt, b: Pt): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { d: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)), t };
}

/** Simplification de Ramer–Douglas–Peucker : transforme un tracé libre en points modifiables. */
export function simplify(points: Pt[], epsilon: number): Pt[] {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const { d } = distToSegment(points[i], points[s], points[e]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > epsilon) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Aire (signée) d'un polygone, pour ignorer les tracés trop petits. */
export function polygonArea(points: Pt[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}
