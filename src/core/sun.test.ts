import { describe, expect, it } from "vitest";
import { sunPosition } from "./sun";

const MAR = 80, JUN = 172, DEC = 355;
/** Clock time at which the sun is highest, found by scanning the day. */
const noon = (day: number) => {
  let best = 0, alt = -90;
  for (let h = 11; h <= 13.5; h += 1 / 60) { const a = sunPosition(day, h).altitude; if (a > alt) { alt = a; best = h; } }
  return { hour: best, ...sunPosition(day, best) };
};
const sunrise = (day: number) => { for (let h = 4; h < 9; h += 1 / 60) if (sunPosition(day, h).altitude > 0) return h; return NaN; };

describe("sun over Bangkok", () => {
  it("is about 76 degrees up at noon on 21 March, to the south", () => {
    const n = noon(MAR);
    expect(n.altitude).toBeGreaterThan(75);
    expect(n.altitude).toBeLessThan(77.5);
    expect(Math.abs(n.azimuth - 180)).toBeLessThan(5);
  });
  it("passes to the north at noon on 21 June, because Bangkok is south of the Tropic of Cancer", () => {
    const n = noon(JUN);
    expect(n.altitude).toBeGreaterThan(79);
    expect(Math.min(n.azimuth, 360 - n.azimuth)).toBeLessThan(5);
  });
  it("is about 53 degrees up at noon on 21 December, to the south", () => {
    const n = noon(DEC);
    expect(n.altitude).toBeGreaterThan(51.5);
    expect(n.altitude).toBeLessThan(54);
    expect(Math.abs(n.azimuth - 180)).toBeLessThan(5);
  });
  it("rises between 05:45 and 06:45 on all three dates, and solar noon is a little after 12:00", () => {
    for (const d of [MAR, JUN, DEC]) {
      expect(sunrise(d)).toBeGreaterThan(5.75);
      expect(sunrise(d)).toBeLessThan(6.75);
      expect(noon(d).hour).toBeGreaterThan(12);
      expect(noon(d).hour).toBeLessThan(12.6);
    }
  });
  it("is in the east in the morning and the west in the afternoon", () => {
    for (const d of [MAR, JUN, DEC]) {
      expect(sunPosition(d, 8).azimuth).toBeLessThan(180);
      expect(sunPosition(d, 16).azimuth).toBeGreaterThan(180);
    }
  });
});
