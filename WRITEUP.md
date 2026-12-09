# Write-up

<!-- Headings follow the seven parts in section 5 of the brief, in order. The write-up text is Jivesh's own. -->

## 1. Live link
https://gm.menma.me

## 2. Repo
https://github.com/ljivesh/gm-assignment

## 3. One-pager

### What I understood

### What I did, and why

### Technical decisions, and why
<!-- The stack, how the allowed space is worked out, where the site data comes from, how it stays smooth. -->

### What's still wrong, and what I'd do next

## 4. Transcripts
<!-- A short note above the links: what the AI missed, how I knew, what made me catch it, how I researched it. -->

<!-- Two or three raw transcripts, starting with the session that started the assignment. -->

## 5. My setup

1. **Tools, models and agents I use day to day, and for what:**
2. **How I run them:**
3. **Tokens or money per month:**
4. **Most ambitious thing built mostly with AI, and where the AI broke:**
5. **How I get up to speed on a new codebase or domain:**
6. **3D, vision, diffusion, local or open-source models:**

## 6. My best project
<!-- One link, and a line on which parts were mine. -->

## 7. About me

- **Who I am:**
- **Links:** [Résumé](https://menma.me/resume) · [LinkedIn](https://linkedin.com/in/jivesh-lakhani) · [GitHub](https://github.com/ljivesh)
- **Projects:**
- **Anything else:**

## Appendix: decisions log
No questions are answered, so each call is written down here with the time it was made (UTC).

| Time | Decision | Why |
|---|---|---|
| 2026-12-08 05:20 | Started the assignment. Deadline 2026-12-10 05:20 UTC. | |
| 2026-12-08 06:10 | Build on the 2013 Bangkok Comprehensive Plan, not the 4th revision. | The 4th revision is still a draft; its public display closed 9 Nov 2026 and it is expected in force around 2027. |
| 2026-12-08 06:40 | Take rule values from the primary Thai texts: the 2013 plan regulation, the Bangkok Building Control Ordinance 2001 and Ministerial Regulation 33. | Secondary sources disagreed on road-width thresholds; the originals settle them. |
| 2026-12-08 08:50 | Zone: ย.9 (high-density residential, inner city served by mass transit). FAR 7:1, open space 4.5% of floor area (clause 16). | A condo is unrestricted there, and the 500 m station and road-width conditions make the building type change the answer. |
| 2026-12-08 08:55 | Zone boundaries: the city's ย.9 polygons, taken from another candidate's public repo (SparshKaushik/bangkok-plot-envelope), location only. | Bangkok's planning server blocks requests from outside Thailand. Checked before use: FAR and open space match the regulation, and 26 of 31 block boundaries sit a median 6 m or less from an OpenStreetMap road, canal or rail line. |
| 2026-12-08 09:15 | Demo neighbourhood: block ย.9-14 in Din Daeng (3.0 km²). | Best on both checks among 12 ย.9 blocks: boundary a median 1.2 m from OpenStreetMap roads, 7,453 OSM buildings covering 36% of the block, 50% of them with a floor count. |
| 2026-12-08 14:25 | Stack: a static site. Vite, React, TypeScript, React Three Fiber for 3D, MapLibre with OpenFreeMap tiles for the map, Clipper2 for polygon maths. No server, database or login (Next.js with Postgres and auth was considered). | Every calculation runs in the browser, so results update as a corner is dragged. A study is shared through its link. A backend would add hours and things to break without helping anything the brief asks for. |
| 2026-12-08 14:25 | Drawing is a small layer of our own on the map, not a drawing library. | Corner dragging and clicking an edge to mark the road side need to live in one layer. |
| 2026-12-08 14:30 | Allowed space: the plot minus a round-ended strip along every edge (road setback or side setback), then, metre by metre, minus the band the road height rule removes. Integer grid of 0.1 mm, worked in a frame centred on the plot. | Works for any outline, including concave ones, and returns "nothing fits" instead of failing. Floor plates are cut from the same polygons, so floor areas add up by construction. |
| 2026-12-08 14:30 | Two building classes are computed side by side: under 23 m and under 10,000 m² (ordinary setbacks), and tall or extra-large (6 m from every boundary, road of 10 m or more, 12 m of frontage). | Ministerial Regulation 33 changes the setbacks at those thresholds, so one envelope cannot serve both. |
| 2026-12-08 14:30 | Height rule on a plot with several roads: every road the plot faces is applied. | The ordinance (cl. 49) names "the nearest road". Applying all of them is the strict reading: it can understate what is allowed, never overstate it. |
| 2026-12-08 14:30 | Assumptions, each shown in the tool: floor-to-floor 3.2 m (editable); the plot's road edge is the road boundary; side walls have windows (2 m, then 3 m above 9 m); 50 m² gross per hotel room for the 80-room condition; hotel, office and retail need 10% open space, housing 30%; station distance is from the plot outline to the OpenStreetMap station point, with a manual override. | None of these can be read from a map. Each takes the cautious side or can be changed by the user. |
| 2026-12-08 14:37 | Surroundings: OpenStreetMap buildings, roads and stations, downloaded once per ย.9 block and stored as static files. Building height from the tag, else floors × 3.2 m, else a guess by footprint, drawn paler. Road width by road class, always editable. | The demo must not depend on a third-party server. OpenStreetMap has almost no road widths for Bangkok, so the width is offered as an estimate and the user corrects it. |
| 2026-12-08 14:45 | Service lanes are not picked automatically as the road a plot faces. | They are usually private. The user can still mark that edge by hand. |
| 2026-12-08 14:50 | Not modelled: floor-area bonuses (plan cl. 51 to 57), parking, environmental assessment, special local ordinances. The checklist lists them as "not checked". | Not confirmed from a primary text in the time. An unchecked rule must not read as a pass. |
| 2026-12-08 14:50 | A plot outside ย.9, or across its boundary, gets no result. | Other zones have other limits. No answer is better than a wrong one. |
| 2026-12-08 15:00 | Floor areas are stated to 0.1 m² and the schedule sums exactly to the total. | The brief asks that floor areas add up; rounding each row separately would leave a visible mismatch. |
| 2026-12-08 15:00 | When several floor counts give the same floor area, the mid-rise takes the most floors (more open ground) and the tall design the fewest (lowest building that uses the area). | A rule was needed for ties; without one a large plot got a one-storey "mid-rise". |
| 2026-12-08 16:39 | Interface reworked: four guided steps over the map (plot, road, building, results), then a workspace with inputs and designs on the left, the 3D view in the centre with the map as a swappable inset, and the checklist, floor areas and rules on the right. Built with Tailwind and shadcn/ui. | One long side panel hid the order of the inputs and squeezed the 3D view. A fresh visit now starts at step one; a shared link opens on its results. |
| 2026-12-09 02:00 | One design language, written down in `DESIGN.md` (Google Labs DESIGN.md format, WCAG 2.2 AA numbers): neutral chrome, colour only where it means something, five type styles, Inter with IBM Plex Sans Thai, one icon size, two radii, one shadow. Map, 3D scene and legend read their colours from one table. | Fonts, sizes, colours and icons had drifted apart across the panels, the map and the 3D view; the named font was never loaded. |
| 2026-12-09 05:30 | The designs now differ by building type. Condo and hotel get a courtyard block and a slab no deeper than 22 m or 20 m; towers keep to a usual floor size (1,500, 1,200, 2,500 m²); a hotel gets a podium with a bar of rooms on it; retail stays low and becomes a shopping centre only where it reaches 10,000 m². Each type has its own floor heights and a taller ground floor, and each design states a yield (units, rooms or lettable area). | A developer picks a building type to get that type of building. Before, the type changed two numbers and every type got the same four boxes. |
| 2026-12-09 05:30 | Floor heights, building depth, tower floor size, unit size and net share are planning assumptions, not rules. They are listed as assumptions in the tool and the legal checklist does not use them. A courtyard counts as open space. | Mixing my assumptions into the legal checks would make a pass or fail untrustworthy. A courtyard is open to the sky, which is what the open-space rules measure. |
| 2026-12-09 05:30 | One building per plot, and a straight tower stops at 60 floors. On a very large plot the tower then uses less than the allowed floor area; the tool says what share it uses. | Several towers on one plot need rules for the distance between them, which I have not checked. |
| 2026-12-09 05:30 | The 3D view draws facades in code (one tile per bay and per floor), planted ground sized to the required planted area, trees, road centre lines and a sky. Roof details are flat. No photo textures. | A drawn facade shows the real floor count; a photo would not line up with it. Anything standing above the roof would poke out of the allowed space and misstate the height. |
| 2026-12-09 06:30 | Sun study in the 3D view: a time slider (06:00 to 18:30), three dates (21 June, 21 March, 21 December) and play. The sun's position is computed for Bangkok, so the shadows are true to within about a degree. Light and sky warm towards sunrise and sunset. The design is coloured by building type (condo orange, hotel violet, office teal, retail gold); roads are asphalt grey and the surrounding buildings each take one of six muted wall colours. Parks and water are not drawn. The sun and its path for the day are drawn far off in the sky, and a dial on the ground round the plot shows, hour by hour, where the sunlight comes from. |
| 2026-12-09 06:50 | Workspace tidied: one toolbar over the 3D view, with the rule switches, the sun study and the colour key opening only on request; the inputs fold to a short summary under the design cards; estimates moved into an "Areas and yield" tab; the steps shrink to a text trail once results show. | Too many things sat on the 3D view at once and two of them overlapped. A client should see the building and the verdict first. |
| 2026-12-09 06:50 | Sky is now drei's atmospheric sky with a weak bloom and light shafts (`@react-three/postprocessing`). drei's soft shadows were tried and removed: on this three.js version they made every shadow disappear. | The sun study showed shadows but no sunlight. The effects are kept weak so a view towards the sun does not wash out the model. | Shadow on the neighbours is one of the first things a developer is asked about. A colour per type makes it obvious which type is on screen. The site data I baked has no parks or water and re-fetching 31 blocks would take hours. |
| 2026-12-09 07:40 | Green space added: parks, gardens, grass, water, pitches and mapped trees from OpenStreetMap are drawn round the site, and the plot summary gives the share of ground within 500 m that is mapped green. Overlaps count once; water and pitches are left out. Trees inside parks are dotted in for looks and labelled as such. | The surroundings had no parks or water, and a developer wants to know how green the area is. It is context, not a rule: no check uses it. OpenStreetMap under-maps greenery (street trees, private gardens), so the figure is a floor; a true canopy figure needs satellite imagery. |
| 2026-12-09 07:45 | Street life added: zebra crossings and traffic signals at their mapped OpenStreetMap positions, and illustrative vehicles and people moving along the real roads. Traffic keeps left, queues, stops at red and turns at junctions. A toolbar switch turns the movers off; it starts off under reduced-motion settings. | Makes the site read as a street, not a model. Signals and crossings are drawn only where mapped, so most ย.9 streets show crossings but no signals: placing signals by guesswork would put false facts on a real site. The traffic is labelled illustrative in the Key. |
| 2026-12-09 08:05 | Bare ground explained and partly filled: a pavement strip beside public roads (1.8 m, assumed), and car parks and marketplaces where OpenStreetMap maps them. The Key now says bare ground means "nothing mapped here", not vacant. | Checked what the map holds within 160 m of the example plot: 16 things besides buildings and roads. Most gaps are simply unmapped, and only satellite imagery would settle them. |
| 2026-12-09 08:05 | Buildings detailed in code, not swapped for downloaded models. Neighbours keep their mapped footprint and total height and gain tile roofs on small houses, parapets, roof clutter and a darker ground floor. The design gains glass set back behind slab edges, piers, balcony fronts, a parapet and a roof by type (pool, solar panels, parking bays). | A stock model cannot follow a real footprint or a computed design. All design detail is cut inside the checked outline and below the checked height, because I could not confirm that parapets and lift overruns are excluded when height is measured against the road rule. So nothing drawn can contradict the checklist. A test enforces this for every design. |
| 2026-12-09 08:10 | Ready-made models used only for vehicles and trees: five vehicles from Kenney's Car Kit and four trees from the Nature Kit, about 1.1 MB in all. Motorcycles and people stay simple shapes. Buses became delivery trucks. | Both kits state Creative Commons Zero on their pages and in the licence file inside each download, which is kept beside the models. These things are illustrative already, so a stock model misleads nobody. The car kit has no bus or motorcycle. If a model fails to load, the old boxes and ball trees are drawn. |
| 2026-12-09 08:19 | Construction or cleared sites and orchards added to the drawn ground.  | A plot by the Thailand Cultural Centre looked like it stood in a desert. OpenStreetMap has few buildings there because it is open grounds, a metro construction site and an orchard, so those are now drawn. |
| 2026-12-09 08:26 | Mapped land use (homes, business, civic grounds) drawn as three faint ground tints under everything else. Ground with no mapping at all stays bare. | Jivesh still found the ground empty after the orchards went in. A land-use label says who uses the land, not what covers it, so it gets a tint and a Key line saying exactly that, and no detail. |
| 2026-12-09 08:53 | The 3D view now stays mounted, hidden and paused, when the visitor goes back to an earlier step. Cached wall tiles also mark themselves for re-upload if a view ever disposes them. | Found while walking the whole flow: going back a step and returning to the results turned every neighbouring wall black and dropped the first road label. Both came from tearing the 3D view down and rebuilding it. A direct link never showed it, which is why earlier checks missed it. |
| 2026-12-09 09:39 | The results now open with "Most you can build": the largest design's floor area, its share of what the zone's ratio allows, and the one thing holding it back (road width, a size condition, the 30,000 m² limit, or the plot's shape), with what would lift it where one input would. A stepped design under 23 m is called a block, not a tower. | Walking the site as a visitor, a 7,539 m² plot showed designs at FAR 1.33 and 3.98 of an allowed 7 with no reason given. The reasons were already computed; they were not shown. No rule changed. |
| 2026-12-09 09:41 | The road step warns about inputs that look wrong: an edge marked as a road where no public road is mapped, a mapped road running through the plot, and a typed width far from the map's. It warns and does not block. | I broke it myself: a diagonal edge through existing buildings was accepted as a 10 m road, and a soi through the middle of the plot went unmentioned. Every setback and height limit hangs on this input. It does not block because the map can be out of date and the developer may know better. |
| 2026-12-09 09:42 | The tool's "Method" links now open a method page of its own (`METHOD.md`, served at `/method`): what is checked and from which clause, how each rule is read, what is estimated, what is only illustration, and what is not checked. | The links used to open this write-up, so a visitor asking how the tool works landed on a job application. The method page is assembled from what the checklist and the rule tables already state. |
| 2026-12-09 09:44 | A fresh visit opens on a map of all ย.9 land with a short intro card: "See the example" first, "Draw my plot" second. The pen is no longer active on arrival, and the map says "Loading map…" until its tiles arrive. No address search. | The old landing was a blank grey panel for a few seconds, then a street-level view of one block with the pen already on, so a stray click started a plot. A visitor could not tell what the tool does or where it works. Address search needs an outside geocoding service that can fail in front of a reviewer; it is a known gap. |
| 2026-12-09 09:48 | Elevated roads are drawn as bridges: a deck with thickness and parapets on piers, sloping down as a ramp where the mapped bridge ends on a ground road. Short bridges with both ends on the ground stay low. | Jivesh's screenshot on Charoen Rat Road showed the expressway off-ramp as a flat sheet hanging 11 m up and stopping dead beside the plot. The map gives the line and that it is a bridge; deck height (9 m), ramp length and piers are illustration and the method page says so. |
| 2026-12-09 09:50 | A "Compare" tab puts the designs side by side (floor area, share of allowed, FAR, floors, height, open ground, yield, checks passed); clicking a name selects that design. A plot whose outline crosses itself shows no area and no fill, only the message and the corners to fix. | Choosing between designs meant clicking each card and remembering numbers. The table computes nothing new; it lays out what the cards and checklists already hold. A crossed outline used to show "0 m²" and a stray grey shape, which read as a result. |
| 2026-12-09 09:57 | The flyover deck is surfaced like the roads below it: the same asphalt colour, a solid line inside each parapet and a dashed centre line, with the parapets, underside and piers in a lighter concrete. | Jivesh: "flyover still does not look like roads". The bridge shape was right but it was one flat grey, so it read as a slab. No traffic is drawn on it. |

Times from 14:25 on are to the nearest five minutes.
