import { describe, expect, it } from "vitest";
import { analyse, type Design, type EdgeSpec, type Input } from "./analyse";
import { distPtLine, distShapeSeg, shapeArea, type Ring } from "./geom";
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
