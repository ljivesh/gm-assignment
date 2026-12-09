import type { UseType } from "../core/rules";

// Colours for the two renderers that cannot read CSS variables: the map layers and the 3D scene.
// The source of truth is the token table in DESIGN.md; src/index.css mirrors the same values.
export const THEME = {
  text: "#1a1a1a",
  textMuted: "#5f5f5f",
  surface: "#ffffff",
  /** The selected design and the road edge. */
  brand: "#e8590c",
  /** The allowed space, and nothing else. */
  space: "#1c7ed6",
  spaceLine: "#1864ab",
  /** Zone ย.9 shading on the map. */
  zone: "#a8641b",
  scene: {
    sky: "#f0f1f2",
    /** Top of the sky; it fades down to `sky` at the horizon. */
    skyTop: "#dbe4ec",
    ground: "#eceae5",
    road: "#c6c8ca",
    elevatedRoad: "#b3b1ad",
    trunk: "#8c7b6b",
    /** Surrounding buildings with a recorded height, and with an estimated one. */
    building: "#e2e2e2",
    buildingEstimated: "#f2f2f2",
    plot: "#ffffff",
    /** Wall colours for surrounding buildings, picked per building. Muted, so the design stays the brightest thing. */
    neighbours: ["#ebe6dc", "#e6d9c2", "#dccdb4", "#dcc0b0", "#c9d3dc", "#cfd6cb"],
    /** Roofs lean towards this concrete grey. */
    roof: "#c9c8c4",
    /** Tile roofs on small houses, and the things that stand on flat roofs: stair cores, water tanks, air-conditioning units. */
    tiles: ["#b06a52", "#a25f4c", "#93908b", "#7f6c60", "#b78d6f"],
    /** On the design's roof: a timber deck, pool water, solar panels. */
    timber: "#cdb08a",
    pool: "#6fc3dc",
    solar: "#34425a",
    roofCore: "#c4c0b8",
    roofTank: "#9fb3c2",
    roofUnit: "#b6b9bd",
    /** Windows on surrounding buildings, a shade under their wall. */
    buildingWindow: "#d6e0ea",
    /** Open ground on the plot: paving, planted ground and trees. */
    paving: "#f4f2ee",
    planted: "#b9d3a8",
    tree: "#7fae6b",
    /** Mapped open ground around the site. Paler than `planted`, so the design's own planting stands out. */
    park: "#c6dbb3",
    water: "#bcd5e6",
    pitch: "#dde0cc",
    /** Pavements beside the roads, mapped car parks and marketplaces. */
    pavement: "#dcdad4",
    parking: "#d2d3d4",
    market: "#e8dcc6",
    /** Construction and cleared sites: bare earth. */
    works: "#d6c7ae",
    /** Land use, as mapped: faint tints for ground used for homes, business, or civic and institutional grounds. */
    landHomes: "#ebe3d3",
    landBusiness: "#dde2ea",
    landCivic: "#e6dde9",
    /** Street life. Until the vehicle models load, boxes in these muted paints stand in; the pink and the yellow-green are Bangkok taxis. */
    vehicles: ["#f4f4f1", "#cfd2d6", "#8d9299", "#4b4f55", "#e795ad", "#d9c64f", "#7d8fa6"],
    trucks: ["#e9e7e1", "#5a86c4"],
    vehicleGlass: "#3a4450",
    people: ["#5b6470", "#8a6f5c", "#a7b0ba", "#6f8472", "#b98f7a"],
    pole: "#6b6f75",
    lamp: { green: "#35d07f", amber: "#ffb020", red: "#ff4136", off: "#2c2f33" },
    /** Road centre lines. */
    marking: "#ffffff",
    /** The design in 3D wears its building type's colour. Condo's is a lighter tint of brand. */
    use: { condo: "#f08c4a", hotel: "#a48fd4", office: "#57b0a6", retail: "#e2b340" },
    /** Light at the ends of the day: low sun, the sky at the horizon and overhead. */
    sunLow: "#ffb074",
    /** The sun itself, its path across the sky and the ray to the plot. */
    sun: "#f5a524",
    skyDawn: "#f6dac6",
    skyTopDawn: "#bcc6dc",
    skyLight: "#ffffff",
    groundLight: "#d6d6d6",
  },
} as const;

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};

/** The wall, glazing, trim, roof and outline colours of a design, all tints of its type's colour. */
export function designColours(use: UseType) {
  const wall = THEME.scene.use[use];
  return { wall, glass: mix(wall, "#3a2a20", 0.45), trim: mix(wall, "#ffffff", 0.6), roof: mix(wall, "#ffffff", 0.32), line: mix(wall, "#1a1a1a", 0.6) };
}
