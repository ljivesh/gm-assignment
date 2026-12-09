// Baked site data: the ย.9 zone outlines, and each block's real buildings, roads, rail stations and green space.
import { centroid, distPtSeg, intersectShapes, orient, pointInRing, shapeArea, unionShapes, type LngLat, type Pt, type Ring, type Shape } from "../core/geom";

export type ZoneBlock = { id: string; subzone: string; origin: LngLat; rings: LngLat[][] };
export type SiteBuilding = { ring: Ring; h: number; guessed: boolean; cx: number; cy: number };
export type SiteRoad = { line: Pt[]; w: number; est: boolean; kind: string; name: string; elevated: boolean };
export type SiteStation = { x: number; y: number; name: string };
/** Mapped open ground. `wooded` marks parks, gardens and woods, which usually carry trees. */
export type SiteGreen = { ring: Ring; kind: "green" | "water" | "pitch"; wooded: boolean };
export type Site = {
  id: string; zone: Ring[]; buildings: SiteBuilding[]; roads: SiteRoad[]; stations: SiteStation[];
  /** Null when the block was baked without green data. */
  green: SiteGreen[] | null; trees: Pt[];
  /** Mapped traffic signals and pedestrian crossings. */
  signals: Pt[]; crossings: Pt[];
  /** Mapped open-air car parks, marketplaces, and construction or cleared sites. */
  paved: { ring: Ring; kind: "parking" | "market" | "works" }[];
  /** Mapped land use: who uses the ground, not what covers it. */
  land: { ring: Ring; kind: "homes" | "business" | "civic" }[];
};

type IndexEntry = { id: string; subzone: string; origin: LngLat };
type ZoneFeature = { properties: { id: string; subzone: string }; geometry: { type: string; coordinates: unknown } };

export async function loadZones(): Promise<{ blocks: ZoneBlock[]; geojson: unknown }> {
  const [geojson, index] = await Promise.all([
    fetch("/data/y9-zones.geojson").then((r) => r.json()),
    fetch("/data/site/index.json").then((r) => r.json() as Promise<IndexEntry[]>),
  ]);
  const origins = new Map(index.map((e) => [e.id, e.origin]));
  const blocks: ZoneBlock[] = (geojson.features as ZoneFeature[]).map((f) => {
    const g = f.geometry;
    const rings = (g.type === "Polygon" ? [(g.coordinates as LngLat[][])[0]] : (g.coordinates as LngLat[][][]).map((p) => p[0]));
    return { id: f.properties.id, subzone: f.properties.subzone, origin: origins.get(f.properties.id) ?? rings[0][0], rings };
  });
  return { blocks, geojson };
}

const inLngLatRing = (p: LngLat, ring: LngLat[]) => pointInRing({ x: p[0], y: p[1] }, ring.map(([x, y]) => ({ x, y })));

/** The ย.9 block that holds every corner of the plot, the block holding only some of them, or neither. */
export function locate(corners: LngLat[], blocks: ZoneBlock[]): { block: ZoneBlock | null; inside: boolean } {
  let partial: ZoneBlock | null = null;
  for (const b of blocks) {
    const hits = corners.filter((c) => b.rings.some((r) => inLngLatRing(c, r))).length;
    if (hits === corners.length && hits > 0) return { block: b, inside: true };
    if (hits > 0 && !partial) partial = b;
  }
  return { block: partial, inside: false };
}

type RawSite = {
  id: string; unit: number; zone: number[][];
  buildings: { p: number[]; h: number; g: number }[];
  roads: { p: number[]; w: number; e: number; k: string; n: string; b: number }[];
  stations: { x: number; y: number; n: string }[];
  green?: { p: number[]; k: number }[];
  trees?: number[];
  signals?: number[];
  crossings?: number[];
  paved?: { p: number[]; k: number }[];
};
const GREEN_KINDS = ["green", "water", "pitch", "green"] as const;
const cache = new Map<string, Promise<Site | null>>();

export function loadSite(id: string): Promise<Site | null> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`/data/site/${id}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<RawSite>) : null))
      .then((raw) => (raw ? decode(raw) : null))
      .catch(() => null);
    cache.set(id, p);
  }
  return p;
}

function decode(raw: RawSite): Site {
  const u = raw.unit;
  const pts = (a: number[]): Pt[] => {
    const out: Pt[] = [];
    for (let i = 0; i < a.length; i += 2) out.push({ x: a[i] * u, y: a[i + 1] * u });
    return out;
  };
  return {
    id: raw.id,
    zone: raw.zone.map(pts),
    buildings: raw.buildings.map((b) => {
      const ring = pts(b.p);
      let cx = 0, cy = 0;
      for (const p of ring) { cx += p.x; cy += p.y; }
      return { ring, h: b.h, guessed: !!b.g, cx: cx / ring.length, cy: cy / ring.length };
    }),
    roads: raw.roads.map((r) => ({ line: pts(r.p), w: r.w, est: !!r.e, kind: r.k, name: r.n, elevated: !!r.b })),
    stations: raw.stations.map((s) => ({ x: s.x, y: s.y, name: s.n })),
    // Orchards arrive with the paved bake (kind 3) but are green ground with trees.
    green: raw.green ? [...raw.green.map((g) => ({ ring: pts(g.p), kind: GREEN_KINDS[g.k] ?? "green", wooded: g.k === 3 })), ...(raw.paved ?? []).filter((g) => g.k === 3).map((g) => ({ ring: pts(g.p), kind: "green" as const, wooded: true }))] : null,
    trees: pts(raw.trees ?? []),
    land: (raw.paved ?? []).filter((g) => g.k > 3).map((g) => ({ ring: pts(g.p), kind: g.k === 4 ? "homes" as const : g.k === 5 ? "business" as const : "civic" as const })),
    signals: pts(raw.signals ?? []),
    crossings: pts(raw.crossings ?? []),
    paved: (raw.paved ?? []).filter((g) => g.k < 3).map((g) => ({ ring: pts(g.p), kind: g.k === 2 ? "works" as const : g.k === 1 ? "market" as const : "parking" as const })),
  };
}

export type RoadMatch = { width: number; name: string; estimated: boolean };

/**
 * The road a plot edge most plausibly fronts: a ground-level road running roughly parallel to the edge,
 * whose carriageway comes within a few metres of it.
 */
export function roadForEdge(a: Pt, b: Pt, site: Site, inside: Pt): RoadMatch | null {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 3) return null;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  // Outward normal: pointing away from the plot's interior.
  let nx = -uy, ny = ux;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if ((inside.x - mid.x) * nx + (inside.y - mid.y) * ny > 0) { nx = -nx; ny = -ny; }
  const samples = [0.2, 0.5, 0.8].map((t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
  let best: RoadMatch | null = null, bestScore = Infinity;
  for (const r of site.roads) {
    // Service lanes and unnamed access ways are usually private; the user can still mark that edge by hand.
    if (r.elevated || r.kind === "service") continue;
    let sum = 0, hits = 0, outward = 0;
    for (const s of samples) {
      let d = Infinity, par = 0, side = 0;
      for (let i = 0; i < r.line.length - 1; i++) {
        const p = r.line[i], q = r.line[i + 1];
        if (Math.min(p.x, q.x) - 40 > s.x || Math.max(p.x, q.x) + 40 < s.x || Math.min(p.y, q.y) - 40 > s.y || Math.max(p.y, q.y) + 40 < s.y) continue;
        const di = distPtSeg(s, p, q);
        if (di < d) {
          d = di;
          const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
          par = Math.abs(((q.x - p.x) * ux + (q.y - p.y) * uy) / l);
          const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
          side = (m.x - s.x) * nx + (m.y - s.y) * ny;
        }
      }
      if (d < r.w / 2 + 9 && par > 0.82) { sum += d; hits++; if (side > -1) outward++; }
    }
    if (hits < 2 || outward < 2) continue;
    const gap = Math.max(0, sum / hits - r.w / 2);
    const score = gap - Math.min(r.w, 30) * 0.05;
    if (score < bestScore) { bestScore = score; best = { width: r.w, name: r.name || labelFor(r.kind), estimated: r.est }; }
  }
  return best;
}

/**
 * Mapped public roads that run through the inside of the plot, by name. A road along an edge does not count: only
 * stretches of at least 8 m that lie inside the plot and clear of its boundary by more than half the road's width.
 */
export function roadsThrough(plot: Ring, site: Site | null): string[] {
  if (!site || plot.length < 3) return [];
  const xs = plot.map((p) => p.x), ys = plot.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const names: string[] = [];
  for (const r of site.roads) {
    if (r.elevated || r.kind === "service") continue;
    let inside = 0;
    for (let i = 0; i < r.line.length - 1 && inside < 8; i++) {
      const p = r.line[i], q = r.line[i + 1];
      if (Math.max(p.x, q.x) < x0 || Math.min(p.x, q.x) > x1 || Math.max(p.y, q.y) < y0 || Math.min(p.y, q.y) > y1) continue;
      const len = Math.hypot(q.x - p.x, q.y - p.y), steps = Math.max(1, Math.ceil(len / 2));
      for (let k = 0; k <= steps; k++) {
        const s = { x: p.x + ((q.x - p.x) * k) / steps, y: p.y + ((q.y - p.y) * k) / steps };
        if (!pointInRing(s, plot)) continue;
        let edge = Infinity;
        for (let e = 0; e < plot.length; e++) edge = Math.min(edge, distPtSeg(s, plot[e], plot[(e + 1) % plot.length]));
        if (edge > r.w / 2 + 2) inside += len / steps;
      }
    }
    const name = r.name || labelFor(r.kind);
    if (inside >= 8 && !names.includes(name)) names.push(name);
  }
  return names;
}

const labelFor = (kind: string) => (kind === "service" ? "Service lane" : kind === "residential" ? "Soi (unnamed)" : "Road (unnamed)");

/** Nearest rail station to the plot outline, and its distance in metres. */
export function nearestStation(plot: Ring, site: Site | null): { name: string; dist: number } | null {
  if (!site || !site.stations.length || plot.length < 2) return null;
  let best: { name: string; dist: number } | null = null;
  for (const s of site.stations) {
    let d = Infinity;
    for (let i = 0; i < plot.length; i++) d = Math.min(d, distPtSeg(s, plot[i], plot[(i + 1) % plot.length]));
    if (pointInRing(s, plot)) d = 0;
    if (!best || d < best.dist) best = { name: s.name, dist: d };
  }
  return best;
}

/**
 * Share of the ground within `radius` metres of the plot that is mapped as park, garden, grass or woodland.
 * Overlapping shapes count once; water and sports pitches are left out. Null when the block has no green data.
 */
export function greenShare(plot: Ring, site: Site | null, radius = 500): { share: number; area: number } | null {
  if (!site || !site.green || plot.length < 3) return null;
  const c = centroid(plot);
  const circle: Shape = [Array.from({ length: 96 }, (_, i) => ({ x: c.x + radius * Math.cos((i / 96) * 2 * Math.PI), y: c.y + radius * Math.sin((i / 96) * 2 * Math.PI) }))];
  const near = site.green.filter((g) => g.kind === "green" && g.ring.some((p) => Math.abs(p.x - c.x) < radius && Math.abs(p.y - c.y) < radius));
  // A corner test alone would miss a park that swallows the whole circle.
  const around = site.green.filter((g) => g.kind === "green" && !near.includes(g) && pointInRing(c, g.ring));
  const green = unionShapes([...near, ...around].map((g) => orient(g.ring)));
  const area = shapeArea(intersectShapes(green, circle));
  return { share: area / shapeArea(circle), area };
}
