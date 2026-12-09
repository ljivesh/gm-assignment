// Planar geometry in metres. Polygon booleans and offsets go through Clipper2 on a 0.1 mm integer grid.
import {
  areaPaths,
  difference,
  EndType,
  FillRule,
  inflatePaths,
  intersect,
  JoinType,
  union,
  type Paths64,
} from "clipper2-ts";

export type Pt = { x: number; y: number };
export type Ring = Pt[];
/** One or more rings. Outer rings and holes are told apart by winding, as Clipper returns them. */
export type Shape = Ring[];
export type LngLat = [number, number];

const S = 10000; // tenths of a millimetre: fine enough that a plate sized to a target area lands within 0.01 m2 of it
/** Arc approximation error for round offsets, in metres. Strips are padded by the same amount so they never fall short. */
export const ARC_TOL = 0.002;

const toC = (s: Shape): Paths64 => s.map((r) => r.map((p) => ({ x: Math.round(p.x * S), y: Math.round(p.y * S) })));
const fromC = (p: Paths64): Shape => p.map((r) => r.map((q) => ({ x: q.x / S, y: q.y / S })));

export const shapeArea = (s: Shape): number => Math.abs(areaPaths(toC(s))) / (S * S);
export const ringArea = (r: Ring): number => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
};

/** Give a ring positive (counter-clockwise) winding, so unions of rings never cancel out. */
export const orient = (r: Ring): Ring => (ringArea(r) < 0 ? [...r].reverse() : r);

export const subtract = (a: Shape, b: Shape): Shape =>
  a.length === 0 ? [] : b.length === 0 ? a : fromC(difference(toC(a), toC(b), FillRule.NonZero));
export const intersectShapes = (a: Shape, b: Shape): Shape =>
  a.length === 0 || b.length === 0 ? [] : fromC(intersect(toC(a), toC(b), FillRule.NonZero));
export const unionShapes = (a: Shape): Shape => (a.length === 0 ? [] : fromC(union(toC(a), FillRule.NonZero)));

/** All points within d of the segment a-b (a capsule). Padded so the result is never smaller than the true capsule. */
export function stripNear(a: Pt, b: Pt, d: number): Shape {
  if (d <= 0) return [];
  return fromC(inflatePaths(toC([[a, b]]), (d + ARC_TOL) * S, JoinType.Round, EndType.Round, 2, ARC_TOL * S)).map(orient);
}

/** All points within perpendicular distance d of the infinite line through a-b. */
export function bandAlong(a: Pt, b: Pt, d: number, reach = 2000): Shape {
  if (d <= 0) return [];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6) return [];
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  const nx = -uy, ny = ux;
  const p0 = { x: a.x - ux * reach, y: a.y - uy * reach };
  const p1 = { x: b.x + ux * reach, y: b.y + uy * reach };
  const w = d + ARC_TOL;
  return [orient([
    { x: p0.x + nx * w, y: p0.y + ny * w },
    { x: p1.x + nx * w, y: p1.y + ny * w },
    { x: p1.x - nx * w, y: p1.y - ny * w },
    { x: p0.x - nx * w, y: p0.y - ny * w },
  ])];
}

/** Shrink a shape inwards by d. Used to size designs, not to enforce a rule, so its arcs can be coarse: the result always lies inside s. */
export function inset(s: Shape, d: number): Shape {
  if (d <= 0 || s.length === 0) return s;
  return fromC(inflatePaths(toC(s), -d * S, JoinType.Round, EndType.Polygon, 2, 0.03 * S));
}

/** The largest outer ring of a shape, as its own shape (holes dropped). Empty if there is none. */
export function largestPiece(s: Shape): Shape {
  let best: Ring | null = null, bestA = 0;
  for (const r of s) {
    const a = Math.abs(ringArea(r));
    if (a > bestA) { bestA = a; best = r; }
  }
  return best ? [best] : [];
}

/** Shrink a shape inwards until its area is at most target. Returns the shape unchanged if it already fits. */
export function shrinkToArea(s: Shape, target: number): Shape {
  const area = shapeArea(s);
  if (area <= target) return s;
  if (target <= 0) return [];
  // First guess: the area to lose spread along the perimeter. Then bracket and bisect down to the grid.
  const perimeter = s.reduce((sum, r) => sum + r.reduce((t, p, i) => t + Math.hypot(r[(i + 1) % r.length].x - p.x, r[(i + 1) % r.length].y - p.y), 0), 0);
  let lo = 0, hi = Math.max((area - target) / Math.max(perimeter, 1), 0.001);
  let best = inset(s, hi), aLo = area, aHi = shapeArea(best);
  while (aHi > target && hi < 2000) { lo = hi; aLo = aHi; hi *= 2; best = inset(s, hi); aHi = shapeArea(best); }
  for (let i = 0; i < 30 && hi - lo > 0.5 / S && target - aHi >= 0.004; i++) {
    // Area falls smoothly as the inset grows, so interpolate; every third step halves the bracket as a safeguard.
    const guess = i % 3 === 2 ? 0.5 : (aLo - target) / Math.max(aLo - aHi, 1e-9);
    const mid = lo + (hi - lo) * Math.min(0.98, Math.max(0.02, guess));
    const t = inset(s, mid);
    const a = shapeArea(t);
    if (a > target) { lo = mid; aLo = a; } else { hi = mid; aHi = a; best = t; }
  }
  return largestPiece(best);
}

/**
 * The largest piece of s that fits in a band `depth` wide. The band runs parallel to a-b, or square to it when that
 * holds clearly more. Returns s itself when it is already shallow enough.
 */
export function slabWithin(s: Shape, a: Pt, b: Pt, depth: number): Shape {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6 || s.length === 0 || depth <= 0) return s;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  const R = 5000, STEPS = 12;
  let best: Shape = [], bestA = 0;
  for (const [dx, dy, bias] of [[ux, uy, 1], [-uy, ux, 1.1]]) {
    const nx = -dy, ny = dx;
    let lo = Infinity, hi = -Infinity;
    for (const r of s) for (const p of r) { const t = p.x * nx + p.y * ny; lo = Math.min(lo, t); hi = Math.max(hi, t); }
    if (hi - lo <= depth) return s;
    for (let i = 0; i <= STEPS; i++) {
      const o = lo + ((hi - lo - depth) * i) / STEPS;
      const at = (t: number, along: number): Pt => ({ x: nx * t + dx * along, y: ny * t + dy * along });
      const piece = largestPiece(intersectShapes(s, [[at(o, -R), at(o, R), at(o + depth, R), at(o + depth, -R)]]));
      const area = shapeArea(piece);
      if (area > bestA * bias) { best = piece; bestA = area; }
    }
  }
  return best;
}

/** s with a courtyard cut out of its middle, leaving a ring `depth` deep. Null when no court at least `minCourt` across fits. */
export function courtyard(s: Shape, depth: number, minCourt = 6): Shape | null {
  const inner = largestPiece(inset(s, depth));
  if (!inner.length || !inset(inner, minCourt / 2).length) return null;
  return subtract(s, inner);
}

/** A courtyard ring no deeper than `depth` and with area at most `target`, made thinner until it fits. Null if it cannot. */
export function courtyardToArea(s: Shape, depth: number, target: number, minDepth = 8): Shape | null {
  const full = courtyard(s, depth);
  if (full && shapeArea(full) <= target) return full;
  let lo = minDepth, hi = depth;
  let best = courtyard(s, lo);
  if (!best || shapeArea(best) > target) return null;
  for (let i = 0; i < 24 && hi - lo > 0.001; i++) {
    const mid = (lo + hi) / 2;
    const t = courtyard(s, mid);
    if (t && shapeArea(t) <= target) { lo = mid; best = t; } else hi = mid;
  }
  return best;
}

export function distPtSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function distPtLine(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy);
  return l === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / l;
}

/** Smallest distance between a shape's outline and the segment a-b. Infinity for an empty shape. */
export function distShapeSeg(s: Shape, a: Pt, b: Pt): number {
  let m = Infinity;
  for (const r of s) {
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      m = Math.min(m, distPtSeg(p, a, b), distPtSeg(a, p, q), distPtSeg(b, p, q));
    }
  }
  return m;
}

const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True if any two non-adjacent edges of the ring cross. */
export function selfIntersects(r: Ring): boolean {
  const n = r.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) return true;
    }
  }
  return false;
}

export function pointInRing(p: Pt, r: Ring): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export const centroid = (r: Ring): Pt => {
  let x = 0, y = 0;
  for (const p of r) { x += p.x; y += p.y; }
  return { x: x / r.length, y: y / r.length };
};

/** Local flat projection around an origin: metres east (x) and north (y). Accurate to centimetres over a city block. */
export function makeProjection(origin: LngLat) {
  const R = 6378137;
  const k = Math.PI / 180;
  const cos0 = Math.cos(origin[1] * k);
  return {
    origin,
    toLocal: ([lng, lat]: LngLat): Pt => ({ x: (lng - origin[0]) * k * R * cos0, y: (lat - origin[1]) * k * R }),
    toLngLat: (p: Pt): LngLat => [origin[0] + p.x / (k * R * cos0), origin[1] + p.y / (k * R)],
  };
}
export type Projection = ReturnType<typeof makeProjection>;
