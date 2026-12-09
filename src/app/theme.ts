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
    ground: "#e8e8e8",
    road: "#fafafa",
    elevatedRoad: "#b5b5b5",
    /** Surrounding buildings with a recorded height, and with an estimated one. */
    building: "#e2e2e2",
    buildingEstimated: "#f2f2f2",
    plot: "#ffffff",
    /** The design's faces are a lighter tint of brand so they stay orange when lit and shaded. */
    design: "#f08c4a",
    designLine: "#7a2e0b",
    /** Glazing and trim on the design's drawn facade: darker and lighter tints of the same orange. */
    designGlass: "#a85a2a",
    designTrim: "#f9cdab",
    designRoof: "#f6b78a",
    /** Windows on surrounding buildings, a shade under their wall. */
    buildingWindow: "#e3e7ea",
    /** Open ground on the plot: paving, planted ground and trees. */
    paving: "#f4f2ee",
    planted: "#b9d3a8",
    tree: "#7fae6b",
    /** Road markings and kerbs. */
    marking: "#d9d9d9",
    skyLight: "#ffffff",
    groundLight: "#d6d6d6",
  },
} as const;
