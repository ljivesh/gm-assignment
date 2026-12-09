import { describe, expect, it } from "vitest";
import { at, axisOf, buildStreet, CYCLE, makeLane, runsWithin, signalState, step, walkerAt } from "./street";
import type { SiteRoad } from "./site";

const road = (line: [number, number][], w = 12, kind = "secondary"): SiteRoad => ({ line: line.map(([x, y]) => ({ x, y })), w, est: false, kind, name: "", elevated: false });
const O = { x: 0, y: 0 };

describe("lanes", () => {
  it("keep traffic on the left of its direction of travel", () => {
    // Heading east, left is north (+y). Heading west, left is south.
    expect(at(makeLane([{ x: 0, y: 0 }, { x: 100, y: 0 }], 3, 5, 12), 50)).toMatchObject({ x: 50, y: 3 });
    expect(at(makeLane([{ x: 100, y: 0 }, { x: 0, y: 0 }], 3, 5, 12), 50)).toMatchObject({ x: 50, y: -3 });
  });
  it("never place anything beyond the ends", () => {
    const l = makeLane([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }], 0, 5, 8);
    expect(l.length).toBe(70);
    expect(at(l, -5)).toMatchObject({ x: 0, y: 0 });
    expect(at(l, 999)).toMatchObject({ x: 40, y: 30 });
  });
  it("are cut to the part of the road near the plot", () => {
    const runs = runsWithin([{ x: -500, y: 0 }, { x: -100, y: 0 }, { x: 100, y: 0 }, { x: 500, y: 0 }], O, 320);
    expect(runs).toEqual([[{ x: -320, y: 0 }, { x: -100, y: 0 }, { x: 100, y: 0 }, { x: 320, y: 0 }]]);
    // A long straight road with no corner inside the circle still counts, and one that misses it does not.
    expect(runsWithin([{ x: -900, y: 10 }, { x: 900, y: 10 }], O, 320)[0]).toHaveLength(2);
    expect(runsWithin([{ x: -900, y: 400 }, { x: 900, y: 400 }], O, 320)).toEqual([]);
  });
});

describe("signals", () => {
  it("never show green to crossing roads at once", () => {
    for (let t = 0; t < CYCLE; t += 0.25) expect(signalState(0, t) === "green" && signalState(1, t) === "green").toBe(false);
  });
  it("give each axis a green", () => {
    expect(signalState(0, 1)).toBe("green");
    expect(signalState(1, 1)).toBe("red");
    expect(signalState(1, CYCLE / 2 + 1)).toBe("green");
  });
  it("sort roads into two axes by bearing", () => {
    expect(axisOf(1, 0.2)).toBe(0);
    expect(axisOf(0.2, -1)).toBe(1);
  });
});

describe("traffic", () => {
  const roads = [road([[-300, 0], [0, 0]]), road([[0, 0], [300, 0]]), road([[0, -300], [0, 0]]), road([[0, 0], [0, 300]])];
  it("is the same every time for the same roads", () => {
    expect(buildStreet(roads, [], O)).toEqual(buildStreet(roads, [], O));
  });
  it("puts vehicles and people on the streets, within the caps", () => {
    const s = buildStreet(roads, [], O);
    expect(s.vehicles.length).toBeGreaterThan(8);
    expect(s.vehicles.length).toBeLessThanOrEqual(70);
    expect(s.walkers.length).toBeGreaterThan(4);
    expect(s.walkers.length).toBeLessThanOrEqual(80);
  });
  it("keeps every vehicle on its lane, in order, without overlap, over two minutes", () => {
    const s = buildStreet(roads, [{ x: 0, y: 0 }], O);
    for (let t = 0; t < 120; t += 1 / 30) step(s, 1 / 30, t);
    expect(s.order.flat().sort((a, b) => a - b)).toEqual(s.vehicles.map((_, i) => i));
    s.order.forEach((ids, li) => {
      for (let k = 0; k < ids.length; k++) {
        const v = s.vehicles[ids[k]];
        expect(v.lane).toBe(li);
        expect(v.s).toBeGreaterThanOrEqual(0);
        expect(v.s).toBeLessThanOrEqual(s.lanes[li].length);
        if (k) { const behind = s.vehicles[ids[k - 1]]; expect(v.s - behind.s).toBeGreaterThanOrEqual((v.len + behind.len) / 2 - 0.01); }
      }
    });
  });
  it("turns into the roads that lead on, not back the way it came", () => {
    const s = buildStreet(roads, [], O);
    s.lanes.forEach((l, i) => expect(l.next).not.toContain(i ^ 1));
    expect(s.lanes.some((l) => l.next.length === 3)).toBe(true);
  });
  it("holds at a red signal and moves off on green", () => {
    const s = buildStreet([road([[-200, 0], [0, 0]]), road([[0, 0], [200, 0]])], [{ x: 0, y: 0 }], O);
    const li = s.lanes.findIndex((l) => l.stops.length > 0 && l.line[0].x === -200);
    const lane = s.lanes[li], stop = lane.stops[0];
    expect(stop.axis).toBe(0);
    s.vehicles.length = 0; s.order.forEach((o) => (o.length = 0));
    s.vehicles.push({ lane: li, s: stop.s - 30, kind: "car", len: 4.3, tint: 0, hops: 0 }, { lane: li, s: stop.s - 45, kind: "car", len: 4.3, tint: 1, hops: 0 });
    s.order[li].push(1, 0);
    // Axis 0 is red from 13 s to 28 s.
    for (let t = 14; t < 27; t += 1 / 30) step(s, 1 / 30, t);
    expect(s.vehicles[0].s + 4.3 / 2).toBeCloseTo(stop.s, 1);
    expect(s.vehicles[0].s - s.vehicles[1].s).toBeCloseTo(4.3 + 2.5, 1);
    for (let t = 28; t < 28.5; t += 1 / 30) step(s, 1 / 30, t);
    expect(s.vehicles[0].s + 4.3 / 2).toBeGreaterThan(stop.s + 3);
  });
});

describe("people", () => {
  it("walk the kerb, off the carriageway, and turn back at the ends", () => {
    const s = buildStreet([road([[-200, 0], [200, 0]], 8, "residential")], [], O);
    expect(s.walkers.length).toBeGreaterThan(0);
    for (const w of s.walkers) for (let t = 0; t < 600; t += 7) {
      const p = walkerAt(s, w, t);
      expect(Math.abs(p.y)).toBeCloseTo(8 / 2 + 0.9, 5);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(200);
    }
  });
});
