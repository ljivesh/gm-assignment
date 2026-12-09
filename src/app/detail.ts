// The fine grain of a design in 3D: glazing set back behind the slab edges, piers, balustrades, a parapet and
// what sits on the roof. Plain logic, no three.js.
//
// One rule holds throughout: every part lies inside the floor outline the checks were run on, and none rises above
// the checked height. The detail is carved out of the checked mass, never added to it, so what is drawn can never
// break a setback or a height limit that the checklist passed.
import type { Design, Floor } from "../core/analyse";
import { centroid, distPtSeg, inset, intersectShapes, largestPiece, pointInRing, shapeArea, shrinkToArea, subtract, type Pt, type Ring, type Shape } from "../core/geom";
import type { UseType } from "../core/rules";

export type Part = { shape: Shape; z0: number; z1: number };
export type Detail = {
  /** The glass line of each floor: the outline pulled in, so slab edges and piers stand proud of it. */
  glass: Part[];
  slabs: Part[];
  piers: Part[];
  /** Balcony fronts on floors people live or stay on. */
  rails: Part[];
  /** The top deck, sunk below the wall top so the wall reads as a parapet, and the rim left standing round it. */
  deck: { shape: Shape; z: number } | null;
  rim: Part[];
  /** On the roof, all lower than the parapet: a pool and its deck, solar panels, parking bays, plant. */
  pool: { shape: Shape; z: number } | null;
  poolDeck: { shape: Shape; z: number } | null;
  panels: Part[];
  bays: Part[];
  plant: Part[];
  entrance: Part | null;
};

export const SLAB = 0.3, PARAPET = 0.55;
/** How far the glass sits behind the slab edge: a balcony's depth where people live, a reveal elsewhere. */
export const recess = (use: UseType, level: number) => (level === 1 ? 0.7 : use === "condo" ? 1.1 : use === "hotel" ? 0.8 : 0.35);

const square = (c: Pt, ux: number, uy: number, hl: number, hw: number): Ring =>
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => ({ x: c.x + ux * s * hl - uy * t * hw, y: c.y + uy * s * hl + ux * t * hw }));

/** Rectangles laid in rows across a shape, keeping only those wholly inside it. */
function grid(shape: Shape, ux: number, uy: number, hl: number, hw: number, gapL: number, gapW: number, cap: number): Ring[] {
  const pts = shape.flat();
  if (!pts.length) return [];
  let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (const p of pts) { const s = p.x * ux + p.y * uy, t = -p.x * uy + p.y * ux; a0 = Math.min(a0, s); a1 = Math.max(a1, s); c0 = Math.min(c0, t); c1 = Math.max(c1, t); }
  const inside = (p: Pt) => shape.reduce((n, r) => n + (pointInRing(p, r) ? 1 : 0), 0) % 2 === 1;
  const out: Ring[] = [];
  for (let t = c0 + hw; t + hw <= c1 && out.length < cap; t += 2 * hw + gapW) {
    for (let s = a0 + hl; s + hl <= a1 && out.length < cap; s += 2 * hl + gapL) {
      const r = square({ x: s * ux - t * uy, y: s * uy + t * ux }, ux, uy, hl, hw);
      if (r.every(inside)) out.push(r);
    }
  }
  return out;
}

const longest = (r: Ring) => {
  let ux = 1, uy = 0, best = 0;
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l > best) { best = l; ux = (b.x - a.x) / l; uy = (b.y - a.y) / l; } });
  return { ux, uy };
};

/** `door` is a point on the road side of the plot; the entrance goes on the ground-floor wall nearest to it. */
export function detailFor(design: Design, bay: number, door: Pt | null): Detail {
  const floors = design.floors, use = design.use, last = floors.length - 1;
  const cache = new Map<Shape, Map<number, Shape>>();
  const pulled = (s: Shape, d: number): Shape => {
    let m = cache.get(s);
    if (!m) cache.set(s, (m = new Map()));
    let v = m.get(d);
    if (!v) { v = inset(s, d); if (shapeArea(v) < shapeArea(s) * 0.35) v = s; m.set(d, v); }
    return v;
  };
  const glass: Part[] = [], slabs: Part[] = [], rails: Part[] = [], piers: Part[] = [], rim: Part[] = [];
  const top = floors[last], deckZ = top.z1 - PARAPET;

  floors.forEach((f, i) => {
    const isTop = i === last, d = recess(use, f.level);
    // Glass stops under the slab above; on the top floor it stops at the sunk roof deck.
    glass.push({ shape: pulled(f.shape, d), z0: f.z0, z1: isTop ? deckZ : f.z1 - SLAB });
    if (!isTop) slabs.push({ shape: f.shape, z0: f.z1 - SLAB, z1: f.z1 });
    if (f.level > 1 && (use === "condo" || use === "hotel") && pulled(f.shape, d) !== f.shape)
      rails.push({ shape: subtract(f.shape, inset(f.shape, 0.1)), z0: f.z0, z1: Math.min(f.z0 + 1.05, f.z1 - SLAB) });
  });
  rim.push({ shape: subtract(top.shape, inset(top.shape, 0.3)), z0: deckZ, z1: top.z1 });

  // Piers: one at every corner and every second bay, full height of each run of identical floors, cut to the outline.
  for (let i = 0; i <= last; ) {
    let j = i;
    while (j < last && floors[j + 1].shape === floors[i].shape) j++;
    const s = floors[i].shape, blocks: Ring[] = [];
    for (const r of s) r.forEach((a, k) => {
      const b = r[(k + 1) % r.length], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 0.5) return;
      const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, n = Math.max(1, Math.round(l / (bay * 2)));
      for (let m = 0; m < n; m++) blocks.push(square({ x: a.x + ((b.x - a.x) * m) / n, y: a.y + ((b.y - a.y) * m) / n }, ux, uy, 0.3, recess(use, 2) + 0.15));
    });
    const cut = intersectShapes(blocks, s);
    if (cut.length) piers.push({ shape: cut, z0: floors[i].z0, z1: j === last ? deckZ : floors[j].z1 });
    i = j + 1;
  }

  // The roof, inside the parapet. Everything here is lower than the rim, so the checked height is still the top.
  // Holes are kept: on a courtyard building the roof is a ring, and nothing may be laid over the court.
  const roofArea = inset(top.shape, 1.6);
  const z = deckZ + 0.02;
  let pool: Detail["pool"] = null, poolDeck: Detail["poolDeck"] = null;
  const panels: Part[] = [], bays: Part[] = [], plant: Part[] = [];
  if (roofArea.length && shapeArea(roofArea) > 60) {
    const main = largestPiece(roofArea)[0];
    const { ux, uy } = longest(main);
    if (use === "condo" || use === "hotel") {
      poolDeck = { shape: roofArea, z };
      const water = roofArea.length === 1 ? shrinkToArea(roofArea, Math.min(shapeArea(roofArea) * 0.3, 260)) : [];
      if (shapeArea(water) > 25) pool = { shape: water, z: z + 0.03 };
    } else if (use === "office") {
      for (const r of grid(roofArea, ux, uy, 1.6, 0.9, 0.5, 1.1, 260)) panels.push({ shape: [r], z0: z, z1: z + 0.32 });
    } else {
      for (const r of grid(roofArea, ux, uy, 1.15, 2.4, 0.2, 6.2, 320)) bays.push({ shape: [r], z0: z, z1: z + 0.04 });
    }
    if (use === "office" || use === "retail") {
      const c = centroid(main);
      const box = intersectShapes([square(c, ux, uy, 3, 2)], roofArea);
      // Plant goes where there are no panels or bays under it.
      if (box.length) {
        plant.push({ shape: box, z0: z, z1: deckZ + PARAPET - 0.05 });
        const clear = (list: Part[]) => list.filter((p) => !p.shape[0].some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 5.5));
        panels.splice(0, panels.length, ...clear(panels)); bays.splice(0, bays.length, ...clear(bays));
      }
    }
  }

  // The way in: a solid portal the depth of the ground-floor recess, on the wall nearest the road.
  let entrance: Part | null = null;
  if (door) {
    let best: { d: number; a: Pt; b: Pt } | null = null;
    for (const r of floors[0].shape) r.forEach((a, k) => {
      const b = r[(k + 1) % r.length], d = distPtSeg(door, a, b);
      if (Math.hypot(b.x - a.x, b.y - a.y) > 7 && (!best || d < best.d)) best = { d, a, b };
    });
    if (best) {
      const { a, b } = best as { d: number; a: Pt; b: Pt }, l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
      const t = Math.max(3.5, Math.min(l - 3.5, (door.x - a.x) * ux + (door.y - a.y) * uy));
      const cut = intersectShapes([square({ x: a.x + ux * t, y: a.y + uy * t }, ux, uy, 3, recess(use, 1) + 0.2)], floors[0].shape);
      if (cut.length) entrance = { shape: cut, z0: 0, z1: Math.min(3.8, floors[0].z1 - SLAB) };
    }
  }
  return { glass, slabs, piers, rails, deck: { shape: top.shape, z: deckZ }, rim, pool, poolDeck, panels, bays, plant, entrance };
}

/** Every solid part of the detail, each with the floor outline it must stay inside. Used by the tests. */
export function partsWithHosts(design: Design, d: Detail): { part: Part; host: Shape }[] {
  const hostAt = (z: number): Floor => design.floors.find((f) => z >= f.z0 - 1e-6 && z < f.z1 - 1e-6) ?? design.floors[design.floors.length - 1];
  const all = [...d.glass, ...d.slabs, ...d.rails, ...d.rim, ...d.panels, ...d.bays, ...d.plant, ...(d.entrance ? [d.entrance] : [])];
  const out = all.map((part) => ({ part, host: hostAt(part.z0).shape }));
  // A pier spans several identical floors; its host is any one of them.
  for (const part of d.piers) out.push({ part, host: hostAt(part.z0).shape });
  return out;
}
