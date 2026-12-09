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
    skyLight: "#ffffff",
    groundLight: "#d6d6d6",
  },
} as const;
