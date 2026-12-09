// Plot + road + building type in; rules, allowed space, designs and checklists out. No UI in here.
import {
  distPtLine,
  distShapeSeg,
  intersectShapes,
  largestPiece,
  orient,
  ringArea,
  selfIntersects,
  shapeArea,
  shrinkToArea,
  stripNear,
  bandAlong,
  courtyard,
  courtyardToArea,
  slabWithin,
  subtract,
  unionShapes,
  type Pt,
  type Ring,
  type Shape,
} from "./geom";
import {
  CLAUSE,
  heightLimit,
  HOTEL_M2_PER_ROOM,
  openSpaceShare,
  roadSetback,
  sideSetback,
  TALL_FRONTAGE,
  TALL_HEIGHT,
  TALL_ROAD,
  USES,
  sizeCondition,
  XL_AREA,
  XXL_AREA,
  XXL_ROAD,
  Y9,
  type UseType,
} from "./rules";
import { assumptions, figures, PROFILES, type Figure } from "./programme";

export type EdgeSpec = { road: boolean; width: number; name?: string };

export type Input = {
  /** Plot corners in local metres, in drawing order. Edge i runs from corner i to corner i+1. */
  plot: Ring;
  edges: EdgeSpec[];
  use: UseType;
  /** Floor-to-floor height in metres. */
  floorHeight: number;
  /** Height of the ground floor. Defaults to the floor-to-floor height. */
  groundHeight?: number;
  /** A rail station lies within 500 m. */
  nearStation: boolean;
  /** Which rules shape the displayed allowed space. Designs always obey all of them. */
  show?: { setbacks: boolean; height: boolean };
};

export type Slice = { z0: number; z1: number; shape: Shape; area: number };
export type Floor = { level: number; z0: number; z1: number; shape: Shape; area: number };
export type Status = "pass" | "fail" | "info" | "unchecked";
export type Check = { id: string; label: string; clause: string; value: string; limit: string; status: Status };
export type RuleRow = { id: string; label: string; value: string; detail?: string; clause: string };
export type Tier = "low" | "tall";

export type Design = {
  id: string;
  name: string;
  blurb: string;
  tier: Tier;
  /** The kind of shape, which decides how it is drawn. */
  form: "block" | "court" | "slab" | "tower" | "stepped" | "podium";
  use: UseType;
  floors: Floor[];
  gfa: number;
  footprint: number;
  openArea: number;
  far: number;
  height: number;
  /** Rough yield for the building type. These rest on assumptions, not on the rules. */
  headline: string;
  programme: Figure[];
  checks: Check[];
  passes: boolean;
};

export type Result = {
  ok: boolean;
  problems: string[];
  plotArea: number;
  maxFloorArea: number;
  frontage: number;
  widestRoad: number;
  tall: { ok: boolean; reason: string };
  rules: RuleRow[];
  /** Planning assumptions behind the designs that are not rules. */
  assumptions: string[];
  envelope: { low: Slice[]; tall: Slice[] };
  designs: Design[];
  /** The most floor area any design reaches, against what the zone's ratio allows, and the one thing holding it back. */
  ceiling: Ceiling | null;
};

export type Ceiling = {
  /** Floor area the zone's floor area ratio allows on this plot. */
  allowed: number;
  /** Floor area of the largest design. */
  best: number;
  /** far: nothing holds it back. road, use, size: a rule tied to the road or the building type. shape: setbacks, height and open space. */
  kind: "far" | "road" | "use" | "size" | "shape";
  reason: string;
  /** What would lift the limit, where one input would. */
  unlock?: string;
};

const MIN_PLATE = 40; // m2: below this a floor is not a usable building
const MAX_FLOORS = 90;
const TOWER_FLOORS = 60; // a straight tower or a bar on a podium is not drawn taller than this
const ENVELOPE_TOP = 160; // m: the allowed space is drawn up to here
const TOL = 0.005;

/**
 * Floor areas are counted in tenths of a square metre so the schedule adds up exactly as printed. A plate is rounded
 * to the nearest tenth but never above the limit it was sized to.
 */
/** Rings of one shape turned so the largest runs counter-clockwise, holes staying opposite to it. */
const sameWinding = (s: Shape): Shape => {
  const big = s.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(a) ? ringArea(r) : a), 0);
  return big < 0 ? s.map((r) => [...r].reverse()) : s;
};

const claim = (a: number, cap = Infinity) => Math.min(Math.round(a * 10) / 10, Math.floor(cap * 10 + 1e-6) / 10);

const fmt = (n: number, d = 0) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const m2 = (n: number) => `${fmt(n)} m²`;
const m = (n: number, d = 1) => `${fmt(n, d)} m`;

/**
 * Analyse a plot. The work is done in a frame centred on the plot, which keeps the integer geometry small and exact
 * wherever the plot sits in its block; shapes are moved back before they are returned.
 */
export function analyse(input: Input): Result {
  const ok = input.plot.length > 0 && input.plot.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!ok) return analyseLocal(input);
  const ox = Math.round(input.plot.reduce((s, p) => s + p.x, 0) / input.plot.length);
  const oy = Math.round(input.plot.reduce((s, p) => s + p.y, 0) / input.plot.length);
  const res = analyseLocal({ ...input, plot: input.plot.map((p) => ({ x: p.x - ox, y: p.y - oy })) });
  const moved = new Map<Shape, Shape>();
  const back = (s: Shape): Shape => {
    let t = moved.get(s);
    if (!t) { t = s.map((r) => r.map((p) => ({ x: p.x + ox, y: p.y + oy }))); moved.set(s, t); }
    return t;
  };
  for (const sl of [...res.envelope.low, ...res.envelope.tall]) sl.shape = back(sl.shape);
  for (const d of res.designs) for (const f of d.floors) f.shape = back(f.shape);
  return res;
}

function analyseLocal(input: Input): Result {
  const { use, floorHeight: fh, nearStation } = input;
  const gh = input.groundHeight !== undefined && input.groundHeight >= fh && input.groundHeight <= 8 ? input.groundHeight : fh;
  /** Height of the top and the underside of floor k, counted from 1. */
  const top = (k: number) => gh + (k - 1) * fh;
  const base = (k: number) => (k <= 1 ? 0 : top(k - 1));
  const show = input.show ?? { setbacks: true, height: true };
  const n = input.plot.length;
  const empty: Result = {
    ok: false, problems: [], plotArea: 0, maxFloorArea: 0, frontage: 0, widestRoad: 0,
    tall: { ok: false, reason: "" }, rules: [], assumptions: [], envelope: { low: [], tall: [] }, designs: [], ceiling: null,
  };

  if (n < 3) return { ...empty, problems: ["Draw at least three corners to make a plot."] };
  if (input.edges.length !== n) return { ...empty, problems: ["Plot edges and corners do not match."] };
  if (input.plot.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return { ...empty, problems: ["The plot has an invalid corner."] };
  if (selfIntersects(input.plot)) return { ...empty, problems: ["The plot outline crosses itself. Move a corner so the edges do not cross."] };
  const plotArea = Math.abs(ringArea(input.plot));
  if (plotArea < 20) return { ...empty, plotArea, problems: ["The plot is too small to analyse (under 20 m²)."] };
  if (!(fh >= 2.4 && fh <= 6)) return { ...empty, plotArea, problems: ["Floor height must be between 2.4 m and 6 m."] };

  const plot = input.plot;
  const plotShape: Shape = [orient(plot)];
  const seg = (i: number): [Pt, Pt] => [plot[i], plot[(i + 1) % n]];
  const edgeLen = (i: number) => Math.hypot(seg(i)[1].x - seg(i)[0].x, seg(i)[1].y - seg(i)[0].y);
  const roads = input.edges.map((e, i) => ({ ...e, i })).filter((e) => e.road && e.width > 0);
  const maxFloorArea = Y9.far * plotArea;
  if (roads.length === 0) {
    return { ...empty, plotArea, maxFloorArea, problems: ["Pick the edge of the plot that faces a public road. Setbacks and height are measured from it."] };
  }

  const widestRoad = Math.max(...roads.map((r) => r.width));
  const frontage = roads.reduce((s, r) => s + edgeLen(r.i), 0);
  const tallFrontage = roads.filter((r) => r.width >= TALL_ROAD).reduce((s, r) => s + edgeLen(r.i), 0);
  const tall = widestRoad < TALL_ROAD
    ? { ok: false, reason: `A building of 23 m or more, or 10,000 m² or more, needs a road at least ${TALL_ROAD} m wide. This road is ${m(widestRoad)}.` }
    : tallFrontage < TALL_FRONTAGE
      ? { ok: false, reason: `A building of 23 m or more, or 10,000 m² or more, needs ${TALL_FRONTAGE} m of frontage on a road at least ${TALL_ROAD} m wide. This plot has ${m(tallFrontage)}.` }
      : { ok: true, reason: `Road ${m(widestRoad)} wide and ${m(tallFrontage)} of frontage allow a tall or extra-large building.` };

  // ---- allowed region at a given height -------------------------------------------------------
  const cache = new Map<string, Shape>();
  const footprint = (isTall: boolean, side: number, apply: boolean): Shape => {
    if (!apply) return plotShape;
    const key = `f${isTall ? 1 : 0}|${side}`;
    let s = cache.get(key);
    if (!s) {
      const strips: Shape = [];
      for (let i = 0; i < n; i++) {
        const e = input.edges[i];
        const d = e.road && e.width > 0 ? roadSetback(e.width, isTall) : sideSetback(side, isTall);
        strips.push(...stripNear(seg(i)[0], seg(i)[1], d));
      }
      s = subtract(plotShape, unionShapes(strips));
      cache.set(key, s);
    }
    return s;
  };
  /** Where a floor whose top is at height z may stand. */
  const allowedAt = (isTall: boolean, z: number, rules = { setbacks: true, height: true }): Shape => {
    const sideKey = z <= 9 ? 9 : 10; // side setback only changes at 9 m
    const key = `a${isTall ? 1 : 0}|${z.toFixed(3)}|${rules.setbacks ? 1 : 0}${rules.height ? 1 : 0}`;
    let s = cache.get(key);
    if (!s) {
      s = footprint(isTall, sideKey, rules.setbacks);
      if (rules.height) {
        const bands: Shape = [];
        for (const r of roads) bands.push(...bandAlong(seg(r.i)[0], seg(r.i)[1], z / 2 - r.width));
        if (bands.length) s = subtract(s, unionShapes(bands));
      }
      cache.set(key, s);
    }
    return s;
  };

  // ---- allowed space (for display) ------------------------------------------------------------
  const sliceUp = (isTall: boolean, top: number): Slice[] => {
    const out: Slice[] = [];
    for (let z = 1; z <= top + 1e-9; z += 1) {
      const z1 = Math.min(z, top);
      const shape = allowedAt(isTall, z1, show);
      const area = shapeArea(shape);
      if (area < 1) break;
      const last = out[out.length - 1];
      if (last && Math.abs(last.area - area) < 0.01) last.z1 = z1;
      else out.push({ z0: last ? last.z1 : 0, z1, shape, area });
    }
    return out;
  };
  const envelope = { low: sliceUp(false, TALL_HEIGHT), tall: tall.ok ? sliceUp(true, ENVELOPE_TOP) : [] };

  // ---- designs --------------------------------------------------------------------------------
  const profile = PROFILES[use];
  const openShare = openSpaceShare(use);
  const cond = sizeCondition(use, widestRoad, nearStation);
  const useCap = cond ? cond.cap : Infinity;
  /** Largest floor plate for an n-floor uniform building, from the coverage and open-space rules and a floor-area cap. */
  const plateCap = (floors: number, gfaCap: number, open: number) =>
    Math.min(plotArea * (1 - open), gfaCap / floors, plotArea / (1 + Y9.osr * floors));

  /** How a plate is cut from the allowed region: all of it, one bar of a set depth, or a ring round a courtyard. */
  type Form = { kind: "full" } | { kind: "slab" | "court"; depth: number };
  const FULL: Form = { kind: "full" };
  const mainRoad = roads.reduce((a, b) => (b.width > a.width || (b.width === a.width && edgeLen(b.i) > edgeLen(a.i)) ? b : a));
  const shapedCache = new Map<string, Shape>();
  const shaped = (isTall: boolean, z: number, form: Form): Shape => {
    const raw = largestPiece(allowedAt(isTall, z));
    if (form.kind === "full" || raw.length === 0) return raw;
    const key = `${isTall ? 1 : 0}|${z.toFixed(3)}|${form.kind}|${form.depth}`;
    let s = shapedCache.get(key);
    if (!s) {
      s = form.kind === "slab"
        ? slabWithin(raw, seg(mainRoad.i)[0], seg(mainRoad.i)[1], form.depth)
        : courtyard(raw, form.depth) ?? courtyard(raw, form.depth * 0.6) ?? raw;
      shapedCache.set(key, s);
    }
    return s;
  };

  const finish = (id: string, name: string, blurb: string, tier: Tier, form: Design["form"], floors: Floor[]): Design => {
    const gfa = Math.round(floors.reduce((s, f) => s + f.area, 0) * 10) / 10;
    // Rings keep their winding so a courtyard stays a hole: it is open to the sky and counts as open space.
    const footprintArea = shapeArea(unionShapes(floors.flatMap((f) => sameWinding(f.shape))));
    const height = floors.length ? floors[floors.length - 1].z1 : 0;
    const fig = figures(use, gfa, maxFloorArea);
    const d: Design = {
      id, name, blurb, tier, form, use, floors, gfa, footprint: footprintArea, openArea: plotArea - footprintArea,
      far: gfa / plotArea, height, headline: fig.headline, programme: fig.rows, checks: [], passes: false,
    };
    d.checks = checkDesign(d);
    d.passes = d.checks.every((c) => c.status !== "fail");
    return d;
  };

  const stack = (count: number, plate: Shape, area: number, from = 0): Floor[] =>
    Array.from({ length: count }, (_, k) => ({ level: from + k + 1, z0: base(from + k + 1), z1: top(from + k + 1), shape: plate, area }));

  const uniform = (isTall: boolean, floors: number, gfaCap: number, open: number, form: Form = FULL, maxPlate = Infinity): Floor[] | null => {
    const z = top(floors);
    const raw = largestPiece(allowedAt(isTall, z));
    if (shapeArea(raw) < MIN_PLATE) return null;
    const cap = Math.min(plateCap(floors, gfaCap, open), maxPlate);
    let plate = shaped(isTall, z, form);
    if (shapeArea(plate) > cap) {
      const ring = plate.length > 1 && form.kind === "court" ? courtyardToArea(raw, form.depth, cap) : null;
      plate = ring ?? shrinkToArea(plate.length > 1 ? raw : plate, cap);
    }
    const area = claim(shapeArea(plate), cap);
    if (area < MIN_PLATE) return null;
    return stack(floors, plate, area);
  };
  /**
   * Floor count that yields the most floor area for a uniform block. On a tie the tall tier takes the fewest floors
   * (the lowest building that uses the area); the low tier takes the most, which leaves more of the plot open.
   */
  const bestUniform = (isTall: boolean, from: number, to: number, gfaCap: number, open: number, stopAtCap: boolean, form: Form = FULL, maxPlate = Infinity) => {
    let best = 0, bestG = 0;
    for (let k = from; k <= to; k++) {
      const a = shapeArea(shaped(isTall, top(k), form));
      if (a < MIN_PLATE) break;
      const g = k * Math.min(a, plateCap(k, gfaCap, open), maxPlate);
      if (g > bestG * 1.0005 || (!isTall && g >= bestG * 0.9995)) { bestG = Math.max(g, bestG); best = k; }
      if (stopAtCap && g >= gfaCap * 0.9995) break;
    }
    return best;
  };
  const floorsText = (k: number) => `${k} ${k === 1 ? "floor" : "floors"}`;

  const designs: Design[] = [];
  const lowFloorsMax = gh >= TALL_HEIGHT ? 0 : Math.floor((TALL_HEIGHT - gh - 1e-9) / fh) + 1; // top stays under 23 m
  const nMin = lowFloorsMax + 1; // fewest floors that reach 23 m
  const lowCap = Math.min(maxFloorArea, useCap, XL_AREA - 1);
  const lowBlock = (open: number, form: Form) => {
    const k = bestUniform(false, 1, lowFloorsMax, lowCap, open, false, form);
    return k ? uniform(false, k, lowCap, open, form) : null;
  };

  // Low class, largest floor area: a ring round a courtyard where rooms need daylight and the plot is deep enough.
  const block = lowBlock(openShare, profile.depth ? { kind: "court", depth: profile.depth } : FULL);
  if (block) {
    const court = block[0].shape.length > 1;
    const size = block[0].area * block.length >= lowCap - 1 && lowCap >= XL_AREA - 1 ? "held just under the 10,000 m² class limit" : "at the largest footprint the rules allow";
    // What the next class up would cost, where this design stops at the class limit and not at the plot's own limits.
    const atClass = lowCap >= XL_AREA - 1 && block[0].area * block.length >= lowCap - 1;
    const beyond = !atClass ? "" : tall.ok ? " Going past either makes it a tall or extra-large building, which must keep 6 m from every boundary." : ` Going past either needs a road at least ${TALL_ROAD} m wide with ${TALL_FRONTAGE} m of frontage, which this plot does not have.`;
    designs.push(finish("midrise", court ? profile.names.court : profile.names.block,
      `Stays under 23 m and 10,000 m², so the lighter setbacks apply. ${floorsText(block.length)}, ${size}.${beyond}${court ? " The courtyard keeps every room near a window and counts as open space." : ""}`,
      "low", court ? "court" : "block", block));
  }
  // Low class, second option: one daylit bar where depth matters, otherwise a smaller block with more open ground.
  if (block) {
    const distinct = (f: Floor[] | null): f is Floor[] => !!f && f[0].area < block[0].area * 0.97;
    const bar = profile.depth ? lowBlock(openShare, { kind: "slab", depth: profile.depth }) : null;
    const gardenOpen = Math.max(openShare + 0.2, 0.5);
    if (distinct(bar)) {
      designs.push(finish("garden", profile.names.slab, `One bar no more than ${profile.depth} m deep, so rooms on both sides get daylight. ${floorsText(bar.length)}, with ${fmt((1 - bar[0].area / plotArea) * 100)}% of the plot left open.`, "low", "slab", bar));
    } else {
      const garden = lowBlock(gardenOpen, FULL);
      if (distinct(garden)) {
        designs.push(finish("garden", profile.names.garden, `Same height class with ${fmt(gardenOpen * 100)}% of the plot left open, trading floor area for ground-level space.`, "low", "block", garden));
      }
    }
  }

  if (tall.ok) {
    const tallCap = Math.min(maxFloorArea, useCap, widestRoad < XXL_ROAD ? XXL_AREA : Infinity);
    const lowBest = designs.length ? Math.max(...designs.map((d) => d.gfa)) : 0;
    if (tallCap > lowBest * 1.02) {
      let tower: Floor[] | null = null;
      if (use === "retail") {
        // Shops want few, large floors: the lowest building that uses the area, if it is big enough to be extra large.
        const k = bestUniform(true, 1, Math.max(lowFloorsMax, 1) + 3, tallCap, openShare, true);
        const store = k ? uniform(true, k, tallCap, openShare) : null;
        if (store && store[0].area * store.length >= XL_AREA) {
          tower = store;
          designs.push(finish("tower", profile.names.tower, `Extra-large class (10,000 m² or more), so it keeps 6 m from every boundary. ${floorsText(k)} of wide, open floor.`, "tall", "block", store));
        }
      } else {
        const k = bestUniform(true, nMin, TOWER_FLOORS, tallCap, openShare, true, FULL, profile.towerPlate);
        tower = k ? uniform(true, k, tallCap, openShare, FULL, profile.towerPlate) : null;
        if (tower) {
          const capped = shapeArea(largestPiece(allowedAt(true, top(k)))) > profile.towerPlate + 1;
          designs.push(finish("tower", profile.names.tower, `Tall or extra-large class, so it keeps 6 m from every boundary. ${k} floors on one repeated plate${capped ? ` held to ${fmt(profile.towerPlate)} m², a usual size for this type` : ""}, set back far enough from the road to reach full height.`, "tall", "tower", tower));
        }
      }
      const podium = use === "hotel" ? podiumTower(tallCap, 3) : null;
      if (podium) {
        designs.push(finish("stepped", "Podium and tower", `Three wide floors for the lobby, restaurants and function rooms, with a slimmer bar of rooms above, no more than ${profile.depth} m deep.`, "tall", "podium", podium));
      } else if (use !== "retail" || designs.length < 2) {
        const stepped = steppedTower(tallCap);
        if (stepped && stepped.length && (!tower || stepped.length !== tower.length)) {
          // Under 23 m it is in this class by floor area alone, and calling it a tower would mislead.
          const low = stepped[stepped.length - 1].z1 < TALL_HEIGHT;
          designs.push(finish("stepped", low ? "Stepped block" : "Stepped tower", low
            ? "Under 23 m but 10,000 m² or more, so it counts as extra large and keeps 6 m from every boundary. Fills the allowed space from the ground up, stepping back under the road height line."
            : "Fills the allowed space from the ground up and steps back under the road height line every four floors, so it is lower than a straight tower for the same area.", "tall", "stepped", stepped));
        }
      }
    }
  }

  /** Whether a stack's ground plate leaves the open space its floor area and its type need. */
  function leavesOpenSpace(f: Floor[]) {
    if (!f.length) return true;
    const open = plotArea - f[0].area;
    const gfa = f.reduce((s, x) => s + x.area, 0);
    return open >= openShare * plotArea - 1e-6 && open >= Y9.osr * gfa - 1e-6;
  }
  /** Ground cover to try: the open-space share first, then a plate sized for the open space the full floor area needs. */
  function covers(gfaCap: number) {
    return [1 - openShare, Math.min(1 - openShare, 1 - (Y9.osr * Math.min(gfaCap, maxFloorArea)) / plotArea)];
  }

  function steppedTower(gfaCap: number): Floor[] | null {
    const GROUP = 4;
    /** Floors stacked from a ground plate that covers at most `cover` of the plot; each group sits inside the one below. */
    const build = (cover: number): Floor[] => {
      const floors: Floor[] = [];
      let prev: Shape | null = null, total = 0, group: Shape = [], groupArea = 0;
      for (let k = 1; k <= MAX_FLOORS; k++) {
        if ((k - 1) % GROUP === 0) {
          const groupTop = Math.ceil(k / GROUP) * GROUP;
          group = largestPiece(allowedAt(true, top(groupTop)));
          group = prev ? largestPiece(intersectShapes(group, prev)) : shrinkToArea(group, cover * plotArea - 0.1);
          groupArea = claim(shapeArea(group));
        }
        let plate = group;
        let area = groupArea;
        if (area < MIN_PLATE) break;
        const left = gfaCap - total;
        if (left < MIN_PLATE) break;
        if (area > left) { plate = shrinkToArea(plate, left); area = claim(shapeArea(plate), left); if (area < MIN_PLATE) break; }
        floors.push({ level: k, z0: base(k), z1: top(k), shape: plate, area });
        total += area; prev = plate;
      }
      return floors;
    };
    const [first, second] = covers(gfaCap);
    let f = build(first);
    if (!leavesOpenSpace(f)) f = build(second);
    if (!leavesOpenSpace(f) || !f.length) return null;
    const gfa = f.reduce((s, x) => s + x.area, 0);
    const isTallBuilding = f[f.length - 1].z1 >= TALL_HEIGHT || gfa >= XL_AREA;
    return isTallBuilding ? f : null;
  }

  /** A wide podium of `p` floors with one slimmer bar of rooms standing on it. */
  function podiumTower(gfaCap: number, p: number): Floor[] | null {
    const depth = profile.depth ?? Infinity;
    const build = (cover: number): Floor[] | null => {
      const pod = shrinkToArea(largestPiece(allowedAt(true, top(p))), cover * plotArea - 0.1);
      const podArea = claim(shapeArea(pod));
      if (podArea < MIN_PLATE || p * podArea > gfaCap - MIN_PLATE) return null;
      const bar = (k: number) => {
        const inside = largestPiece(intersectShapes(allowedAt(true, top(k)), pod));
        return Number.isFinite(depth) && inside.length ? slabWithin(inside, seg(mainRoad.i)[0], seg(mainRoad.i)[1], depth) : inside;
      };
      const barCap = (k: number) => Math.min(profile.towerPlate, (gfaCap - p * podArea) / (k - p));
      let best = 0, bestG = 0;
      for (let k = Math.max(nMin, p + 2); k <= TOWER_FLOORS; k++) {
        const a = shapeArea(bar(k));
        if (a < MIN_PLATE) break;
        const g = p * podArea + (k - p) * Math.min(a, barCap(k));
        if (g > bestG * 1.0005) { bestG = g; best = k; }
        if (g >= gfaCap * 0.9995) break;
      }
      if (!best) return null;
      const cap = barCap(best);
      const plate = shrinkToArea(bar(best), cap);
      const area = claim(shapeArea(plate), cap);
      // Not a podium scheme unless the bar is clearly slimmer than its base.
      if (area < MIN_PLATE || area > podArea * 0.8) return null;
      return [...stack(p, pod, podArea), ...stack(best - p, plate, area, p)];
    };
    for (const cover of covers(gfaCap)) {
      const f = build(cover);
      if (f && leavesOpenSpace(f)) return f;
    }
    return null;
  }

  // ---- checklist: measured from the finished geometry, not assumed from how it was built --------
  function checkDesign(d: Design): Check[] {
    const isTall = d.tier === "tall";
    const out: Check[] = [];
    const add = (id: string, label: string, clause: string, value: string, limit: string, ok: boolean | Status) =>
      out.push({ id, label, clause, value, limit, status: typeof ok === "boolean" ? (ok ? "pass" : "fail") : ok });

    add("far", "Floor area ratio", CLAUSE.far, `${fmt(d.far, 2)} : 1 (${m2(d.gfa)})`, `at most ${Y9.far} : 1 (${m2(maxFloorArea)})`, d.far <= Y9.far + 1e-6);
    const osrNeed = Y9.osr * d.gfa;
    add("osr", "Open space against floor area", CLAUSE.osr, m2(d.openArea), `at least ${m2(osrNeed)} (4.5% of floor area)`, d.openArea >= osrNeed - 0.01);
    add("open", "Open space against plot", isTall ? CLAUSE.tallOpenSpace : CLAUSE.openSpace, `${fmt((d.openArea / plotArea) * 100, 1)}% of plot`, `at least ${fmt(openShare * 100)}% for ${USES[use].residential ? "housing" : "non-residential use"}`, d.openArea >= openShare * plotArea - 0.01);
    add("permeable", "Planted, permeable ground", CLAUSE.osr, `${m2(osrNeed * Y9.permeableShare)} to be planted`, "half of the required open space", "info");

    for (const r of roads) {
      const need = roadSetback(r.width, isTall);
      const got = Math.min(...d.floors.map((f) => distShapeSeg(f.shape, seg(r.i)[0], seg(r.i)[1])));
      add(`road${r.i}`, `Setback from ${r.name || "road"} (${m(r.width)} wide)`, isTall && need === 6 ? CLAUSE.tallSetback : CLAUSE.roadSetback, m(got, 2), `at least ${m(need, 2)} from the road boundary`, got >= need - TOL);
    }
    let sideWorst = Infinity, sideGot = Infinity, sideNeed = 0;
    for (const f of d.floors) {
      const need = sideSetback(f.z1, isTall);
      for (let i = 0; i < n; i++) {
        if (input.edges[i].road && input.edges[i].width > 0) continue;
        const got = distShapeSeg(f.shape, seg(i)[0], seg(i)[1]);
        if (got - need < sideWorst) { sideWorst = got - need; sideGot = got; sideNeed = need; }
      }
    }
    if (sideWorst !== Infinity) {
      add("side", "Setback from other boundaries", isTall ? CLAUSE.tallSetback : CLAUSE.sideSetback, m(sideGot, 2), `at least ${m(sideNeed, 2)}${isTall ? "" : " (2 m up to 9 m high, 3 m above)"}`, sideWorst >= -TOL);
    }
    let spare = Infinity;
    for (const f of d.floors) for (const ring of f.shape) for (const p of ring) for (const r of roads) {
      spare = Math.min(spare, heightLimit(distPtLine(p, seg(r.i)[0], seg(r.i)[1]), r.width) - f.z1);
    }
    add("height", "Height against road width", CLAUSE.height, `${m(d.height)} tall, ${d.floors.length} floors`, `no point higher than twice its distance to the far side of the road (tightest point has ${m(Math.max(spare, 0), 2)} to spare)`, spare >= -2 * TOL);

    if (isTall) {
      const needRoad = d.gfa > XXL_AREA ? XXL_ROAD : TALL_ROAD;
      add("tallroad", "Road width for a tall or extra-large building", CLAUSE.tallRoad, m(widestRoad), `at least ${needRoad} m${d.gfa > XXL_AREA ? " (over 30,000 m²)" : ""}`, widestRoad >= needRoad);
      add("frontage", "Frontage on that road", CLAUSE.tallRoad, m(tallFrontage), `at least ${TALL_FRONTAGE} m`, tallFrontage >= TALL_FRONTAGE);
    } else {
      add("class", "Ordinary building class", CLAUSE.tallDef, `${m(d.height)} and ${m2(d.gfa)}`, "under 23 m and under 10,000 m²", d.height < TALL_HEIGHT && d.gfa < XL_AREA);
    }
    const rooms = use === "hotel" ? ` (about ${fmt(d.gfa / HOTEL_M2_PER_ROOM)} rooms)` : "";
    if (cond) add("use", `${USES[use].label} size condition`, CLAUSE.use, `${m2(d.gfa)}${rooms}`, `${cond.reason}; here capped at ${m2(cond.cap)}`, d.gfa <= cond.cap + 0.01);
    else add("use", `${USES[use].label} permitted in ${Y9.zone}`, CLAUSE.use, `${m2(d.gfa)}${rooms}`, nearStation && use !== "condo" ? "no size condition: a rail station is within 500 m" : "no size condition on this plot", true);
    add("notchecked", "Parking, environmental assessment, local ordinances", "Not modelled", "Not checked", "confirm with the district office", "unchecked");
    return out;
  }

  // ---- the rules that apply, with this plot's numbers --------------------------------------------
  const rules: RuleRow[] = [
    { id: "zone", label: "Zone", value: `${Y9.zone} ${Y9.zoneName}`, detail: "Bangkok Comprehensive Plan 2013", clause: CLAUSE.use },
    { id: "far", label: "Floor area ratio", value: `${Y9.far} : 1`, detail: `Up to ${m2(maxFloorArea)} of floor area on this ${m2(plotArea)} plot`, clause: CLAUSE.far },
    { id: "osr", label: "Open space ratio", value: "4.5% of floor area", detail: "Half of it planted, permeable ground", clause: CLAUSE.osr },
    { id: "open", label: "Open space", value: `${fmt(openShare * 100)}% of plot`, detail: `At least ${m2(openShare * plotArea)} left unbuilt for ${USES[use].label.toLowerCase()} use`, clause: CLAUSE.openSpace },
    ...roads.map((r) => ({
      id: `road${r.i}`, label: `Road setback${roads.length > 1 ? ` (${r.name || `edge ${r.i + 1}`})` : ""}`,
      value: m(roadSetback(r.width, false), 2),
      detail: `${m(r.width)} road. ${r.width < 10 ? "6 m from the road's centre line" : r.width <= 20 ? "A tenth of the road width" : "2 m for roads over 20 m"}; 6 m for a tall building`,
      clause: CLAUSE.roadSetback,
    })),
    { id: "side", label: "Side and rear setback", value: "2 m, then 3 m", detail: "2 m up to 9 m high, 3 m above, for walls with windows; 6 m for a tall building", clause: CLAUSE.sideSetback },
    { id: "height", label: "Height", value: "2 × distance to far side of road", detail: `At the building line on the ${roads.length > 1 ? "widest road " : ""}that is ${m(heightLimit(roadSetback(widestRoad, false), widestRoad))}; it rises 2 m for every metre further back.${roads.length > 1 ? " Every road this plot faces is applied, the strict reading." : ""}`, clause: CLAUSE.height },
    { id: "tall", label: "Tall or extra-large building", value: tall.ok ? "Allowed" : "Not allowed here", detail: tall.reason, clause: CLAUSE.tallRoad },
    { id: "use", label: `${USES[use].label} in ${Y9.zone}`, value: cond ? `Capped at ${m2(cond.cap)}` : "No size condition", detail: cond ? cond.reason : use === "condo" ? "Housing is not restricted by size in this zone" : nearStation ? "A rail station is within 500 m" : "The road is wide enough for any size", clause: CLAUSE.use },
  ];

  const problems: string[] = [];
  if (designs.length === 0) problems.push("No building fits: after the setbacks there is less than 40 m² left to build on.");
  return { ok: designs.length > 0, problems, plotArea, maxFloorArea, frontage, widestRoad, tall, rules, assumptions: assumptions(use, fh, gh), envelope, designs, ceiling: ceiling() };

  /** The largest design against the zone's ratio, and the single reason for any gap. The first reason that applies wins. */
  function ceiling(): Ceiling | null {
    if (!designs.length) return null;
    const best = Math.max(...designs.map((d) => d.gfa));
    const at = (cap: number) => best >= cap * 0.95;
    if (best >= maxFloorArea * 0.98) return { allowed: maxFloorArea, best, kind: "far", reason: "Nothing: the largest design uses the floor area the zone allows." };
    if (!tall.ok) {
      return { allowed: maxFloorArea, best, kind: "road", reason: tall.reason,
        unlock: `A road at least ${TALL_ROAD} m wide, with ${TALL_FRONTAGE} m of frontage, would allow a building of 23 m or more.` };
    }
    if (cond && cond.cap < maxFloorArea && at(cond.cap)) {
      return { allowed: maxFloorArea, best, kind: "use", reason: `${USES[use].label} size condition: ${cond.reason}; capped at ${m2(cond.cap)}.` };
    }
    if (widestRoad < XXL_ROAD && maxFloorArea > XXL_AREA && at(XXL_AREA)) {
      return { allowed: maxFloorArea, best, kind: "size", reason: `A building over 30,000 m² needs a road at least ${XXL_ROAD} m wide. The widest road here is ${m(widestRoad)}.`,
        unlock: `On a road ${XXL_ROAD} m or wider the 30,000 m² limit falls away; setbacks, height and open space would then decide.` };
    }
    return { allowed: maxFloorArea, best, kind: "shape", reason: "The shape of the plot: what is left after the setbacks, the height line from the road and the open space the rules require." };
  }
}
