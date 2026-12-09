// What goes on top of a surrounding building, worked out from its mapped footprint and height.
// Plain logic, no three.js. The footprint and total height are real; the roof form and the things on it are a guess.
import { inset, pointInRing, ringArea, type Pt, type Ring } from "../core/geom";

/** A box standing on a flat roof: its centre, half sizes along and across the building's long direction, and height. */
export type RoofBox = { x: number; y: number; ux: number; uy: number; hl: number; hw: number; h: number; kind: "core" | "tank" | "unit" };
export type RoofPlan =
  | { kind: "pitched"; eave: number; top: number; ridge: [Pt, Pt]; tile: number }
  | { kind: "flat"; deck: number; top: number; boxes: RoofBox[]; crown: Ring | null };

/** How far a flat roof's deck sits below the top of its walls, which then read as a parapet. */
export const PARAPET = 0.5;
const rnd = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The direction of the longest wall, and the footprint's extent along and across it. */
export function longAxis(ring: Ring): { ux: number; uy: number; cx: number; cy: number; along: number; across: number } {
  let ux = 1, uy = 0, best = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > best) { best = l; ux = (b.x - a.x) / l; uy = (b.y - a.y) / l; }
  }
  let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (const p of ring) {
    const s = p.x * ux + p.y * uy, t = -p.x * uy + p.y * ux;
    a0 = Math.min(a0, s); a1 = Math.max(a1, s); c0 = Math.min(c0, t); c1 = Math.max(c1, t);
  }
  const s = (a0 + a1) / 2, t = (c0 + c1) / 2;
  return { ux, uy, cx: s * ux - t * uy, cy: s * uy + t * ux, along: a1 - a0, across: c1 - c0 };
}

export const boxCorners = (b: Pick<RoofBox, "x" | "y" | "ux" | "uy" | "hl" | "hw">, grow = 0): Pt[] =>
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => ({
    x: b.x + b.ux * s * (b.hl + grow) - b.uy * t * (b.hw + grow),
    y: b.y + b.uy * s * (b.hl + grow) + b.ux * t * (b.hw + grow),
  }));

const overlap = (a: RoofBox, b: RoofBox) => Math.hypot(a.x - b.x, a.y - b.y) < Math.hypot(a.hl, a.hw) + Math.hypot(b.hl, b.hw) + 0.4;

export function roofFor(ring: Ring, h: number): RoofPlan {
  const area = Math.abs(ringArea(ring)), ax = longAxis(ring);
  const seed = Math.round(ax.cx * 3.1 + ax.cy * 7.3);
  // Houses and shophouses: small, low and close to a rectangle. They get a hipped tile roof inside the mapped height.
  const boxy = area / Math.max(ax.along * ax.across, 1e-6);
  if (area < 230 && h <= 10.5 && h >= 4 && ring.length <= 8 && boxy > 0.78 && ax.across >= 3) {
    const rise = Math.min(ax.across * 0.3, 2.6, h * 0.35), half = Math.max(0, (ax.along - ax.across) / 2);
    return {
      kind: "pitched", eave: h - rise, top: h, tile: Math.floor(rnd(seed, 1) * 1000),
      ridge: [{ x: ax.cx - ax.ux * half, y: ax.cy - ax.uy * half }, { x: ax.cx + ax.ux * half, y: ax.cy + ax.uy * half }],
    };
  }
  // Everything else is flat, with the usual clutter where there is room for it, kept a metre clear of the edge.
  const deck = h - (area > 40 && h >= 4 ? PARAPET : 0);
  const boxes: RoofBox[] = [];
  const want: { kind: RoofBox["kind"]; hl: number; hw: number; h: number; n: number }[] = area < 90 ? [{ kind: "tank", hl: 0.8, hw: 0.8, h: 1.6, n: 1 }]
    : [
        { kind: "core", hl: area > 900 ? 3.5 : 2.2, hw: area > 900 ? 2.6 : 1.7, h: 2.7, n: area > 2500 ? 2 : 1 },
        { kind: "tank", hl: 1, hw: 1, h: 1.8, n: area > 600 ? 2 : 1 },
        { kind: "unit", hl: 0.7, hw: 0.45, h: 0.8, n: Math.min(8, 2 + Math.floor(area / 250)) },
      ];
  let tries = 0;
  for (const w of want) for (let k = 0; k < w.n; k++) {
    for (let t = 0; t < 8; t++) {
      const i = ++tries;
      const b: RoofBox = {
        kind: w.kind, ux: ax.ux, uy: ax.uy, hl: w.hl, hw: w.hw, h: w.h,
        x: ax.cx + ax.ux * (rnd(seed, i) - 0.5) * ax.along * 0.8 - ax.uy * (rnd(i, seed) - 0.5) * ax.across * 0.8,
        y: ax.cy + ax.uy * (rnd(seed, i) - 0.5) * ax.along * 0.8 + ax.ux * (rnd(i, seed) - 0.5) * ax.across * 0.8,
      };
      if (boxCorners(b, 1).every((p) => pointInRing(p, ring)) && pointInRing({ x: b.x, y: b.y }, ring) && !boxes.some((o) => overlap(o, b))) { boxes.push(b); break; }
    }
  }
  // Towers end in a plant enclosure set well back from the edge, not a flat cut.
  let crown: Ring | null = null;
  if (h > 30 && area > 300) {
    const inner = inset([ring], Math.min(3.5, ax.across * 0.22));
    crown = inner.reduce<Ring | null>((a, r) => (!a || Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a), null);
  }
  return { kind: "flat", deck, top: h, boxes: crown ? [] : boxes, crown };
}
