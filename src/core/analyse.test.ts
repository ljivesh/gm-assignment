import { describe, expect, it } from "vitest";
import { analyse, type Design, type EdgeSpec, type Input } from "./analyse";
import { distPtLine, distShapeSeg, shapeArea, type Ring } from "./geom";
import { PROFILES } from "./programme";
import { roadSetback, sideSetback, sizeCondition } from "./rules";

const rect = (w: number, d: number): Ring => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
const edges = (n: number, roadIdx: number[], width: number): EdgeSpec[] =>
  Array.from({ length: n }, (_, i) => ({ road: roadIdx.includes(i), width: roadIdx.includes(i) ? width : 0 }));
const input = (plot: Ring, roadIdx: number[], width: number, over: Partial<Input> = {}): Input => ({
  plot, edges: edges(plot.length, roadIdx, width), use: "condo", floorHeight: 3.2, nearStation: false, ...over,
});
const byId = (r: ReturnType<typeof analyse>, id: string) => r.designs.find((d) => d.id === id) as Design;

/** Re-measure a design against the rules straight from its floor polygons. */
function audit(d: Design, inp: Input, plotArea: number) {
  const n = inp.plot.length;
  const isTall = d.tier === "tall";
  const sum = d.floors.reduce((s, f) => s + shapeArea(f.shape), 0);
  // Floor areas add up: the stated areas sum exactly to the total, and each matches its polygon to 0.05 m2.
  expect(Math.round(d.floors.reduce((s, f) => s + f.area, 0) * 10) / 10).toBe(d.gfa);
  for (const f of d.floors) expect(Math.abs(f.area - shapeArea(f.shape))).toBeLessThanOrEqual(0.1);
  expect(Math.abs(sum - d.gfa)).toBeLessThanOrEqual(0.1 * d.floors.length);
  expect(d.gfa / plotArea).toBeLessThanOrEqual(7 + 1e-6);
  expect(d.openArea).toBeGreaterThanOrEqual(0.045 * d.gfa - 0.02);
  for (const f of d.floors) {
    for (let i = 0; i < n; i++) {
      const a = inp.plot[i], b = inp.plot[(i + 1) % n];
      const e = inp.edges[i];
      const need = e.road ? roadSetback(e.width, isTall) : sideSetback(f.z1, isTall);
      expect(distShapeSeg(f.shape, a, b)).toBeGreaterThanOrEqual(need - 0.005);
      if (e.road) {
        for (const ring of f.shape) for (const p of ring) {
          expect(f.z1).toBeLessThanOrEqual(2 * (distPtLine(p, a, b) + e.width) + 0.01);
        }
      }
    }
  }
}

describe("worked example: 40 x 50 m plot on a 12 m road", () => {
  const inp = input(rect(40, 50), [0], 12);
  const r = analyse(inp);

  it("gets the headline numbers right", () => {
    expect(r.ok).toBe(true);
    expect(r.plotArea).toBeCloseTo(2000, 6);
    expect(r.maxFloorArea).toBeCloseTo(14000, 6);
    expect(r.tall.ok).toBe(true);
  });

  it("tall-tier footprint is the plot less 6 m all round", () => {
    expect(r.envelope.tall[0].area).toBeCloseTo(28 * 38, 0);
  });

  it("height at the tall building line is 36 m", () => {
    // 6 m back from a 12 m road: 2 x (12 + 6) = 36 m. The footprint must start shrinking just above that.
    const full = 28 * 38;
    const at36 = r.envelope.tall.find((s) => s.z0 < 36 && s.z1 >= 36)!;
    const at38 = r.envelope.tall.find((s) => s.z0 < 38 && s.z1 >= 38)!;
    expect(at36.area).toBeCloseTo(full, 0);
    expect(at38.area).toBeCloseTo(28 * 37, 0);
  });

  it("offers a mid-rise under both thresholds and a tower using the full ratio", () => {
    const mid = byId(r, "midrise");
    expect(mid.height).toBeLessThan(23);
    expect(mid.gfa).toBeLessThan(10000);
    expect(mid.floors.length).toBe(7);
    expect(mid.gfa).toBeCloseTo(7 * 1400, 0); // 70% coverage x 7 floors
    // One plate cannot reach 14,000 m2 here: the road height line eats the plate as it rises.
    const tower = byId(r, "tower");
    expect(tower.gfa).toBeGreaterThan(13000);
    expect(tower.gfa).toBeLessThanOrEqual(14000);
    expect(tower.height).toBeGreaterThanOrEqual(23);
    // Stepping back under the height line does reach it.
    const stepped = byId(r, "stepped");
    expect(stepped.gfa).toBeCloseTo(14000, 0);
    expect(stepped.height).toBeLessThan(tower.height);
  });

  it("every design passes its own checklist and an independent audit", () => {
    expect(r.designs.length).toBeGreaterThanOrEqual(2);
    for (const d of r.designs) {
      expect(d.checks.filter((c) => c.status === "fail")).toEqual([]);
      audit(d, inp, r.plotArea);
    }
  });
});

describe("rules visibly change the allowed space", () => {
  const plot = rect(40, 50);
  const vol = (s: { z0: number; z1: number; area: number }[]) => s.reduce((v, x) => v + x.area * (x.z1 - x.z0), 0);
  it("turning a rule off never shrinks the space, and each one removes something", () => {
    const all = analyse(input(plot, [0], 12));
    const noSet = analyse(input(plot, [0], 12, { show: { setbacks: false, height: true } }));
    const noH = analyse(input(plot, [0], 12, { show: { setbacks: true, height: false } }));
    expect(vol(noSet.envelope.tall)).toBeGreaterThan(vol(all.envelope.tall) * 1.05);
    expect(vol(noH.envelope.tall)).toBeGreaterThan(vol(all.envelope.tall) * 1.05);
  });
  it("a wider road allows more height", () => {
    const narrow = analyse(input(plot, [0], 12));
    const wide = analyse(input(plot, [0], 30));
    expect(vol(wide.envelope.tall)).toBeGreaterThan(vol(narrow.envelope.tall));
  });
});

describe("road width decides the building class", () => {
  it("an 8 m road rules out tall buildings but still gives two designs", () => {
    const inp = input(rect(40, 50), [0], 8);
    const r = analyse(inp);
    expect(r.tall.ok).toBe(false);
    expect(r.designs.every((d) => d.tier === "low")).toBe(true);
    expect(r.designs.length).toBeGreaterThanOrEqual(2);
    for (const d of r.designs) audit(d, inp, r.plotArea);
  });
  it("a 12 m road caps a tall building at 30,000 m2", () => {
    const inp = input(rect(120, 120), [0], 12);
    const r = analyse(inp);
    for (const d of r.designs) { expect(d.gfa).toBeLessThanOrEqual(30000 + 0.01); audit(d, inp, r.plotArea); }
  });
});

describe("building type changes the answer", () => {
  it("applies the zone's size conditions", () => {
    expect(sizeCondition("condo", 6, false)).toBeNull();
    expect(sizeCondition("hotel", 10, false)?.cap).toBe(4000);
    expect(sizeCondition("hotel", 10, true)).toBeNull();
    expect(sizeCondition("office", 12, false)?.cap).toBe(10000);
    expect(sizeCondition("retail", 10, false)?.cap).toBe(5000);
    expect(sizeCondition("retail", 14, false)?.cap).toBe(10000);
    expect(sizeCondition("retail", 16, false)).toBeNull();
  });
  it("a hotel on a 10 m road is held to 80 rooms unless a station is near", () => {
    const far = analyse(input(rect(40, 50), [0], 10, { use: "hotel" }));
    const near = analyse(input(rect(40, 50), [0], 10, { use: "hotel", nearStation: true }));
    expect(Math.max(...far.designs.map((d) => d.gfa))).toBeLessThanOrEqual(4000 + 0.01);
    expect(Math.max(...near.designs.map((d) => d.gfa))).toBeGreaterThan(9000);
  });
  it("offices may cover more ground than housing", () => {
    const condo = byId(analyse(input(rect(40, 50), [0], 20)), "midrise");
    const office = byId(analyse(input(rect(40, 50), [0], 20, { use: "office" })), "midrise");
    expect(office.footprint).toBeGreaterThan(condo.footprint);
  });
});

describe("building type shapes the designs", () => {
  const USE_LIST = ["condo", "hotel", "office", "retail"] as const;
  const typed = (plot: Ring, width: number, use: (typeof USE_LIST)[number], over: Partial<Input> = {}) => {
    const p = PROFILES[use];
    return input(plot, [0], width, { use, floorHeight: p.floorHeight, groundHeight: p.groundHeight, nearStation: true, ...over });
  };
  const extent = (d: Design) => {
    const pts = d.floors[d.floors.length - 1].shape.flat();
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  };

  it("every type gets at least two passing designs, on four different plots", () => {
    for (const [w, d, road] of [[40, 50, 12], [90, 110, 20], [25, 60, 8], [150, 150, 30]]) for (const use of USE_LIST) {
      const inp = typed(rect(w, d), road, use);
      const r = analyse(inp);
      expect(r.designs.length, `${use} ${w}x${d}`).toBeGreaterThanOrEqual(2);
      expect(new Set(r.designs.map((x) => x.id)).size).toBe(r.designs.length);
      for (const x of r.designs) { expect(x.passes, `${use} ${x.id}`).toBe(true); audit(x, inp, r.plotArea); }
      expect(r.assumptions.length).toBeGreaterThan(1);
    }
  });
  it("the types do not get the same set of designs", () => {
    const names = USE_LIST.map((use) => analyse(typed(rect(40, 50), 12, use)).designs.map((d) => `${d.name} ${d.floors.length}`).join("|"));
    expect(new Set(names).size).toBe(4);
  });
  it("a condo block gets a courtyard that counts as open space, and a slab no deeper than 22 m", () => {
    const r = analyse(typed(rect(40, 50), 12, "condo"));
    const court = byId(r, "midrise");
    expect(court.form).toBe("court");
    expect(court.floors[0].shape.length).toBe(2);
    expect(court.footprint).toBeCloseTo(court.floors[0].area, 0);
    expect(court.openArea).toBeCloseTo(2000 - court.floors[0].area, 0);
    const slab = byId(r, "garden");
    expect(slab.form).toBe("slab");
    expect(extent(slab)).toBeLessThanOrEqual(22.01);
  });
  it("tower plates keep to the usual size for the type", () => {
    for (const use of ["condo", "hotel", "office"] as const) {
      const tower = byId(analyse(typed(rect(90, 110), 20, use)), "tower");
      expect(tower.floors[0].area).toBeLessThanOrEqual(PROFILES[use].towerPlate);
      expect(tower.floors.length).toBeLessThanOrEqual(60);
    }
  });
  it("a hotel gets a podium with a slimmer, shallow bar of rooms on it", () => {
    const d = byId(analyse(typed(rect(40, 50), 12, "hotel")), "stepped");
    expect(d.form).toBe("podium");
    expect(d.floors[3].area).toBeLessThan(d.floors[0].area * 0.8);
    expect(d.floors[2].area).toBe(d.floors[0].area);
    expect(extent(d)).toBeLessThanOrEqual(20.01);
  });
  it("retail stays low and wide: a shopping centre only where it reaches 10,000 m2", () => {
    expect(analyse(typed(rect(40, 50), 12, "retail")).designs.every((d) => d.height < 23)).toBe(true);
    const big = byId(analyse(typed(rect(90, 110), 20, "retail")), "tower");
    expect(big.gfa).toBeGreaterThanOrEqual(10000);
    expect(big.floors.length).toBeLessThanOrEqual(8);
  });
  it("a taller ground floor lifts every floor above it", () => {
    const d = byId(analyse(typed(rect(40, 50), 12, "condo")), "midrise");
    expect(d.floors[0].z1).toBe(4.5);
    expect(d.floors[1].z0).toBe(4.5);
    expect(d.height).toBeCloseTo(4.5 + (d.floors.length - 1) * 3.2, 6);
    expect(d.height).toBeLessThan(23);
  });
  it("states a yield for the type", () => {
    const condo = byId(analyse(typed(rect(40, 50), 12, "condo")), "midrise");
    expect(condo.headline).toBe(`about ${Math.floor((condo.gfa * 0.75) / 35)} units`);
    expect(byId(analyse(typed(rect(40, 50), 12, "hotel")), "midrise").headline).toMatch(/rooms$/);
    expect(byId(analyse(typed(rect(40, 50), 12, "office")), "midrise").headline).toMatch(/lettable$/);
  });
});

describe("any plot shape", () => {
  const L: Ring = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 25 }, { x: 25, y: 25 }, { x: 25, y: 70 }, { x: 0, y: 70 }];
  it("an L-shaped plot keeps every setback, including round the inner corner", () => {
    const inp = input(L, [0], 16);
    const r = analyse(inp);
    expect(r.ok).toBe(true);
    for (const d of r.designs) { expect(d.passes).toBe(true); audit(d, inp, r.plotArea); }
  });
  it("gives the same answer whichever way round the plot is drawn", () => {
    const fwd = analyse(input(L, [0], 16));
    const rev = [...L].reverse();
    // reversed ring: the road edge (60,0)-(0,0) is now edge 4
    const back = analyse(input(rev, [4], 16));
    expect(back.designs.map((d) => Math.round(d.gfa))).toEqual(fwd.designs.map((d) => Math.round(d.gfa)));
  });
  it("a corner plot on two roads obeys both", () => {
    const inp: Input = { ...input(rect(45, 45), [0], 12), edges: [{ road: true, width: 12 }, { road: true, width: 8 }, { road: false, width: 0 }, { road: false, width: 0 }] };
    const r = analyse(inp);
    expect(r.ok).toBe(true);
    for (const d of r.designs) audit(d, inp, r.plotArea);
  });
  it("a triangle and a skinny trapezium work", () => {
    for (const p of [[{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 10, y: 60 }], [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 70, y: 22 }, { x: 5, y: 18 }]] as Ring[]) {
      const inp = input(p, [0], 14);
      const r = analyse(inp);
      expect(r.ok).toBe(true);
      for (const d of r.designs) audit(d, inp, r.plotArea);
    }
  });
});

describe("bad input is reported, not crashed on", () => {
  it("rejects a self-crossing outline", () => {
    const bow: Ring = [{ x: 0, y: 0 }, { x: 40, y: 40 }, { x: 40, y: 0 }, { x: 0, y: 40 }];
    const r = analyse(input(bow, [0], 12));
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatch(/crosses itself/);
  });
  it("rejects too few corners, a speck, and a plot with no road", () => {
    expect(analyse(input([{ x: 0, y: 0 }, { x: 1, y: 1 }], [0], 12)).ok).toBe(false);
    expect(analyse(input(rect(3, 3), [0], 12)).problems[0]).toMatch(/too small/);
    expect(analyse(input(rect(40, 50), [], 12)).problems[0]).toMatch(/faces a public road/);
  });
  it("says so when nothing fits", () => {
    const r = analyse(input(rect(5, 30), [0], 12));
    expect(r.ok).toBe(false);
    expect(r.designs).toEqual([]);
    expect(r.problems[0]).toMatch(/No building fits/);
  });
  it("survives NaN and absurd floor heights", () => {
    expect(analyse(input([{ x: 0, y: 0 }, { x: NaN, y: 0 }, { x: 5, y: 9 }], [0], 12)).ok).toBe(false);
    expect(analyse(input(rect(40, 50), [0], 12, { floorHeight: 0 })).ok).toBe(false);
  });
});

describe("the ceiling says what holds the floor area back", () => {
  const kind = (inp: Input) => { const r = analyse(inp); expect(r.ceiling!.best).toBe(Math.max(...r.designs.map((d) => d.gfa))); expect(r.ceiling!.allowed).toBe(r.maxFloorArea); return r.ceiling!; };
  it("a narrow road keeps the building out of the tall class", () => {
    const c = kind(input(rect(60, 80), [0], 8));
    expect(c.kind).toBe("road");
    expect(c.unlock).toMatch(/10 m wide/);
  });
  it("a road under 18 m stops a big plot at 30,000 m²", () => {
    const c = kind(input(rect(90, 90), [0], 12));
    expect(c.kind).toBe("size");
    expect(c.best).toBeLessThanOrEqual(30000);
    expect(c.reason).toMatch(/18 m wide/);
  });
  it("on a road of 18 m the same plot is no longer stopped at 30,000 m²", () => {
    const c = kind(input(rect(90, 90), [0], 18));
    expect(c.kind).not.toBe("size");
    expect(c.best).toBeGreaterThan(30000);
  });
  it("a size condition on the building type is named", () => {
    const c = kind(input(rect(60, 80), [0], 12, { use: "office" }));
    expect(["use", "shape", "far"]).toContain(c.kind);
    if (sizeCondition("office", 12, false) && c.best >= sizeCondition("office", 12, false)!.cap * 0.95) expect(c.kind).toBe("use");
  });
  it("a small plot on a wide road is held back by its shape or by nothing", () => {
    const c = kind(input(rect(30, 40), [0], 30));
    expect(["shape", "far"]).toContain(c.kind);
  });
  it("there is no ceiling when nothing fits", () => {
    expect(analyse(input(rect(5, 30), [0], 12)).ceiling).toBeNull();
  });
  it("a stepped design under 23 m is not called a tower", () => {
    for (const w of [8, 12, 18, 30]) for (const size of [[60, 80], [90, 90], [120, 70]]) {
      const d = byId(analyse(input(rect(size[0], size[1]), [0], w)), "stepped");
      if (d) expect(d.name).toBe(d.height < 23 ? "Stepped block" : "Stepped tower");
    }
  });
});
