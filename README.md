# Plot study: Bangkok zone ย.9

Draw a plot on the map and see the rules that apply, the space a building may fill, and designs that fit, each with a pass/fail checklist. Built for the General Machines assignment.

Live at https://gm.menma.me. Write-up and decisions log at https://gm.menma.me/writeup.

## Run it

```bash
npm install
npm run dev      # local dev server
npm test         # rule engine tests, including 600 random plots
npm run build    # renders WRITEUP.md, type-checks, builds to dist/
```

## Where things are

| Path | What |
|---|---|
| `src/core/rules.ts` | Rule values with their clause references |
| `src/core/geom.ts` | Polygon maths on an integer grid (Clipper2) |
| `src/core/analyse.ts` | Allowed space, designs and the checklist for one plot |
| `src/core/programme.ts` | What each building type usually looks like (floor heights, depth, tower plate, yield). Assumptions, not rules |
| `src/app/facades.ts`, `src/app/landscape.ts` | Drawn facades per building type; paving, planted ground and trees on the plot |
| `src/core/*.test.ts` | Worked example, edge cases and a randomised test |
| `src/app/` | Map, 3D scene, guided steps and workspace panels |
| `DESIGN.md` | The design language: colours, type, spacing, icons, components |
| `src/index.css`, `src/app/theme.ts` | The two places that mirror the design tokens |
| `METHOD.md` | How the tool works and its limits, rendered to `/method` at build time by `scripts/writeup.mjs` |
| `scripts/bake-site.mjs` | Downloads OpenStreetMap surroundings per ย.9 block into `public/data/site/`. `--green` adds parks, gardens, grass, water, pitches and trees to blocks already baked; `--street` adds mapped traffic signals and pedestrian crossings; `--paved` adds mapped car parks, marketplaces, construction or cleared sites, orchards, and land use (homes, business, civic grounds) |
| `data/zones/` | ย.9 block outlines with the checks run on them |

## Sources

Rules: Bangkok Comprehensive Plan 2013 (clause 16), Bangkok Building Control Ordinance 2001 (clauses 49 to 55), Ministerial Regulation 33. Surroundings © OpenStreetMap contributors (ODbL). Base map: OpenFreeMap. Vehicle and tree models: Car Kit and Nature Kit by Kenney (www.kenney.nl), Creative Commons Zero; only the nine files used are in `public/models/`, with the licence text beside them.

This is a first-pass study, not a permit check. Limits are listed in the write-up.
