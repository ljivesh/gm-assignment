import { describe, expect, it } from "vitest";
import { pointInRing, type Ring } from "../core/geom";
import { boxCorners, longAxis, PARAPET, roofFor } from "./roofs";

const rect = (w: number, d: number, x = 0, y = 0, turn = 0): Ring =>
  [[0, 0], [w, 0], [w, d], [0, d]].map(([px, py]) => ({ x: x + px * Math.cos(turn) - py * Math.sin(turn), y: y + px * Math.sin(turn) + py * Math.cos(turn) }));

describe("roofs on surrounding buildings", () => {
  it("finds the long direction of a turned footprint", () => {
    const a = longAxis(rect(20, 8, 5, 5, 0.6));
    expect(a.along).toBeCloseTo(20, 5);
    expect(a.across).toBeCloseTo(8, 5);
    expect(Math.abs(a.ux)).toBeCloseTo(Math.cos(0.6), 5);
  });
  it("gives a small low house a pitched roof that tops out at the mapped height", () => {
    const r = roofFor(rect(12, 8), 7);
    expect(r.kind).toBe("pitched");
    if (r.kind !== "pitched") return;
    expect(r.top).toBe(7);
    expect(r.eave).toBeLessThan(7);
    expect(r.eave).toBeGreaterThan(4);
    // The ridge runs along the long side, inside the footprint.
    expect(Math.hypot(r.ridge[1].x - r.ridge[0].x, r.ridge[1].y - r.ridge[0].y)).toBeCloseTo(4, 5);
    for (const p of r.ridge) expect(pointInRing(p, rect(12, 8))).toBe(true);
  });
  it("keeps big, tall or odd-shaped buildings flat", () => {
    expect(roofFor(rect(40, 30), 7).kind).toBe("flat");
    expect(roofFor(rect(12, 8), 20).kind).toBe("flat");
    const ell: Ring = [{ x: 0, y: 0 }, { x: 14, y: 0 }, { x: 14, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 14 }, { x: 0, y: 14 }];
    expect(roofFor(ell, 7).kind).toBe("flat");
  });
  it("puts roof clutter wholly on the roof, clear of the edge and of each other", () => {
    for (const ring of [rect(40, 18, 100, -50, 0.4), rect(60, 60), rect(25, 12, -300, 80, 2)]) {
      const r = roofFor(ring, 18);
      expect(r.kind).toBe("flat");
      if (r.kind !== "flat") continue;
      expect(r.deck).toBe(18 - PARAPET);
      expect(r.boxes.length).toBeGreaterThan(2);
      for (const b of r.boxes) for (const p of boxCorners(b, 0.9)) expect(pointInRing(p, ring)).toBe(true);
      r.boxes.forEach((a, i) => r.boxes.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1)));
    }
  });
  it("is the same every time", () => {
    expect(roofFor(rect(40, 18, 7, 9), 18)).toEqual(roofFor(rect(40, 18, 7, 9), 18));
  });
  it("crowns a tower with an enclosure inside its outline", () => {
    const ring = rect(30, 24), r = roofFor(ring, 80);
    expect(r.kind === "flat" && r.crown).toBeTruthy();
    if (r.kind === "flat" && r.crown) for (const p of r.crown) expect(pointInRing(p, ring)).toBe(true);
  });
});
