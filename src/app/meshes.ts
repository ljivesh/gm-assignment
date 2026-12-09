// Geometry builders for the 3D scene. Local metres (x east, y north) map to three.js as (x, height, -y).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { pointInRing, ringArea, type Pt, type Ring, type Shape } from "../core/geom";
import type { SiteBuilding, SiteRoad } from "./site";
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
    const host = outers.find((o) => pointInRing(r[0], o.ring));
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

const KNOWN = new THREE.Color(THEME.scene.building), GUESSED = new THREE.Color(THEME.scene.buildingEstimated);

/** All surrounding buildings as one mesh. Buildings whose height is a guess are drawn paler. */
export function buildingsGeometry(list: SiteBuilding[]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const push = (x: number, h: number, y: number, c: THREE.Color) => { pos.push(x, h, -y); col.push(c.r, c.g, c.b); };
  for (const b of list) {
    const r = b.ring, c = b.guessed ? GUESSED : KNOWN, h = b.h;
    const tris = THREE.ShapeUtils.triangulateShape(v2(r), []);
    for (const t of tris) for (const k of t) push(r[k].x, h, r[k].y, c);
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      push(p.x, 0, p.y, c); push(q.x, 0, q.y, c); push(q.x, h, q.y, c);
      push(p.x, 0, p.y, c); push(q.x, h, q.y, c); push(p.x, h, p.y, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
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
