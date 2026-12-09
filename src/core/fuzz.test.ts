// Randomised plots: the engine must never throw, and every design it offers must pass its own checklist.
import { describe, expect, it } from "vitest";
import { analyse, type EdgeSpec } from "./analyse";
import type { Ring } from "./geom";
import { Y9, type UseType } from "./rules";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const USES: UseType[] = ["condo", "hotel", "office", "retail"];

function randomCase(r: () => number) {
  const n = 3 + Math.floor(r() * 8);
  const scale = 4 + r() * r() * 150;
  const stretch = 0.15 + r() * 2;
  const star = r() < 0.5; // star-shaped (often concave) or fully random (often self-crossing)
  const plot: Ring = [];
  const angles = Array.from({ length: n }, () => r() * Math.PI * 2);
  if (star) angles.sort((a, b) => a - b);
  for (const a of angles) {
    const rad = scale * (0.25 + r() * 0.75);
    plot.push({ x: Math.cos(a) * rad + 500 * (r() - 0.5), y: Math.sin(a) * rad * stretch });
  }
  if (r() < 0.3) plot.reverse();
  if (r() < 0.05) plot.push({ ...plot[0] }); // duplicate corner
  if (r() < 0.05) plot.splice(1, 0, { x: (plot[0].x + plot[1].x) / 2, y: (plot[0].y + plot[1].y) / 2 }); // collinear corner
  const widths = [0.5, 3, 4, 5.9, 6, 8, 9.99, 10, 12, 16, 18, 20, 20.01, 30, 60, 200];
  const edges: EdgeSpec[] = plot.map(() => ({ road: r() < 0.35, width: widths[Math.floor(r() * widths.length)] }));
  if (r() < 0.9 && !edges.some((e) => e.road)) edges[Math.floor(r() * edges.length)].road = true;
  const floorHeight = [2.4, 3, 3.2, 4, 5.75, 6][Math.floor(r() * 6)];
  return {
    plot, edges, use: USES[Math.floor(r() * 4)], floorHeight, nearStation: r() < 0.3,
    groundHeight: r() < 0.5 ? undefined : floorHeight + Math.round(r() * 20) / 10,
    show: { setbacks: r() < 0.8, height: r() < 0.8 },
  };
}

describe("random plots", () => {
  it("never throws and only offers designs that pass", () => {
    const r = rng(20261208);
    let withDesigns = 0, slowest = 0;
    for (let k = 0; k < 600; k++) {
      const input = randomCase(r);
      const t0 = performance.now();
      const res = analyse(input);
      slowest = Math.max(slowest, performance.now() - t0);
      const tag = `case ${k}: ${JSON.stringify(input)}`;
      if (!res.ok) { expect(res.problems.length, tag).toBeGreaterThan(0); expect(res.designs.length, tag).toBe(0); continue; }
      withDesigns++;
      for (const d of res.designs) {
        const failed = d.checks.filter((c) => c.status === "fail").map((c) => `${c.label}: ${c.value} vs ${c.limit}`);
        expect(failed, `${d.id} in ${tag}`).toEqual([]);
        const sum = d.floors.reduce((s, f) => s + f.area, 0);
        expect(Math.round(sum * 10) / 10, tag).toBe(d.gfa);
        expect(d.gfa, tag).toBeLessThanOrEqual(Y9.far * res.plotArea + 1e-6);
        expect(d.footprint, tag).toBeLessThanOrEqual(res.plotArea + 1e-6);
        for (const f of d.floors) expect(Number.isFinite(f.area) && f.area > 0, tag).toBe(true);
      }
      for (const s of [...res.envelope.low, ...res.envelope.tall]) expect(s.area, tag).toBeLessThanOrEqual(res.plotArea + 0.5);
    }
    expect(withDesigns).toBeGreaterThan(100);
    console.log(`designs in ${withDesigns} of 600 cases; slowest ${slowest.toFixed(0)} ms`);
  }, 120000);
});
