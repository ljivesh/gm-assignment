// Geometry builders for the 3D scene. Local metres (x east, y north) map to three.js as (x, height, -y).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { pointInRing, ringArea, type Pt, type Ring, type Shape } from "../core/geom";
import type { SiteBuilding, SiteRoad } from "./site";
import { boxCorners, roofFor } from "./roofs";
import { nearestRoad } from "./street";
import { THEME } from "./theme";

const v2 = (r: Ring) => r.map((p) => new THREE.Vector2(p.x, p.y));

/** Clipper-style rings (outer rings one winding, holes the other) as three.js shapes with holes attached. */
function toShapes(shape: Shape): THREE.Shape[] {
  const rings = shape.filter((r) => r.length >= 3);
  if (!rings.length) return [];
  const areas = rings.map(ringArea);
  const outerSign = Math.sign(areas.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0)) || 1;
  const outers: { ring: Ring; s: THREE.Shape }[] = [];
  rings.forEach((r, i) => { if (Math.sign(areas[i]) === outerSign) outers.push({ ring: r, s: new THREE.Shape(v2(r)) }); });
  rings.forEach((r, i) => {
    if (Math.sign(areas[i]) === outerSign) return;
    // A hole belongs to the smallest outline round it: a thin rim round a courtyard has an outline inside an outline.
    const host = outers.filter((o) => pointInRing(r[0], o.ring)).sort((p, q) => Math.abs(ringArea(p.ring)) - Math.abs(ringArea(q.ring)))[0];
    if (host) host.s.holes.push(new THREE.Path(v2(r)));
  });
  return outers.map((o) => o.s);
}

/** A vertical prism over a shape, from height z0 to z1. */
export function prism(shape: Shape, z0: number, z1: number): THREE.BufferGeometry | null {
  const shapes = toShapes(shape);
  if (!shapes.length || z1 <= z0) return null;
  const g = new THREE.ExtrudeGeometry(shapes, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, z0, 0);
  return g;
}

export function mergePrisms(parts: { shape: Shape; z0: number; z1: number }[]): THREE.BufferGeometry | null {
  const gs = parts.map((p) => prism(p.shape, p.z0, p.z1)).filter((g): g is THREE.BufferGeometry => !!g);
  if (!gs.length) return null;
  const merged = mergeGeometries(gs, false);
  gs.forEach((g) => g.dispose());
  return merged;
}

/** Side walls of a stack of slices plus one cap on the top slice: a see-through shell with no hidden inner faces. */
export function shell(parts: { shape: Shape; z0: number; z1: number }[]): THREE.BufferGeometry | null {
  if (!parts.length) return null;
  const pos: number[] = [];
  for (const { shape, z0, z1 } of parts) for (const r of shape) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    pos.push(a.x, z0, -a.y, b.x, z0, -b.y, b.x, z1, -b.y, a.x, z0, -a.y, b.x, z1, -b.y, a.x, z1, -a.y);
  }
  const walls = new THREE.BufferGeometry();
  walls.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const top = parts[parts.length - 1];
  const cap = flatShape(top.shape, top.z1)?.toNonIndexed();
  if (!cap) return walls;
  cap.deleteAttribute("normal"); cap.deleteAttribute("uv");
  const merged = mergeGeometries([walls, cap], false);
  walls.dispose(); cap.dispose();
  return merged;
}

/** Outline loops of shapes at given heights, as line segments. */
export function outlines(parts: { shape: Shape; z: number }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const { shape, z } of parts) for (const r of shape) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    pos.push(a.x, z, -a.y, b.x, z, -b.y);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Vertical corner lines of a prism stack, so the mass reads clearly. */
export function flatShape(shape: Shape, y: number): THREE.BufferGeometry | null {
  const shapes = toShapes(shape);
  if (!shapes.length) return null;
  const g = new THREE.ShapeGeometry(shapes);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

/**
 * Outside walls of a set of floors, with texture coordinates: across, one unit per bay (each wall gets a whole
 * number of bays); up, one unit per floor.
 */
export function facadeWalls(floors: { shape: Shape; z0: number; z1: number }[], bay: number): THREE.BufferGeometry | null {
  const pos: number[] = [], uv: number[] = [];
  for (const { shape, z0, z1 } of floors) for (const r of shape) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.01) continue;
    const u = Math.max(1, Math.round(len / bay));
    pos.push(a.x, z0, -a.y, b.x, z0, -b.y, b.x, z1, -b.y, a.x, z0, -a.y, b.x, z1, -b.y, a.x, z1, -a.y);
    uv.push(0, 0, u, 0, u, 1, 0, 0, u, 1, 0, 1);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Flat caps on every floor that has open sky above some of it: the roof and each step-back terrace. */
export function roofCaps(floors: { shape: Shape; z1: number }[]): THREE.BufferGeometry | null {
  const gs: THREE.BufferGeometry[] = [];
  floors.forEach((f, i) => {
    if (i < floors.length - 1 && floors[i + 1].shape === f.shape) return;
    const g = flatShape(f.shape, f.z1);
    if (g) gs.push(g);
  });
  if (!gs.length) return null;
  const merged = mergeGeometries(gs, false);
  gs.forEach((g) => g.dispose());
  return merged;
}

const WALLS = THEME.scene.neighbours.map((c) => new THREE.Color(c));
const ROOF = new THREE.Color(THEME.scene.roof), WHITE = new THREE.Color("#ffffff");
/** A building keeps the same colour every time: it is picked from where the building stands. */
const wallOf = (b: SiteBuilding) => WALLS[Math.abs(Math.round(b.cx * 3.1 + b.cy * 7.3)) % WALLS.length];

const TILES = THEME.scene.tiles.map((c) => new THREE.Color(c));
const CLUTTER = { core: new THREE.Color(THEME.scene.roofCore), tank: new THREE.Color(THEME.scene.roofTank), unit: new THREE.Color(THEME.scene.roofUnit) };

/**
 * All surrounding buildings as two meshes: walls, with texture coordinates for a window grid, and roofs.
 * Footprints and heights are the mapped ones. On top of that, small houses get a hipped roof within their height,
 * flat roofs sit a little below the wall top so the wall reads as a parapet, and carry a stair core, tanks and
 * air-conditioning units; towers end in a plant enclosure. Buildings whose height is a guess are drawn paler.
 */
export function buildingsGeometry(list: SiteBuilding[], bay: number, storey = 3.5): { walls: THREE.BufferGeometry; roofs: THREE.BufferGeometry } {
  const wall = { pos: [] as number[], col: [] as number[], uv: [] as number[] };
  const roof = { pos: [] as number[], col: [] as number[] };
  const tri = (c: THREE.Color, ...v: number[]) => { roof.pos.push(...v); for (let k = 0; k < v.length / 3; k++) roof.col.push(c.r, c.g, c.b); };
  const quad = (c: THREE.Color, a: Pt, b: Pt, z0: number, z1: number) => tri(c, a.x, z0, -a.y, b.x, z0, -b.y, b.x, z1, -b.y, a.x, z0, -a.y, b.x, z1, -b.y, a.x, z1, -a.y);
  const cap = (c: THREE.Color, r: Ring, z: number) => { for (const t of THREE.ShapeUtils.triangulateShape(v2(r), [])) for (const k of t) tri(c, r[k].x, z, -r[k].y); };
  for (const b of list) {
    // A guessed height is shown by a paler building, whatever its colour.
    const r = b.ring, h = b.h, pale = (c: THREE.Color, f = 0.6) => (b.guessed ? c.clone().lerp(WHITE, f) : c);
    const c = pale(wallOf(b)), base = c.clone().multiplyScalar(0.86), top = pale(wallOf(b).clone().lerp(ROOF, 0.55), 0.45);
    const plan = roofFor(r, h);
    const wallTop = plan.kind === "pitched" ? plan.eave : h;
    if (plan.kind === "pitched") {
      const tile = pale(TILES[plan.tile % TILES.length], 0.4), [ra, rb] = plan.ridge;
      const onRidge = (p: Pt): Pt => {
        const dx = rb.x - ra.x, dy = rb.y - ra.y, l2 = dx * dx + dy * dy;
        const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((p.x - ra.x) * dx + (p.y - ra.y) * dy) / l2));
        return { x: ra.x + dx * t, y: ra.y + dy * t };
      };
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[(i + 1) % r.length], rp = onRidge(p), rq = onRidge(q);
        tri(tile, p.x, plan.eave, -p.y, q.x, plan.eave, -q.y, rq.x, plan.top, -rq.y);
        if (Math.hypot(rp.x - rq.x, rp.y - rq.y) > 0.01) tri(tile, p.x, plan.eave, -p.y, rq.x, plan.top, -rq.y, rp.x, plan.top, -rp.y);
      }
    } else {
      cap(top, r, plan.deck);
      for (const box of plan.boxes) {
        const k = boxCorners(box), cc = pale(CLUTTER[box.kind], 0.35);
        for (let i = 0; i < 4; i++) quad(cc, k[i], k[(i + 1) % 4], plan.deck, plan.deck + box.h);
        cap(cc, k, plan.deck + box.h);
      }
      if (plan.crown) {
        const cc = c.clone().multiplyScalar(0.9), cr = plan.crown;
        for (let i = 0; i < cr.length; i++) quad(cc, cr[i], cr[(i + 1) % cr.length], plan.deck, h + 2.6);
        cap(top, cr, h + 2.6);
      }
    }
    // The ground floor is a shade darker than the floors above, so a street of buildings has a base to it.
    const g = wallTop > storey * 1.6 ? storey : 0;
    const v = Math.max(1, Math.round(wallTop / storey));
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      const u = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / bay));
      const band = (z0: number, z1: number, v0: number, v1: number, cc: THREE.Color) => {
        wall.pos.push(p.x, z0, -p.y, q.x, z0, -q.y, q.x, z1, -q.y, p.x, z0, -p.y, q.x, z1, -q.y, p.x, z1, -p.y);
        wall.uv.push(0, v0, u, v0, u, v1, 0, v0, u, v1, 0, v1);
        for (let k = 0; k < 6; k++) wall.col.push(cc.r, cc.g, cc.b);
      };
      if (g) { band(0, g, 0, 1, base); band(g, wallTop, 1, v, c); } else band(0, wallTop, 0, v, c);
    }
  }
  const make = (m: { pos: number[]; col: number[]; uv?: number[] }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(m.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(m.col, 3));
    if (m.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(m.uv, 2));
    g.computeVertexNormals();
    return g;
  };
  return { walls: make(wall), roofs: make(roof) };
}

/** Dashed centre lines for roads at least `minWidth` wide. */
export function roadMarkings(roads: SiteRoad[], y: number, minWidth = 6): THREE.BufferGeometry {
  const pos: number[] = [];
  const DASH = 3, GAP = 5, HALF = 0.09;
  for (const r of roads) {
    if (r.w < minWidth) continue;
    let phase = 0;
    for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i], b = r.line[i + 1];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 0.05) continue;
      const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, nx = -uy * HALF, ny = ux * HALF;
      let t = -phase;
      for (; t < l; t += DASH + GAP) {
        const t0 = Math.max(t, 0), t1 = Math.min(t + DASH, l);
        if (t1 <= t0) continue;
        const p = (d: number, s: number) => [a.x + ux * d + nx * s, y, -(a.y + uy * d + ny * s)];
        pos.push(...p(t0, 1), ...p(t0, -1), ...p(t1, -1), ...p(t0, 1), ...p(t1, -1), ...p(t1, 1));
      }
      phase = (phase + l) % (DASH + GAP);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Roads as flat ribbons of their real (or estimated) width. */
export function roadsGeometry(roads: SiteRoad[], y: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const r of roads) {
    const hw = r.w / 2;
    for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i], b = r.line[i + 1];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 0.05) continue;
      const nx = (-(b.y - a.y) / l) * hw, ny = ((b.x - a.x) / l) * hw;
      const p = (q: Pt, s: number) => [q.x + nx * s, y, -(q.y + ny * s)];
      pos.push(...p(a, 1), ...p(a, -1), ...p(b, -1), ...p(a, 1), ...p(b, -1), ...p(b, 1));
    }
    // Round the joints so bends do not show gaps.
    for (let i = 1; i < r.line.length - 1; i++) {
      const c = r.line[i];
      for (let k = 0; k < 8; k++) {
        const t0 = (k / 8) * Math.PI * 2, t1 = ((k + 1) / 8) * Math.PI * 2;
        pos.push(c.x, y, -c.y, c.x + Math.cos(t1) * hw, y, -(c.y + Math.sin(t1) * hw), c.x + Math.cos(t0) * hw, y, -(c.y + Math.sin(t0) * hw));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Elevated roads as a bridge: a deck with thickness and parapets, on piers, coming down to the ground as a ramp
 * where the mapped bridge ends on a ground road. The map gives the line and that it is a bridge; the deck height,
 * ramp length and piers are illustration.
 */
export function flyoverGeometry(roads: SiteRoad[], ground: SiteRoad[], H: number): { structure: THREE.BufferGeometry; surface: THREE.BufferGeometry; marks: THREE.BufferGeometry } {
  const pos: number[] = [], top: number[] = [], paint: number[] = [];
  const tri = (out: number[], a: number[], b: number[], c: number[], d: number[]) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  const T = 1.3, PARAPET = 1, RAMP = 80, STEP = 8, PIER = 30;
  const key = (p: Pt) => `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
  const onGround = new Set<string>();
  for (const r of ground) for (const q of r.line) onGround.add(key(q));
  const onBridge = new Map<string, number>();
  for (const r of roads) for (const k of new Set(r.line.map(key))) onBridge.set(k, (onBridge.get(k) ?? 0) + 1);
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const r of roads) {
    // Short steps along the line, so a ramp slopes and a bend stays smooth.
    const pts: Pt[] = [];
    for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i], b = r.line[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP));
      for (let k = i ? 1 : 0; k <= n; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    }
    if (pts.length < 2) continue;
    const dist = [0];
    for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const L = dist[dist.length - 1];
    if (L < 0.5) continue;
    const lands = (q: Pt) => onGround.has(key(q)) && (onBridge.get(key(q)) ?? 0) <= 1;
    const down0 = lands(r.line[0]), down1 = lands(r.line[r.line.length - 1]);
    const ramp = Math.min(RAMP, down0 && down1 ? L / 2 : L);
    const ease = (t: number) => t * t * (3 - 2 * t);
    // A short bridge with both ends on the ground (over a canal) barely rises; only a long one reaches full height.
    const peak = down0 || down1 ? Math.min(H, ramp * 0.12) : H;
    const height = (d: number) => peak * Math.min(down0 ? ease(Math.min(1, d / ramp)) : 1, down1 ? ease(Math.min(1, (L - d) / ramp)) : 1);
    const hw = r.w / 2;
    const left: number[][] = [], right: number[][] = [], hs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
      left.push([pts[i].x + nx * hw, pts[i].y + ny * hw]);
      right.push([pts[i].x - nx * hw, pts[i].y - ny * hw]);
      hs.push(height(dist[i]));
    }
    const at = (q: number[], y: number) => [q[0], y, -q[1]];
    // Under 2.5 m there is no room beneath: the ramp is solid down to the ground.
    const under = (h: number) => (h - T < 2.5 ? 0 : h - T);
    for (let i = 0; i < pts.length - 1; i++) {
      const j = i + 1, hi = hs[i] + 0.06, hj = hs[j] + 0.06;
      tri(top, at(left[i], hi), at(right[i], hi), at(right[j], hj), at(left[j], hj));
      // Paint: a solid line inside each parapet and a dashed centre line, as on the roads below.
      const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const strip = (t0: number, t1: number, k0: number, k1: number) => {
        const p = (k: number, t: number) => at(mix(mix(left[i], left[j], k), mix(right[i], right[j], k), t), hi + (hj - hi) * k + 0.05);
        tri(paint, p(k0, t0), p(k0, t1), p(k1, t1), p(k1, t0));
      };
      const e = 0.6 / r.w, lw = 0.14 / r.w, len = dist[j] - dist[i] || 1;
      strip(e, e + lw, 0, 1); strip(1 - e - lw, 1 - e, 0, 1);
      strip(0.5 - lw / 2, 0.5 + lw / 2, 0, Math.min(1, 3 / len));
      if (under(hi) > 0 || under(hj) > 0) quad(at(left[i], under(hi)), at(right[i], under(hi)), at(right[j], under(hj)), at(left[j], under(hj)));
      for (const side of [left, right]) quad(at(side[i], under(hi)), at(side[j], under(hj)), at(side[j], hj + PARAPET), at(side[i], hi + PARAPET));
    }
    for (const i of [0, pts.length - 1]) if (hs[i] > 0.5) quad(at(left[i], under(hs[i])), at(right[i], under(hs[i])), at(right[i], hs[i]), at(left[i], hs[i]));
    // Piers under the open part of the deck.
    for (let d = PIER / 2; d < L; d += PIER) {
      const h = height(d);
      if (under(h) <= 0) continue;
      let i = 1;
      while (i < pts.length - 1 && dist[i] < d) i++;
      const t = (d - dist[i - 1]) / (dist[i] - dist[i - 1] || 1);
      const cx = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, cy = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) || 1;
      const ux = (pts[i].x - pts[i - 1].x) / l, uy = (pts[i].y - pts[i - 1].y) / l;
      const a = 0.9, b = Math.min(hw * 0.45, 2.2), top = under(h);
      const c = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([f, g]) => [cx + ux * f - uy * g, cy + uy * f + ux * g]);
      for (let k = 0; k < 4; k++) quad(at(c[k], 0), at(c[(k + 1) % 4], 0), at(c[(k + 1) % 4], top), at(c[k], top));
    }
  }
  const geo = (a: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
    g.computeVertexNormals();
    return g;
  };
  return { structure: geo(pos), surface: geo(top), marks: geo(paint) };
}

/** Zebra crossings: white stripes laid across the full width of the road nearest each crossing point. */
export function zebraGeometry(crossings: Pt[], roads: SiteRoad[], y: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const STRIPE = 0.5, DEPTH = 3;
  for (const c of crossings) {
    const hit = nearestRoad(c, roads, 5);
    if (!hit || hit.road.w < 4) continue;
    const { ux, uy } = hit, nx = -uy, ny = ux, half = hit.road.w / 2 - 0.3;
    for (let k = -half; k + STRIPE <= half; k += STRIPE * 2) {
      const p = (along: number, across: number) => [c.x + ux * along + nx * across, y, -(c.y + uy * along + ny * across)];
      pos.push(...p(-DEPTH / 2, k), ...p(DEPTH / 2, k), ...p(DEPTH / 2, k + STRIPE), ...p(-DEPTH / 2, k), ...p(DEPTH / 2, k + STRIPE), ...p(-DEPTH / 2, k + STRIPE));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
