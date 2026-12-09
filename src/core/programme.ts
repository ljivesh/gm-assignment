// What each building type usually looks like. None of this is law: these are planning assumptions, shown as
// assumptions in the tool. The legal checks in analyse.ts do not depend on them.
import { HOTEL_M2_PER_ROOM, type UseType } from "./rules";

export type Profile = {
  /** Usual floor-to-floor height of a typical floor and of the ground floor, in metres. */
  floorHeight: number;
  groundHeight: number;
  /** Deepest building that still gives every room daylight, wall to wall. Null where depth does not matter. */
  depth: number | null;
  /** Largest floor plate of a tower. */
  towerPlate: number;
  /** Share of the floor area that can be sold or let. */
  net: number;
  /** Net area of one unit, where the type is counted in units. */
  unit: number | null;
  names: { block: string; court: string; slab: string; garden: string; tower: string };
};

export const PROFILES: Record<UseType, Profile> = {
  condo: {
    floorHeight: 3.2, groundHeight: 4.5, depth: 22, towerPlate: 1500, net: 0.75, unit: 35,
    names: { block: "Mid-rise block", court: "Courtyard block", slab: "Slab block", garden: "Garden mid-rise", tower: "Slim tower" },
  },
  hotel: {
    floorHeight: 3.3, groundHeight: 5, depth: 20, towerPlate: 1200, net: 0.65, unit: null,
    names: { block: "Low-rise hotel", court: "Courtyard hotel", slab: "Slab hotel", garden: "Garden hotel", tower: "Hotel tower" },
  },
  office: {
    floorHeight: 4, groundHeight: 5, depth: null, towerPlate: 2500, net: 0.8, unit: null,
    names: { block: "Deep-plate block", court: "Courtyard block", slab: "Slab block", garden: "Garden block", tower: "Office tower" },
  },
  retail: {
    floorHeight: 5, groundHeight: 5.5, depth: null, towerPlate: Infinity, net: 0.65, unit: null,
    names: { block: "Retail block", court: "Courtyard block", slab: "Slab block", garden: "Plaza block", tower: "Shopping centre" },
  },
};

export type Figure = { label: string; value: string; note: string };

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");

/** Rough yield of a design for its type, from its floor area. */
export function figures(use: UseType, gfa: number, maxFloorArea: number): { headline: string; rows: Figure[] } {
  const p = PROFILES[use];
  const net = gfa * p.net;
  const used: Figure = { label: "Share of allowed floor area", value: `${n0((gfa / maxFloorArea) * 100)}%`, note: `of ${n0(maxFloorArea)} m²` };
  if (use === "condo") {
    const units = Math.floor(net / (p.unit as number));
    return { headline: `about ${n0(units)} units`, rows: [
      { label: "Units", value: `about ${n0(units)}`, note: `${p.unit} m² each` },
      { label: "Sellable area", value: `${n0(net)} m²`, note: `${n0(p.net * 100)}% of floor area` },
      used,
    ] };
  }
  if (use === "hotel") {
    const rooms = Math.floor(gfa / HOTEL_M2_PER_ROOM);
    return { headline: `about ${n0(rooms)} rooms`, rows: [
      { label: "Rooms", value: `about ${n0(rooms)}`, note: `${HOTEL_M2_PER_ROOM} m² of floor area per room` },
      { label: "Room area", value: `${n0(net)} m²`, note: `${n0(p.net * 100)}% of floor area` },
      used,
    ] };
  }
  return { headline: `${n0(net)} m² lettable`, rows: [
    { label: "Lettable area", value: `${n0(net)} m²`, note: `${n0(p.net * 100)}% of floor area` },
    used,
  ] };
}

export function assumptions(use: UseType, floorHeight: number, groundHeight: number): string[] {
  const p = PROFILES[use];
  const out = [
    `Floors are ${floorHeight} m floor to floor, with a ${groundHeight} m ground floor.`,
    "One building on the plot.",
  ];
  if (p.depth) out.push(`Slab and courtyard shapes are at most ${p.depth} m deep, so rooms on both sides get daylight.`);
  if (Number.isFinite(p.towerPlate)) out.push(`A tower floor is at most ${n0(p.towerPlate)} m².`);
  if (use === "condo") out.push(`${n0(p.net * 100)}% of the floor area is sellable; a unit is ${p.unit} m².`);
  else if (use === "hotel") out.push(`A room takes ${HOTEL_M2_PER_ROOM} m² of floor area, shared space included.`);
  else out.push(`${n0(p.net * 100)}% of the floor area is lettable.`);
  return out;
}
