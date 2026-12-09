// The open ground of the plot around a design: paving, a planted band along the boundary sized to the planted
// area the zone requires, and trees in it. Illustrative: the law fixes the area, not where it goes.
import { inset, intersectShapes, orient, pointInRing, ringArea, shapeArea, subtract, type Pt, type Ring, type Shape } from "../core/geom";

export type Grounds = { open: Shape; planted: Shape; plantedArea: number; trees: Pt[] };

const inShape = (p: Pt, s: Shape) => s.reduce((n, r) => n + (pointInRing(p, r) ? 1 : 0), 0) % 2 === 1;

/** Points every `gap` metres along a closed ring. */
function along(r: Ring, gap: number): Pt[] {
  const out: Pt[] = [];
  let carry = gap / 2;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let t = carry;
    for (; t < len; t += gap) out.push({ x: a.x + ((b.x - a.x) * t) / len, y: a.y + ((b.y - a.y) * t) / len });
    carry = t - len;
  }
  return out;
}

export function grounds(plot: Ring, groundPlate: Shape, plantedNeed: number): Grounds | null {
  if (plot.length < 3) return null;
  const whole: Shape = [orient(plot)];
  // The plate's rings keep their own winding, so a courtyard stays open ground.
  const big = groundPlate.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(a) ? ringArea(r) : a), 0);
  const plate = big < 0 ? groundPlate.map((r) => [...r].reverse()) : groundPlate;
  const open = subtract(whole, plate);
  if (!open.length) return null;
  const band = (d: number) => intersectShapes(open, subtract(whole, inset(whole, d)));
  // Widen the band until it holds the required planted area; 1.5 m is the narrowest bed worth drawing.
  let d = 1.5, planted = band(d);
  for (let i = 0; i < 12 && shapeArea(planted) < plantedNeed; i++) { d += 1; planted = band(d); }
  const line = inset(whole, Math.min(d / 2, 2));
  const trees = line.flatMap((r) => along(r, 7)).filter((p) => inShape(p, planted)).slice(0, 400);
  return { open, planted, plantedArea: shapeArea(planted), trees };
}

/**
 * Trees dotted through parks, gardens and woods: one per `gap`-metre cell, nudged off the grid by a fixed
 * amount per cell so the same park always gets the same trees. Illustrative: only the park outline is mapped.
 */
export function scatter(rings: Ring[], gap = 15, cap = 600): Pt[] {
  const out: Pt[] = [];
  for (const r of rings) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of r) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    for (let i = Math.ceil(x0 / gap); i * gap < x1; i++) {
      for (let j = Math.ceil(y0 / gap); j * gap < y1; j++) {
        const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1, k = Math.abs(Math.sin(i * 269.5 + j * 183.3) * 43758.5453) % 1;
        const p = { x: (i + (h - 0.5) * 0.8) * gap, y: (j + (k - 0.5) * 0.8) * gap };
        if (pointInRing(p, r)) out.push(p);
        if (out.length >= cap) return out;
      }
    }
  }
  return out;
}
