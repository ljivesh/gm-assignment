// Rule values for zone ย.9, each tied to the clause it comes from.
// plan = Ministerial Regulation enforcing the Bangkok Comprehensive Plan B.E. 2556 (2013)
// ord  = Bangkok Metropolitan Administration Ordinance on Building Control B.E. 2544 (2001)
// mr33 = Ministerial Regulation No. 33 (B.E. 2535), as amended

export type UseType = "condo" | "hotel" | "office" | "retail";

export const USES: Record<UseType, { label: string; residential: boolean }> = {
  condo: { label: "Condominium", residential: true },
  hotel: { label: "Hotel", residential: false },
  office: { label: "Office", residential: false },
  retail: { label: "Retail", residential: false },
};

export const CLAUSE = {
  far: "Plan 2013, cl. 16 (1)",
  osr: "Plan 2013, cl. 16 (2)",
  use: "Plan 2013, cl. 16",
  height: "BMA Ordinance 2001, cl. 49",
  roadSetback: "BMA Ordinance 2001, cl. 50",
  openSpace: "BMA Ordinance 2001, cl. 52",
  sideSetback: "BMA Ordinance 2001, cl. 54",
  tallDef: "MR 33, cl. 1",
  tallRoad: "MR 33, cl. 2",
  tallSetback: "MR 33, cl. 4",
  tallOpenSpace: "MR 33, cl. 6",
} as const;

export const Y9 = {
  zone: "ย.9",
  zoneName: "Residential, high density",
  far: 7,
  /** Open space as a share of total floor area. */
  osr: 0.045,
  /** Share of the required open space that must be permeable, planted ground. */
  permeableShare: 0.5,
};

/** A building is "tall" at 23 m and "extra large" at 10,000 m2 of floor area. Either brings MR 33 into play. */
export const TALL_HEIGHT = 23;
export const XL_AREA = 10000;
export const TALL_SETBACK = 6;
export const TALL_FRONTAGE = 12;
export const TALL_ROAD = 10;
export const XXL_AREA = 30000;
export const XXL_ROAD = 18;
export const STATION_RADIUS = 500;

/** Open space as a share of the plot: 30% where people live, 10% otherwise. */
export const openSpaceShare = (use: UseType) => (USES[use].residential ? 0.3 : 0.1);

/**
 * Distance a building over 2 storeys or 8 m must keep from the plot's road edge.
 * Roads under 10 m: 6 m from the road's centre line. 10 to 20 m: a tenth of the width. Over 20 m: 2 m.
 * The plot edge is taken to be the road boundary.
 */
export function roadSetback(roadWidth: number, tall: boolean): number {
  const base = roadWidth < 10 ? Math.max(0, 6 - roadWidth / 2) : roadWidth <= 20 ? roadWidth / 10 : 2;
  return tall ? Math.max(TALL_SETBACK, base) : base;
}

/**
 * Distance from a side or rear boundary for a floor whose top is at height z.
 * Walls are assumed to have windows: 2 m up to 9 m high, 3 m above. Tall and extra-large buildings keep 6 m.
 */
export function sideSetback(z: number, tall: boolean): number {
  return tall ? TALL_SETBACK : z <= 9 ? 2 : 3;
}

/** Largest height allowed at a point: twice the horizontal distance to the far side of the road. */
export const heightLimit = (distToRoadEdge: number, roadWidth: number) => 2 * (distToRoadEdge + roadWidth);

/** Gross floor area assumed per hotel room, to turn the 80-room condition into an area. */
export const HOTEL_M2_PER_ROOM = 50;

export type UseCondition = { cap: number; reason: string } | null;

/**
 * Floor-area ceiling that the zone puts on a use when the road is too narrow and no rail station is within 500 m.
 * Returns null when the use is unrestricted on this plot.
 */
export function sizeCondition(use: UseType, roadWidth: number, nearStation: boolean): UseCondition {
  if (nearStation) return null;
  if (use === "hotel" && roadWidth < 12) {
    return { cap: 80 * HOTEL_M2_PER_ROOM, reason: "A hotel over 80 rooms needs a road of 12 m or more, or a rail station within 500 m" };
  }
  if (use === "office" && roadWidth < 16) {
    return { cap: XL_AREA, reason: "An office over 10,000 m² needs a road of 16 m or more, or a rail station within 500 m" };
  }
  if (use === "retail") {
    if (roadWidth < 12) return { cap: 5000, reason: "Retail over 5,000 m² needs a road of 12 m or more, or a rail station within 500 m" };
    if (roadWidth < 16) return { cap: XL_AREA, reason: "Retail over 10,000 m² needs a road of 16 m or more, or a rail station within 500 m" };
  }
  return null;
}
