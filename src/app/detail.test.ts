import { describe, expect, it } from "vitest";
import { analyse, type EdgeSpec } from "../core/analyse";
import { shapeArea, subtract, type Ring } from "../core/geom";
import { PROFILES } from "../core/programme";
import type { UseType } from "../core/rules";
import { detailFor, partsWithHosts } from "./detail";

const plots: Ring[] = [
  [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 45 }, { x: 0, y: 45 }],
  [{ x: 0, y: 0 }, { x: 52, y: -8 }, { x: 70, y: 30 }, { x: 40, y: 58 }, { x: -6, y: 40 }],
  [{ x: 0, y: 0 }, { x: 90, y: 0 }, { x: 90, y: 30 }, { x: 40, y: 30 }, { x: 40, y: 80 }, { x: 0, y: 80 }],
];
const uses: UseType[] = ["condo", "hotel", "office", "retail"];

describe("design detail", () => {
  it("never leaves the outline or the height the checks were run on", () => {
    let seen = 0;
    for (const plot of plots) for (const use of uses) {
      const edges: EdgeSpec[] = plot.map((_, i) => ({ road: i === 0, width: i === 0 ? 16 : 0 }));
      const fh = PROFILES[use].floorHeight;
      const r = analyse({ plot, edges, use, floorHeight: fh, groundHeight: PROFILES[use].groundHeight, nearStation: false });
      for (const design of r.designs) {
        const d = detailFor(design, 6, { x: (plot[0].x + plot[1].x) / 2, y: (plot[0].y + plot[1].y) / 2 });
        for (const { part, host } of partsWithHosts(design, d)) {
          seen++;
          // Nothing sticks out sideways: the part minus its floor's outline is (all but) nothing.
          expect(shapeArea(subtract(part.shape, host))).toBeLessThan(0.02);
          expect(part.z0).toBeGreaterThanOrEqual(-1e-6);
          expect(part.z1).toBeLessThanOrEqual(design.height + 1e-6);
        }
        for (const flat of [d.deck, d.pool, d.poolDeck]) if (flat) {
          expect(flat.z).toBeLessThan(design.height);
          expect(shapeArea(subtract(flat.shape, design.floors[design.floors.length - 1].shape))).toBeLessThan(0.02);
        }
        expect(d.glass).toHaveLength(design.floors.length);
        expect(d.piers.length).toBeGreaterThan(0);
      }
    }
    expect(seen).toBeGreaterThan(500);
  });
  it("gives each building type its own roof", () => {
    const plot = plots[0], edges: EdgeSpec[] = plot.map((_, i) => ({ road: i === 0, width: i === 0 ? 16 : 0 }));
    const roofOf = (use: UseType) => {
      const r = analyse({ plot, edges, use, floorHeight: PROFILES[use].floorHeight, groundHeight: PROFILES[use].groundHeight, nearStation: false });
      return detailFor(r.designs[0], 6, null);
    };
    // The first condo and hotel designs here are courtyard blocks: a deck round the court, and no pool over it.
    expect(roofOf("condo").poolDeck).not.toBeNull();
    expect(roofOf("hotel").poolDeck).not.toBeNull();
    expect(roofOf("office").panels.length).toBeGreaterThan(5);
    expect(roofOf("retail").bays.length).toBeGreaterThan(5);
    expect(roofOf("office").pool).toBeNull();
    expect(roofOf("condo").entrance).toBeNull();
  });
});
