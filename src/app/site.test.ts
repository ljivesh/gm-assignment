import { describe, expect, it } from "vitest";
import { greenShare, roadsThrough, type Site, type SiteGreen } from "./site";
import type { Ring } from "../core/geom";

const square = (x: number, y: number, s: number): Ring => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const site = (green: SiteGreen[] | null): Site => ({ id: "t", zone: [], buildings: [], roads: [], stations: [], green, trees: [], signals: [], crossings: [], paved: [], land: [] });
const g = (ring: Ring, kind: SiteGreen["kind"] = "green"): SiteGreen => ({ ring, kind, wooded: false });
const plot = square(-10, -10, 20); // centred on the origin
const circle = Math.PI * 500 * 500;

describe("green space near the plot", () => {
  it("has no answer without green data", () => {
    expect(greenShare(plot, site(null))).toBeNull();
    expect(greenShare(plot, null)).toBeNull();
  });
  it("is zero where nothing is mapped", () => {
    expect(greenShare(plot, site([]))!.share).toBe(0);
  });
  it("counts overlapping shapes once", () => {
    const r = greenShare(plot, site([g(square(0, 0, 100)), g(square(50, 0, 100)), g([...square(20, 20, 30)].reverse())]))!;
    expect(r.area).toBeCloseTo(15000, 0);
    expect(r.share).toBeCloseTo(15000 / circle, 3);
  });
  it("clips a shape that crosses the 500 m line", () => {
    // A 200 m wide strip from x = 400 to 600: only the part inside the circle counts.
    const r = greenShare(plot, site([g([{ x: 400, y: -100 }, { x: 600, y: -100 }, { x: 600, y: 100 }, { x: 400, y: 100 }])]))!;
    expect(r.area).toBeGreaterThan(17000);
    expect(r.area).toBeLessThan(20000);
  });
  it("leaves out water and pitches", () => {
    expect(greenShare(plot, site([g(square(0, 0, 100), "water"), g(square(200, 0, 50), "pitch")]))!.area).toBe(0);
  });
  it("is the whole circle inside one huge park", () => {
    expect(greenShare(plot, site([g(square(-2000, -2000, 4000))]))!.share).toBeCloseTo(1, 2);
  });
  it("ignores green beyond the radius", () => {
    expect(greenShare(plot, site([g(square(700, 700, 100))]))!.area).toBe(0);
  });
});

describe("roads through a plot", () => {
  const square = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 60 }, { x: 0, y: 60 }];
  const road = (line: { x: number; y: number }[], kind = "residential", elevated = false) => ({ line, w: 6, est: true, kind, name: "Soi Test", elevated });
  const withRoads = (...roads: ReturnType<typeof road>[]): Site => ({ ...site(null), roads });
  it("names a road that crosses the inside", () => {
    expect(roadsThrough(square, withRoads(road([{ x: -40, y: 30 }, { x: 100, y: 30 }])))).toEqual(["Soi Test"]);
  });
  it("ignores a road along an edge, one outside, a service lane and a flyover", () => {
    expect(roadsThrough(square, withRoads(road([{ x: -40, y: -3 }, { x: 100, y: -3 }])))).toEqual([]);
    expect(roadsThrough(square, withRoads(road([{ x: -40, y: 1 }, { x: 100, y: 1 }])))).toEqual([]);
    expect(roadsThrough(square, withRoads(road([{ x: -40, y: 90 }, { x: 100, y: 90 }])))).toEqual([]);
    expect(roadsThrough(square, withRoads(road([{ x: -40, y: 30 }, { x: 100, y: 30 }], "service")))).toEqual([]);
    expect(roadsThrough(square, withRoads(road([{ x: -40, y: 30 }, { x: 100, y: 30 }], "residential", true)))).toEqual([]);
  });
  it("ignores a road that only clips a corner", () => {
    expect(roadsThrough(square, withRoads(road([{ x: -5, y: 6 }, { x: 6, y: -5 }])))).toEqual([]);
  });
});
