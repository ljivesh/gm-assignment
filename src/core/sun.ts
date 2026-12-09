// Where the sun stands over Bangkok at a given date and clock time. Standard textbook formulas (declination,
// equation of time, hour angle); good to about a degree, which is plenty for a shadow study.
export const BANGKOK = { lat: 13.76, lon: 100.55, utcOffset: 7 };

/** The three dates a shadow study usually shows: the longest, middle and shortest days. */
export const SUN_DAYS = [
  { id: "jun", label: "21 Jun", day: 172 },
  { id: "mar", label: "21 Mar", day: 80 },
  { id: "dec", label: "21 Dec", day: 355 },
] as const;

const RAD = Math.PI / 180;

/**
 * Altitude above the horizon and azimuth (clockwise from north), both in degrees.
 * `hour` is local clock time, for example 13.5 for 13:30.
 */
export function sunPosition(dayOfYear: number, hour: number, at = BANGKOK): { altitude: number; azimuth: number } {
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365) * RAD;
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minutes
  const solar = hour + (4 * (at.lon - 15 * at.utcOffset) + eot) / 60;
  const h = 15 * (solar - 12) * RAD;
  const lat = at.lat * RAD;
  const altitude = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(h)) / RAD;
  const azimuth = (Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / RAD + 180 + 360) % 360;
  return { altitude, azimuth };
}
