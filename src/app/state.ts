import type { LngLat } from "../core/geom";
import type { UseType } from "../core/rules";

/** What the user has said about one plot edge. `null` means "work it out from the map". */
export type EdgeChoice = { road: boolean; width: number } | null;

export type Study = {
  corners: LngLat[];
  /** One entry per edge; edge i runs from corner i to corner i+1. */
  choices: EdgeChoice[];
  use: UseType;
  floorHeight: number;
  /** null = decide from the nearest station's distance. */
  station: boolean | null;
};

export const EXAMPLE: Study = {
  corners: [[100.556747, 13.765298], [100.556599, 13.76491], [100.556263, 13.765012], [100.556147, 13.765226], [100.556302, 13.765477]],
  choices: [null, null, null, null, null],
  use: "condo",
  floorHeight: 3.2,
  station: null,
};

const USES: UseType[] = ["condo", "hotel", "office", "retail"];

/** The study as a URL fragment, so a link reopens the same plot. */
export function encode(s: Study): string {
  if (s.corners.length < 3) return "";
  const p = s.corners.map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`).join(";");
  const e = s.choices.map((c) => (c === null ? "a" : c.road ? `r${c.width}` : "n")).join(".");
  return `p=${p}&e=${e}&u=${s.use}&f=${s.floorHeight}${s.station === null ? "" : `&s=${s.station ? 1 : 0}`}`;
}

export function decode(hash: string): Study | null {
  try {
    const q = new URLSearchParams(hash.replace(/^#/, ""));
    const p = q.get("p");
    if (!p) return null;
    const corners = p.split(";").map((t) => t.split(",").map(Number) as LngLat);
    if (corners.length < 3 || corners.length > 60) return null;
    if (corners.some((c) => c.length !== 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90)) return null;
    const parts = (q.get("e") ?? "").split(".");
    const choices: EdgeChoice[] = corners.map((_, i) => {
      const t = parts[i] ?? "a";
      if (t === "n") return { road: false, width: 0 };
      if (t.startsWith("r")) { const w = Number(t.slice(1)); return Number.isFinite(w) && w > 0 && w <= 100 ? { road: true, width: w } : null; }
      return null;
    });
    const use = USES.includes(q.get("u") as UseType) ? (q.get("u") as UseType) : "condo";
    const f = Number(q.get("f"));
    const s = q.get("s");
    return { corners, choices, use, floorHeight: f >= 2.4 && f <= 6 ? f : 3.2, station: s === null ? null : s === "1" };
  } catch {
    return null;
  }
}
