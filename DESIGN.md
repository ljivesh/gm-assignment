---
version: alpha
name: Plot study
description: A working tool for reading a building plot. Neutral chrome, colour only where it carries meaning, numbers first.
colors:
  primary: "#1a1a1a"
  on-primary: "#ffffff"
  canvas: "#f5f5f5"
  surface: "#ffffff"
  subtle: "#f0f0f0"
  border: "#e5e5e5"
  control-border: "#8f8f8f"
  text: "#1a1a1a"
  text-secondary: "#5f5f5f"
  brand: "#e8590c"
  brand-ink: "#c2410c"
  space: "#1c7ed6"
  space-ink: "#1864ab"
  ok: "#2f9e44"
  ok-ink: "#237a36"
  fail: "#c92a2a"
  zone: "#a8641b"
  scene:
    sky: "#f0f1f2"
    sky-top: "#dbe4ec"
    ground: "#eceae5"
    road: "#c6c8ca"
    elevated-road: "#d8d4cb"
    building: "#e2e2e2"
    building-estimated: "#f2f2f2"
    plot: "#ffffff"
    neighbour-1: "#ebe6dc"
    neighbour-2: "#e6d9c2"
    neighbour-3: "#dccdb4"
    neighbour-4: "#dcc0b0"
    neighbour-5: "#c9d3dc"
    neighbour-6: "#cfd6cb"
    roof: "#c9c8c4"
    use-condo: "#f08c4a"
    use-hotel: "#a48fd4"
    use-office: "#57b0a6"
    use-retail: "#e2b340"
    building-window: "#d6e0ea"
    trunk: "#8c7b6b"
    sun-low: "#ffb074"
    sun: "#f5a524"
    sky-dawn: "#f6dac6"
    sky-top-dawn: "#bcc6dc"
    paving: "#f4f2ee"
    planted: "#b9d3a8"
    park: "#c6dbb3"
    water: "#bcd5e6"
    pitch: "#dde0cc"
    pavement: "#dcdad4"
    parking: "#d2d3d4"
    market: "#e8dcc6"
    works: "#d6c7ae"
    land-homes: "#ebe3d3"
    land-business: "#dde2ea"
    land-civic: "#e6dde9"
    timber: "#cdb08a"
    pool: "#6fc3dc"
    solar: "#34425a"
    roof-core: "#c4c0b8"
    roof-tank: "#9fb3c2"
    roof-unit: "#b6b9bd"
    vehicle-glass: "#3a4450"
    pole: "#6b6f75"
    lamp-green: "#35d07f"
    lamp-amber: "#ffb020"
    lamp-red: "#ff4136"
    tree: "#7fae6b"
    marking: "#ffffff"
typography:
  title:
    fontFamily: Inter Variable
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.005em
  body:
    fontFamily: Inter Variable
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  caption:
    fontFamily: Inter Variable
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
  label:
    fontFamily: Inter Variable
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.06em
  figure:
    fontFamily: Inter Variable
    fontSize: 18px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.01em
    fontFeature: tnum
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
rounded:
  control: 6px
  card: 8px
  pill: 9999px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 32px
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 32px
  toolbar-item:
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 28px
  number-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 32px
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    padding: 16px
  floating-panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
  design-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: 12px
  notice:
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: 12px
  page:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
  stat-block:
    backgroundColor: "{colors.subtle}"
    rounded: "{rounded.control}"
    padding: 12px
  help-text:
    textColor: "{colors.text-secondary}"
    typography: "{typography.caption}"
  badge-pass:
    textColor: "{colors.ok-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
  badge-fail:
    textColor: "{colors.fail}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
  toolbar-item-space-on:
    textColor: "{colors.space-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: 28px
  scene-label-road:
    backgroundColor: "{colors.brand-ink}"
    textColor: "{colors.on-primary}"
    typography: "{typography.caption}"
    rounded: "{rounded.control}"
---

# Plot study design language

This file is the source of truth for how the tool looks. The tokens above are mirrored in two places and nowhere else: `src/index.css` (CSS variables and the type utilities) and `src/app/theme.ts` (the map layers and the 3D scene, which cannot read CSS variables). Change a value here first, then in those two files.

Linting: `npx @google/design.md lint DESIGN.md` reports no errors. It does warn that some colours are not referenced by a component. Those are the border colours, the mark colours (`brand`, `space`, `ok`), `zone` and the `scene` group: they colour lines, icons, map layers and 3D materials, which the format's component properties (background, text, typography, radius, size) cannot express. Their use is defined in the Colors section below.

It follows the [DESIGN.md format](https://github.com/google-labs-code/design.md) (alpha), [WCAG 2.2 level AA](https://www.w3.org/TR/WCAG22/), the naming style of the [Design Tokens Format 2025.10](https://www.designtokens.org/tr/2025.10/), and IBM Carbon's guidance for dense, task-focused ("productive") interfaces.

## Overview

A developer opens this tool to answer one question: what can be built on this plot? The plot, its surroundings and the numbers are the content. Everything else should get out of the way.

1. **The map and the 3D view carry the colour; the chrome is neutral.** Panels are white on light grey with hairline borders.
2. **Colour means something or it is not used.** Orange is the design and the road. Blue is the allowed space. Green and red are pass and fail. Brown is the zone on the map. No colour is decorative.
3. **Numbers are the content.** Every figure uses digits of equal width and a fixed rounding rule, because people compare them and add them up.
4. **Few choices, written down.** One typeface pair, five type styles, two radii, one shadow, one icon size. If something needs a sixth type style, the design is wrong, not the scale.

The interface is light only.

## Colors

| Token | Value | Use | Contrast on white |
|---|---|---|---|
| `primary`, `text` | `#1a1a1a` | Text, primary button, focus ring, plot outline | 17.40 |
| `text-secondary` | `#5f5f5f` | Labels, help text, clause references | 6.39 (5.60 on `subtle`) |
| `canvas` | `#f5f5f5` | Page background | |
| `surface` | `#ffffff` | Panels, cards, floating bars | |
| `subtle` | `#f0f0f0` | Stat blocks, hover, tab track | |
| `border` | `#e5e5e5` | Hairlines between sections; decorative, carries no meaning | |
| `control-border` | `#8f8f8f` | Outline of inputs and checkboxes | 3.23 |
| `brand` | `#e8590c` | The road edge, the selection ring and the selected card | 3.58 |
| `brand-ink` | `#c2410c` | Brand as text, and behind white text | 5.18 |
| `space` | `#1c7ed6` | The allowed space, only | 4.20 |
| `space-ink` | `#1864ab` | Space as text or line | 6.09 |
| `ok` | `#2f9e44` | Pass marks | 3.45 |
| `ok-ink` | `#237a36` | Pass as text | 5.37 |
| `fail` | `#c92a2a` | Fail marks and text, errors | 5.46 |
| `zone` | `#a8641b` | Zone ย.9 shading and outline on the map | 4.66 |

Rules:

- Text uses `text`, `text-secondary` or an `-ink` colour. These all reach 4.5:1 on `surface`, `canvas` and `subtle`. The plain `brand`, `space` and `ok` are for marks, fills and lines, where 3:1 is the bar, and never for text.
- Colour is never the only signal. Pass, fail, note and not-checked each have their own icon shape. The road edge is orange and also thicker and labelled. The allowed space is blue and also translucent with contour lines.
- Tints are the same colour at low opacity (`brand` at 5% for a selected card, `ok` at 10% behind a pass summary). No new hex values.

The 3D scene and the map use the same colours for the same things. The legend reads its swatches from these tokens, so it cannot drift from what is drawn.

| Meaning | Map | 3D scene |
|---|---|---|
| Plot | `text` outline, `text` fill at 14% | `text` outline on `scene.plot` |
| Road edge | `brand`, thicker line | `brand` line, `brand-ink` label |
| Allowed space | | `space` at 16%, `space-ink` contours every 4 m |
| Selected design | | Walls in the building type's colour (`scene.use-condo`, `use-hotel`, `use-office`, `use-retail`), with glazing, trim, roof and outline derived from it as darker and lighter tints |
| Planted ground | | `scene.planted` beds and roof terraces, `scene.tree` trees, on `scene.paving` |
| Paved ground | | `scene.pavement` strips beside public roads (1.8 m, an assumption), `scene.parking`, `scene.market` and `scene.works` (construction or cleared sites) where mapped. Mapped orchards are drawn as green with trees. Under all of these, mapped land use shows as three faint tints (`scene.land-homes`, `scene.land-business`, `scene.land-civic`): they say who uses the ground, not what covers it, so they stay faint and never carry detail. Bare `scene.ground` means nothing is mapped there |
| Roofs of neighbours | | Tile reds and greys on small houses; on flat roofs `scene.roof-core`, `scene.roof-tank`, `scene.roof-unit` |
| Roof of the design | | `scene.timber` deck and `scene.pool` (condo, hotel), `scene.solar` panels (office), white bay lines (retail) |
| Street life | | Cars, taxis, vans and delivery trucks are ready-made low-poly models in their own paint (Kenney, CC0); trees are models from the same author, recoloured to `scene.tree` and `scene.trunk`. Until the models load, and for motorcycles, plain boxes in muted paints with `scene.vehicle-glass` stand in; people in five muted tones; signal poles `scene.pole` with `scene.lamp-*` lamps; zebra crossings in `scene.marking` |
| Mapped open ground | | `scene.park` parks, gardens and grass; `scene.water`; `scene.pitch` sports pitches. All paler than `scene.planted` |
| Zone ย.9 | `zone` at 10%, dashed outline | |
| Surroundings | base map | one of six muted wall colours (`scene.neighbour-1` to `neighbour-6`), fixed per building by its position, with `scene.building-window` windows and a roof leaning to `scene.roof`; the same colour mixed well towards white where the height is a guess; `scene.marking` road centre lines |
| Sun | | `scene.sun`: far off in the sky, the sun and a dashed path for the chosen day with a dot on each hour; on the ground, a dial round the plot with the same hours and an arrow showing where the sunlight comes from |
| Sky and light | | `scene.sky-top` overhead fading to `scene.sky` at the horizon; towards sunrise and sunset these shift to `scene.sky-top-dawn` and `scene.sky-dawn`, and sunlight to `scene.sun-low` |

`scene.use-condo` is a lighter tint of `brand`, so a condo still reads as orange once it is lit and shaded.

Facades are drawn in code, never photographs: one tile is one bay wide and one floor high, so the floor lines in the picture are the real floors. The design's facade uses only tints of its type's colour, and each building type has its own pattern (balconies for a condo, single windows for a hotel, ribbon glazing for an office, blank panels for retail). Green is used for planted ground and mapped green space and nothing else; the surroundings' green is the paler one, so the design's own planting stands out.

In the 3D view the design wears its building type's colour: orange for a condo, violet for a hotel, teal for an office, gold for retail. The same colour is the dot on the type buttons and the legend swatch. `brand` orange still marks the road edge and whatever is selected in the panels. Roads are asphalt grey with white centre lines; the rest of the surroundings stay near-neutral so the design is the most colourful thing in view.

The sky is drei's atmospheric sky, driven by the same sun position, with a light bloom and light shafts from the sun's disc. These are kept weak: a view towards the sun must not wash out the buildings.

The sun is real: its position is computed for Bangkok for the chosen date and time, so the shadows are a shadow study, not decoration. Sky light is kept low enough that sunlit ground never burns out to white. Nothing is drawn above a building's stated height: roof details are flat.

## Typography

Inter for Latin text and figures, IBM Plex Sans Thai for Thai (road names, ย.9). Both are bundled with the site; nothing is fetched from a font server. Weights: 400, 500 for emphasis, 600 for titles and figures.

| Style | Utility | Size / line | Use |
|---|---|---|---|
| title | `type-title` | 15 / 20, 600 | App name, panel and card titles |
| body | `type-body` | 13 / 18, 400 | The default for everything |
| caption | `type-caption` | 12 / 16, 400 | Help text, units, clause references, legend, 3D labels (600) |
| label | `type-label` | 11 / 14, 600, uppercase | Section headings, step counter |
| figure | `type-figure` | 18 / 22, 600 | The one large number on a design card |

- No other font sizes. Do not write `text-sm`, `text-[13px]` or similar.
- Every number gets `num` (tabular figures): stats, tables, inputs, badges with counts.
- The write-up page is long-form reading, so it uses the same faces one step larger (15 / 24 body) and the same table and label styles.

## Layout

A 4 px grid. Spacing tokens: 4, 8, 12, 16, 24.

- Panel padding 16. Gap between a section title and its content 12. Gap between controls 8. Gap between a line and its caption 4.
- Top bar 48 high. Left panel 320 wide, inspector 360 wide, the canvas takes the rest.
- Controls are 32 high. Items inside the floating toolbar are 28. Nothing interactive is smaller than 24 × 24, except links inside a sentence.
- Dense sections are fine (the checklist, the floor schedule). The page as a whole keeps resting space: the canvas is never covered by more than the toolbar, the legend and the map inset.
- Below 1024 px the panels stack under the canvas.

**Opt-in overlays.** Over the 3D view only four things show by default: the toolbar, the map inset, the Key button, and the road and height labels. Everything else opens on request and closes again: the rule switches (a popover from Rules), the sun study (a row under the toolbar, with its dial in the scene), and the colour key (a popover from Key). Notes that belong to the toolbar stack under it in one column, so they cannot overlap. In the side panels the same rule holds: the inputs fold to a three-line summary once results show, and estimates sit in a tab, not the header.

**Detail is carved, never added.** The design's outline and height are exactly what the checklist measured. Its detail (glass set back behind the slab edges, piers, balcony fronts, a parapet, a pool or panels on the roof) is cut inside that mass: nothing sticks out past the outline or above the checked height, so the picture can never break a rule the checklist passed. That is why there are no projecting balconies, canopies or lift overruns. Surrounding buildings follow the same idea: real footprint, real total height, and a roof form guessed within them.

**Motion.** The only things that move on their own are the street life (vehicles and people) and the sun while its play button is on. Street life has its own toolbar switch and starts off when the system asks for reduced motion. Moving things are small and muted: they must never pull the eye from the design.

**Step trail.** While the guided steps run, the top bar shows numbered pills. Once results are up they shrink to a plain text trail (Plot › Road › Building › Results), the current one in semibold; each is still a link back.

## Elevation & Depth

Two levels only.

- **Flat:** everything inside a panel. Separation comes from 1 px `border` hairlines, not shadows.
- **Floating:** anything that sits over the map or the 3D view (step card, toolbar, legend, map inset, scene labels). One shadow, `shadow-float`: `0 4px 16px rgb(0 0 0 / 0.10), 0 0 0 1px rgb(0 0 0 / 0.04)`, on an opaque `surface`.

No blur, no translucency in the chrome. Translucency is reserved for the allowed space in 3D.

## Shapes

- `rounded.control` 6 px: buttons, inputs, toggles, notices, inline boxes, scene labels.
- `rounded.card` 8 px: design cards, floating panels, the map inset.
- `rounded.pill`: step chips and status badges only.
- Legend swatches are square, like the things they stand for.

## Motion

Almost none. Colour changes on hover and selection use the browser default transition from the components (about 150 ms). The map eases to a new plot over 600 ms. The 3D camera cuts. Nothing animates on its own, and nothing delays a number from updating.

## Voice & Content Strategy

- Sentence case everywhere. The `label` style is uppercase by styling, not by typing.
- Plain words. Say what the rule is and what the plot has: "4.60 m · at least 1.20 m from the road boundary".
- A rule that was not checked says "Not checked". It never reads as a pass.
- Every rule and check cites its clause in `caption`, `text-secondary`.
- Units have a space before them: `12 m`, `1,400 m²`. Thousands use a comma.
- Rounding: areas to whole m² in summaries and cards; 0.1 m² in the floor schedule, which must sum exactly; heights and widths to 0.1 m; setbacks to 0.01 m; ratios to two decimals.
- Buttons say what they do: "Show results", "Go to the road step". No "OK" or "Submit".

## Components

Built from shadcn/ui primitives in `src/components/ui/`, whose defaults are set once to these tokens, and the shared pieces in `src/app/ui.tsx`. Call sites do not restyle them.

- **Button.** Primary (dark fill) for the one main action in view; outline for secondary; ghost inside bars. 32 high, `body` 500.
- **Segmented control.** Building type. The selected segment is the dark fill.
- **Number field.** Right-aligned, tabular, unit in `caption` after it. Invalid input is marked and not applied; leaving the field restores the last valid value.
- **Section title** (`SectionTitle`). `label`, `text-secondary`, optional action on the right.
- **Stat** (`Stat`). `caption` label over a semibold tabular value.
- **Notice** (`Notice`). The one way to say "you need to act on this": `brand` at 5% with a 40% `brand` border, warning icon in `brand-ink`, optional button. Used for no road, outside the zone, nothing fits.
- **Design card.** Name, pass or fail badge, the floor area as `figure`, one `caption` line of facts. Selected: `brand` border and ring, `brand` 5% fill.
- **Badge.** Pill, outline, `ok-ink` or `fail` text.
- **Tabs.** Checklist, Floor areas, Rules. Track in `subtle`.
- **Floating panel** (`FLOAT`). `surface`, 8 px radius, hairline, `shadow-float`.
- **Legend.** Square swatches taken from the tokens; a line swatch for the road edge.
- **Scene label.** `caption` 600 on `surface`; the road label is white on `brand-ink`.

**Icons.** Lucide only. 16 px (`size-4`), stroke 1.75, in the text colour. 14 px (`size-3.5`) inside 28 px toolbar items and small text buttons. An action has an icon and a label; an icon-only button needs `title` and `aria-label`. Only status icons are coloured: check circle `ok-ink`, cross circle `fail`, info and question circles `text-secondary`.

**Focus.** Every control shows a 2 px `primary` outline, offset 2 px, on keyboard focus.

## Do's and Don'ts

- Do take colours from the tokens. Don't type a hex value in a component, a map layer or a 3D material.
- Do use blue for the allowed space only. Don't use it for links, info boxes or selection.
- Do use `brand` for the design, the road and selection. Don't use it to decorate headings or buttons.
- Do use an `-ink` colour for coloured text. Don't put `brand`, `space` or `ok` text on white; they fail 4.5:1.
- Do use one of the five type utilities. Don't set a font size any other way.
- Do put `num` on anything numeric. Don't let digits shift width between values.
- Do separate with hairlines inside panels. Don't add shadows there; the shadow means "floating over the canvas".
- Do pair every coloured status with an icon or a label. Don't rely on colour alone.
- Do keep targets at 24 × 24 px or more. Don't shrink a control to fit; move it.
