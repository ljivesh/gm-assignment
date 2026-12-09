// Street life: where vehicles drive, people walk and signal poles stand, worked out from the baked roads.
// Plain logic, no three.js. Illustrative: the roads and signal positions are real, the traffic is not.
import { distPtSeg, type Pt } from "../core/geom";
import type { SiteRoad } from "./site";

export type Lane = {
  line: Pt[]; cum: number[]; length: number;
  /** Sideways shift from the road's centre line, to the left of travel (Thailand drives on the left). */
  offset: number; speed: number; width: number;
  /** Where a vehicle's nose must wait on red, as a distance along the lane. */
  stops: { s: number; axis: 0 | 1 }[];
  /** Lanes that begin where this one ends, its own way back left out. */
  next: number[];
};
export type VehicleKind = "car" | "truck" | "bike";
export type Vehicle = { lane: number; s: number; kind: VehicleKind; len: number; tint: number; hops: number };
export type Walker = { lane: number; s0: number; speed: number; tint: number };
export type Pole = { x: number; y: number; axis: 0 | 1; ux: number; uy: number };
export type Street = { lanes: Lane[]; vehicles: Vehicle[]; order: number[][]; entries: number[]; paths: Lane[]; walkers: Walker[]; poles: Pole[] };

export const VEHICLE: Record<VehicleKind, { len: number; width: number; height: number }> = {
  car: { len: 4.3, width: 1.8, height: 0.8 },
  truck: { len: 6.4, width: 2.3, height: 2.6 },
  bike: { len: 1.9, width: 0.55, height: 0.95 },
};
const SPEED: Record<string, number> = { motorway: 11, trunk: 11, primary: 10, secondary: 9, tertiary: 8, residential: 5, living_street: 4, unclassified: 6 };
const GAP = 2.5, STOP_BACK = 6, MAX_VEHICLES = 70, MAX_WALKERS = 80;

/** A repeatable number from 0 to 1 for a pair of integers. */
export const rnd = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The stretches of a line that lie within `r` of `c`, cut exactly where the line crosses that circle. */
export function runsWithin(line: Pt[], c: Pt, r: number): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  const close = () => { if (cur.length > 1) out.push(cur); cur = []; };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, fx = a.x - c.x, fy = a.y - c.y;
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, disc = B * B - 4 * A * C;
    if (A < 1e-9 || disc <= 0) { close(); continue; }
    const q = Math.sqrt(disc), t0 = Math.max(0, (-B - q) / (2 * A)), t1 = Math.min(1, (-B + q) / (2 * A));
    if (t1 - t0 < 1e-6) { close(); continue; }
    const p = (t: number) => (t <= 0 ? a : t >= 1 ? b : { x: a.x + dx * t, y: a.y + dy * t });
    if (t0 > 0 || !cur.length) { close(); cur.push(p(t0)); }
    cur.push(p(t1));
    if (t1 < 1) close();
  }
  close();
  return out;
}

export function makeLane(line: Pt[], offset: number, speed: number, width: number): Lane {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  return { line, cum, length: cum[cum.length - 1], offset, speed, width, stops: [], next: [] };
}

/** Position and heading a distance `s` along a lane, shifted to its side of the road. */
export function at(lane: Lane, s: number): { x: number; y: number; ux: number; uy: number } {
  const t = Math.max(0, Math.min(lane.length, s));
  let i = 1;
  while (i < lane.cum.length - 1 && lane.cum[i] < t) i++;
  const a = lane.line[i - 1], b = lane.line[i], l = lane.cum[i] - lane.cum[i - 1] || 1;
  const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, f = t - lane.cum[i - 1];
  // Left of travel is the direction turned a quarter turn anticlockwise.
  return { x: a.x + ux * f - uy * lane.offset, y: a.y + uy * f + ux * lane.offset, ux, uy };
}

/** Distance along the lane's centre line of the point nearest to `p`, and how far away that point is. */
export function project(lane: Lane, p: Pt): { s: number; d: number } {
  let best = { s: 0, d: Infinity };
  for (let i = 1; i < lane.line.length; i++) {
    const a = lane.line[i - 1], b = lane.line[i], l = lane.cum[i] - lane.cum[i - 1];
    if (l < 0.01) continue;
    const f = Math.max(0, Math.min(l, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l));
    const d = Math.hypot(a.x + ((b.x - a.x) * f) / l - p.x, a.y + ((b.y - a.y) * f) / l - p.y);
    if (d < best.d) best = { s: lane.cum[i - 1] + f, d };
  }
  return best;
}

/** Nearest ground road to a point: the road, the unit direction of its nearest segment, and the distance. */
export function nearestRoad(p: Pt, roads: SiteRoad[], maxD: number): { road: SiteRoad; ux: number; uy: number; d: number } | null {
  let best: { road: SiteRoad; ux: number; uy: number; d: number } | null = null;
  for (const r of roads) {
    if (r.elevated) continue;
    for (let i = 1; i < r.line.length; i++) {
      const a = r.line[i - 1], b = r.line[i];
      if (Math.min(a.x, b.x) - maxD > p.x || Math.max(a.x, b.x) + maxD < p.x || Math.min(a.y, b.y) - maxD > p.y || Math.max(a.y, b.y) + maxD < p.y) continue;
      const d = distPtSeg(p, a, b), l = Math.hypot(b.x - a.x, b.y - a.y);
      // Ties go to the wider road: a signal at a junction belongs to the main road.
      if (l > 0.05 && d <= maxD && (!best || d < best.d - 0.05 || (Math.abs(d - best.d) <= 0.05 && r.w > best.road.w))) best = { road: r, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l, d };
    }
  }
  return best;
}

/** Roads running more east–west are axis 0, more north–south axis 1. Crossing roads get opposite phases. */
export const axisOf = (ux: number, uy: number): 0 | 1 => (Math.abs(ux) >= Math.abs(uy) ? 0 : 1);

export const CYCLE = 28;
export type Lamp = "green" | "amber" | "red";
/** Every signal runs the same clock: each axis gets 11 s of green and 2 s of amber, with 1 s all-red between. */
export function signalState(axis: 0 | 1, t: number): Lamp {
  const u = (((t + (axis ? CYCLE / 2 : 0)) % CYCLE) + CYCLE) % CYCLE;
  return u < 11 ? "green" : u < 13 ? "amber" : "red";
}

const key = (p: Pt) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;

export function buildStreet(roads: SiteRoad[], signals: Pt[], centre: Pt, radius = 320): Street {
  const ground = roads.filter((r) => !r.elevated);
  const lanes: Lane[] = [];
  // Two lanes per stretch of road, one each way, kept as neighbours (2k and 2k + 1) so a lane knows its way back.
  for (const r of ground) {
    if (r.kind === "service" || r.w < 4) continue;
    for (const run of runsWithin(r.line, centre, radius)) {
      const speed = SPEED[r.kind] ?? 6, off = Math.max(1, r.w / 4);
      const fwd = makeLane(run, off, speed, r.w);
      if (fwd.length < 12) continue;
      lanes.push(fwd, makeLane([...run].reverse(), off, speed, r.w));
    }
  }
  const starts = new Map<string, number[]>();
  lanes.forEach((l, i) => { const k = key(l.line[0]); starts.set(k, [...(starts.get(k) ?? []), i]); });
  const fed = new Set<number>();
  lanes.forEach((l, i) => {
    l.next = (starts.get(key(l.line[l.line.length - 1])) ?? []).filter((j) => j !== (i ^ 1));
    l.next.forEach((j) => fed.add(j));
    for (const p of signals) {
      const hit = project(l, p);
      if (hit.d > 4 || hit.s < STOP_BACK + 2) continue;
      const h = at(l, hit.s);
      l.stops.push({ s: hit.s - STOP_BACK, axis: axisOf(h.ux, h.uy) });
    }
  });
  // Lanes nothing feeds are where traffic comes in from outside the view.
  const entries = lanes.map((_, i) => i).filter((i) => !fed.has(i));

  const wanted: Vehicle[] = [];
  lanes.forEach((l, i) => {
    const n = Math.floor(l.length / (l.width >= 12 ? 38 : 80) + rnd(i, 3) * 0.9);
    for (let j = 0; j < n; j++) {
      const pick = rnd(i * 31 + j, 7);
      const kind: VehicleKind = l.width >= 10 && pick < 0.1 ? "truck" : pick < 0.3 ? "bike" : "car";
      wanted.push({ lane: i, s: ((j + 0.15 + 0.7 * rnd(i, j)) / n) * l.length, kind, len: VEHICLE[kind].len, tint: Math.floor(rnd(j, i * 17 + 5) * 1000), hops: 0 });
    }
  });
  const stride = Math.max(1, Math.ceil(wanted.length / MAX_VEHICLES));
  const vehicles = wanted.filter((_, i) => i % stride === 0);
  const order: number[][] = lanes.map(() => []);
  vehicles.forEach((v, i) => order[v.lane].push(i));
  order.forEach((ids) => ids.sort((a, b) => vehicles[a].s - vehicles[b].s));

  // People keep to the pavement (drawn 1.8 m wide beside each road) of the smaller roads, each on their own stretch, turning back at its ends.
  const paths: Lane[] = [];
  const walkers: Walker[] = [];
  for (const r of ground) {
    if (r.w > 16) continue;
    for (const run of runsWithin(r.line, centre, Math.min(radius, 230))) {
      for (const side of [1, -1]) {
        const p = makeLane(run, side * (r.w / 2 + 0.9), 0, r.w);
        if (p.length < 25) continue;
        const idx = paths.push(p) - 1, n = Math.floor(p.length / 60 + rnd(idx, 11));
        for (let j = 0; j < n; j++) walkers.push({ lane: idx, s0: rnd(idx, j + 20) * 2 * p.length, speed: (rnd(j, idx) < 0.5 ? 1 : -1) * (1.05 + 0.4 * rnd(idx + 9, j)), tint: Math.floor(rnd(j + 3, idx) * 1000) });
      }
    }
  }
  const wStride = Math.max(1, Math.ceil(walkers.length / MAX_WALKERS));

  const poles: Pole[] = [];
  for (const p of signals) {
    if (Math.hypot(p.x - centre.x, p.y - centre.y) > radius + 240) continue; // poles show as far as the buildings do
    const hit = nearestRoad(p, ground, 6);
    if (!hit) continue;
    const k = hit.road.w / 2 + 0.9;
    poles.push({ x: p.x - hit.uy * k, y: p.y + hit.ux * k, axis: axisOf(hit.ux, hit.uy), ux: hit.ux, uy: hit.uy });
  }
  return { lanes, vehicles, order, entries, paths, walkers: walkers.filter((_, i) => i % wStride === 0), poles };
}

/** Where a walker is at time `t`: back and forth along their stretch of kerb. */
export function walkerAt(street: Street, w: Walker, t: number): { x: number; y: number; ux: number; uy: number } {
  const p = street.paths[w.lane], L = p.length;
  const u = (((w.s0 + w.speed * t) % (2 * L)) + 2 * L) % (2 * L);
  const back = u > L, h = at(p, back ? 2 * L - u : u);
  return back === w.speed > 0 ? { ...h, ux: -h.ux, uy: -h.uy } : h;
}

/** Move every vehicle on by `dt` seconds at clock time `t`. Each waits at a red or amber signal and behind the vehicle ahead. */
export function step(street: Street, dt: number, t: number): void {
  const { lanes, vehicles, order, entries } = street;
  // Vehicles changing lane join their new one after the pass, so no list is reshuffled while it is being walked.
  const moved: [number, number][] = [];
  for (let li = 0; li < lanes.length; li++) {
    const lane = lanes[li], ids = order[li];
    // Front of the lane first, so each vehicle sees where the one ahead has already got to.
    for (let k = ids.length - 1; k >= 0; k--) {
      const v = vehicles[ids[k]];
      let go = lane.speed * dt;
      if (k < ids.length - 1) {
        const lead = vehicles[ids[k + 1]];
        go = Math.min(go, Math.max(0, lead.s - v.s - (lead.len + v.len) / 2 - GAP));
      }
      for (const stop of lane.stops) {
        const d = stop.s - (v.s + v.len / 2);
        if (d >= -0.3 && signalState(stop.axis, t) !== "green") go = Math.min(go, Math.max(0, d));
      }
      if (v.s + go < lane.length) { v.s += go; continue; }
      // End of the lane: turn into a road that leads on, or leave the view and come back in at an edge.
      const wide = lane.next.filter((j) => lanes[j].width >= 10);
      const pool = v.kind === "truck" && wide.length ? wide : lane.next.length ? lane.next : entries.length ? entries : [li];
      const to = pool[Math.floor(rnd(ids[k], v.hops) * pool.length) % pool.length];
      const first = order[to].length ? vehicles[order[to][0]] : null;
      if (to !== li && first && first.s < (first.len + v.len) / 2 + GAP) { v.s = lane.length - 0.01; continue; }
      const id = ids[k];
      ids.splice(k, 1);
      v.lane = to; v.s = 0; v.hops++;
      moved.push([to, id]);
    }
  }
  for (const [to, id] of moved) order[to].unshift(id);
}
