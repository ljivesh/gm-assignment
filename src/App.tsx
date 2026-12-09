import { useCallback, useEffect, useMemo, useState } from "react";
import { analyse } from "./core/analyse";
import { centroid, makeProjection, type LngLat } from "./core/geom";
import { STATION_RADIUS, USES, type UseType } from "./core/rules";
import { Box, CarFront, Crosshair, Info, Layers, Maximize2, SlidersHorizontal, Sun } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { setSun, useSun } from "./app/sunStore";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FLOAT } from "./app/ui";
import type { PanelEdge, Show } from "./app/Inputs";
import Inspector from "./app/Inspector";
import LeftPanel from "./app/LeftPanel";
import MapView from "./app/MapView";
import Scene from "./app/Scene";
import StepFlow from "./app/StepFlow";
import SunBar from "./app/SunBar";
import { THEME } from "./app/theme";
import TopBar, { type Step } from "./app/TopBar";
import { greenShare, loadSite, loadZones, locate, nearestStation, roadForEdge, roadsThrough, type Site, type ZoneBlock } from "./app/site";
import { PROFILES } from "./core/programme";
import { decode, encode, EXAMPLE, type Study } from "./app/state";

const DEFAULT_WIDTH = 10;
const EMPTY: Study = { corners: [], choices: [], use: "condo", floorHeight: 3.2, station: null };
const FULL = "absolute inset-0";
const INSET = `absolute bottom-3 left-3 z-10 h-48 w-68 overflow-hidden ${FLOAT}`;

export default function App() {
  const [zones, setZones] = useState<{ blocks: ZoneBlock[]; geojson: unknown } | null>(null);
  const [zonesError, setZonesError] = useState(false);
  // A link opens straight on its results; a fresh visit starts at step one, looking at all the land the tool covers.
  const [linked] = useState(() => decode(window.location.hash));
  const [study, setStudy] = useState<Study>(linked ?? EMPTY);
  const [step, setStep] = useState<Step>(linked ? "results" : "plot");
  const [drawing, setDrawing] = useState(false);
  const [mainView, setMainView] = useState<"3d" | "map">("3d");
  const [site, setSite] = useState<Site | null>(null);
  const [designId, setDesignId] = useState<string | null>(null);
  const [show, setShow] = useState<Show>({ setbacks: true, height: true, envelope: true, design: true });
  const [focusKey, setFocusKey] = useState(1);

  useEffect(() => { loadZones().then(setZones).catch(() => setZonesError(true)); }, []);
  // A link pasted into an open tab changes only the fragment: load it as a new study.
  useEffect(() => {
    const onHash = () => {
      const next = decode(window.location.hash);
      if (!next) return;
      setDrawing(false); setStudy(next); setDesignId(null); setStep("results"); setFocusKey((k) => k + 1);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    const h = encode(study);
    window.history.replaceState(null, "", h ? `#${h}` : window.location.pathname);
  }, [study]);

  const located = useMemo(() => (zones && study.corners.length >= 3 ? locate(study.corners, zones.blocks) : { block: null, inside: false }), [zones, study.corners]);
  const block = located.block;
  const blockId = block?.id ?? null;
  useEffect(() => {
    let live = true;
    if (!blockId) { setSite(null); return; }
    loadSite(blockId).then((s) => { if (live) setSite(s); });
    return () => { live = false; };
  }, [blockId]);
  const siteHere = site && site.id === blockId ? site : null;

  const proj = useMemo(() => makeProjection(block?.origin ?? study.corners[0] ?? [100.5565, 13.7652]), [block, study.corners]);
  const plot = useMemo(() => study.corners.map(proj.toLocal), [study.corners, proj]);

  const edges: PanelEdge[] = useMemo(() => {
    if (plot.length < 3) return [];
    const inside = centroid(plot);
    return plot.map((a, i) => {
      const b = plot[(i + 1) % plot.length];
      const match = siteHere ? roadForEdge(a, b, siteHere, inside) : null;
      const choice = study.choices[i] ?? null;
      if (choice) {
        const unmapped = choice.road && !match && !!siteHere;
        return { index: i, road: choice.road, width: choice.width, name: match?.name ?? (choice.road ? (unmapped ? "Road (not on the map)" : "Road") : ""), estimated: false, auto: false, mapWidth: match?.width ?? null, unmapped };
      }
      return match
        ? { index: i, road: true, width: match.width, name: match.name, estimated: match.estimated, auto: true }
        : { index: i, road: false, width: 0, name: "", estimated: false, auto: true };
    });
  }, [plot, siteHere, study.choices]);

  const through = useMemo(() => roadsThrough(plot, siteHere), [plot, siteHere]);
  const station = useMemo(() => (plot.length >= 3 ? nearestStation(plot, siteHere) : null), [plot, siteHere]);
  const green = useMemo(() => greenShare(plot, siteHere)?.share ?? null, [plot, siteHere]);
  const nearStation = study.station ?? (station ? station.dist <= STATION_RADIUS : false);

  const status = study.corners.length < 3 ? "empty" : !zones ? "empty" : located.inside ? "ready" : block ? "partial" : "outside";
  const result = useMemo(() => {
    if (status !== "ready") return null;
    return analyse({
      plot, edges: edges.map((e) => ({ road: e.road, width: e.width, name: e.name })), use: study.use,
      floorHeight: study.floorHeight, groundHeight: Math.max(PROFILES[study.use].groundHeight, study.floorHeight), nearStation, show: { setbacks: show.setbacks, height: show.height },
    });
  }, [status, plot, edges, study.use, study.floorHeight, nearStation, show.setbacks, show.height]);

  const design = result?.designs.find((d) => d.id === designId) ?? result?.designs[0] ?? null;
  const envelope = result ? (design?.tier === "tall" ? result.envelope.tall : result.envelope.low) : [];

  const onCorners = useCallback((corners: LngLat[], kind: "move" | "new") => {
    if (kind === "new") {
      setStudy((s) => ({ ...s, corners, choices: corners.map(() => null), station: null }));
      setFocusKey((k) => k + 1);
    } else setStudy((s) => ({ ...s, corners }));
  }, []);
  const onInsert = useCallback((edge: number, at: LngLat) => setStudy((s) => {
    const corners = s.corners.slice(); corners.splice(edge + 1, 0, at);
    const choices = s.choices.slice(); choices.splice(edge + 1, 0, s.choices[edge] ?? null);
    return { ...s, corners, choices };
  }), []);
  const onDelete = useCallback((i: number) => setStudy((s) => {
    if (s.corners.length <= 3) return s;
    return { ...s, corners: s.corners.filter((_, k) => k !== i), choices: s.choices.filter((_, k) => k !== i) };
  }), []);
  const setChoice = (i: number, c: Study["choices"][number]) => setStudy((s) => {
    const choices = s.corners.map((_, k) => s.choices[k] ?? null);
    choices[i] = c;
    return { ...s, choices };
  });
  const onToggleEdge = (i: number) => {
    const e = edges[i];
    if (!e) return;
    setChoice(i, e.road ? { road: false, width: 0 } : { road: true, width: e.width || DEFAULT_WIDTH });
  };


  // ---- where the user is in the flow ----------------------------------------------------------------
  const hasPlot = study.corners.length >= 3;
  const plotProblem = !hasPlot ? null
    : !zones ? (zonesError ? "The zone map failed to load. Reload the page." : "Loading the zone map…")
    : status === "outside" ? "This plot is outside zone ย.9. The tool only covers ย.9 land, shaded brown on the map. Other zones have different limits, so no result is shown rather than a wrong one."
    : status === "partial" ? `Part of this plot lies outside zone ย.9${block ? ` (block ${block.subzone})` : ""}. Move the corners inside the shaded area; a plot across two zones is assessed zone by zone, which this tool does not do.`
    : result && !result.ok && result.maxFloorArea === 0 ? result.problems[0] ?? null
    : null;
  const plotOk = hasPlot && status === "ready" && !plotProblem;
  const roadOk = edges.some((e) => e.road);
  const reach = !plotOk ? 0 : !roadOk ? 1 : 3;
  const results = step === "results";
  // Once the 3D view has been shown it stays mounted, hidden and paused, when the visitor steps back to an earlier
  // step. Tearing it down and rebuilding it lost wall textures and labels.
  const [sceneMounted, setSceneMounted] = useState(false);
  if (results && !sceneMounted) setSceneMounted(true);
  const notice = !results ? null
    : !plotOk ? { text: plotProblem ?? "There is no plot yet. Draw one on the map.", action: "Go to the plot step", to: "plot" as Step }
    : !roadOk ? { text: "No edge of the plot is marked as facing a public road. Setbacks and height are measured from it.", action: "Go to the road step", to: "road" as Step }
    : null;

  const goTo = (s: Step) => {
    setDrawing(s === "plot" && !hasPlot);
    if (s === "results" && step !== "results") { setMainView("3d"); setFocusKey((k) => k + 1); }
    setStep(s);
  };
  const loadExample = () => { setDrawing(false); setStudy(EXAMPLE); setDesignId(null); setStep("results"); setMainView("3d"); setFocusKey((k) => k + 1); };
  const inputs = {
    through, edges, station, nearStation, stationManual: study.station !== null, use: study.use, floorHeight: study.floorHeight,
    // A new type brings its usual floor height, unless the height was typed in by hand.
    onUse: (use: UseType) => setStudy((s) => ({ ...s, use, floorHeight: s.floorHeight === PROFILES[s.use].floorHeight ? PROFILES[use].floorHeight : s.floorHeight })),
    onFloorHeight: (floorHeight: number) => setStudy((s) => ({ ...s, floorHeight })),
    onWidth: (i: number, w: number) => setChoice(i, { road: true, width: w }),
    onResetEdge: (i: number) => setChoice(i, null),
    onStation: (v: boolean | null) => setStudy((s) => ({ ...s, station: v })),
  };
  const mapLarge = !results || mainView === "map";
  const shown = [show.envelope && "envelope", show.design && "design"].filter(Boolean) as string[];
  const rulesOff = !show.setbacks || !show.height;
  const sun = useSun();
  // Moving traffic is off to start with for anyone whose system asks for less motion.
  const [streetLife, setStreetLife] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const swap = (label: string) => (
    <Button size="icon" variant="outline" className="absolute left-2 top-2 z-10 size-7 bg-card" title={label} aria-label={label} onClick={() => setMainView((v) => (v === "3d" ? "map" : "3d"))}>
      <Maximize2 className="size-3.5" aria-hidden />
    </Button>
  );

  return (
    <div className="flex h-full flex-col">
      <TopBar step={step} reach={reach} canCopy={hasPlot} onStep={goTo} onExample={loadExample} />
      <div className={cn("flex min-h-0 flex-1", results && "flex-col overflow-y-auto lg:flex-row lg:overflow-hidden")}>
        {results && (
          <LeftPanel result={result} design={design} blockName={block?.subzone ?? null} hasSite={!!siteHere} green={green} {...inputs} onDesign={setDesignId} onStep={goTo} />
        )}

        <main className={cn("relative min-w-0 flex-1 overflow-hidden", results && "order-first h-[62vh] shrink-0 lg:order-none lg:h-auto lg:shrink")}>
          <div className={mapLarge ? FULL : cn(INSET, "map-inset")}>
            <MapView
              zones={zones?.geojson ?? null} corners={study.corners} edges={edges} drawing={drawing} focusKey={focusKey}
              onCorners={onCorners} onInsert={onInsert} onDelete={onDelete} onToggleEdge={onToggleEdge}
              onDrawingDone={() => setDrawing(false)}
            />
            {!mapLarge && swap("Make the map large to edit the plot")}
          </div>

          {sceneMounted && (
            <div className={cn(mainView === "3d" ? FULL : INSET, !results && "hidden")}>
              <Scene
                site={siteHere} plot={status === "empty" || drawing ? [] : plot} edges={edges} envelope={envelope} design={design}
                showEnvelope={show.envelope} showDesign={show.design} focusKey={focusKey} streetLife={streetLife} paused={!results}
              />
              {results && mainView === "map" && swap("Make the 3D view large")}
            </div>
          )}

          {!results && (
            <StepFlow
              step={step as Exclude<Step, "results">} drawing={drawing} hasPlot={hasPlot} plotArea={result?.plotArea ?? null}
              blockName={block?.subzone ?? null} plotProblem={plotProblem} {...inputs}
              onDraw={() => setDrawing((d) => !d)} onExample={loadExample} onStep={goTo}
            />
          )}

          {results && (
            <>
              <div className="absolute left-1/2 top-3 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-2">
                <div className={cn("flex max-w-full items-center gap-1 overflow-x-auto p-1", FLOAT)}>
                  <ToggleGroup type="multiple" size="sm" value={shown} onValueChange={(v) => setShow((s) => ({ ...s, envelope: v.includes("envelope"), design: v.includes("design") }))} aria-label="Show in 3D">
                    <ToggleGroupItem value="envelope" className="h-7 gap-1 px-2 data-[state=on]:bg-space/10 data-[state=on]:text-space-ink" title="Show the space a building may fill"><Layers className="size-3.5" aria-hidden />Allowed space</ToggleGroupItem>
                    <ToggleGroupItem value="design" className="h-7 gap-1 px-2 data-[state=on]:bg-accent" title="Show the selected design"><Box className="size-3.5" aria-hidden />Design</ToggleGroupItem>
                  </ToggleGroup>
                  <span className="h-5 w-px shrink-0 bg-border" />
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 px-2" title="Switch a rule off to see what it removes from the allowed space">
                        <SlidersHorizontal className="size-3.5" aria-hidden />Rules
                        {rulesOff && <span className="size-1.5 rounded-full bg-brand" aria-label="A rule is switched off" />}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 space-y-2">
                      <p className="type-caption text-muted-foreground">Rules shaping the allowed space. Switch one off to see what it removes. Designs always obey every rule.</p>
                      <label className="flex cursor-pointer items-center justify-between gap-3">Setbacks<Switch checked={show.setbacks} onCheckedChange={(v) => setShow((s) => ({ ...s, setbacks: v }))} /></label>
                      <label className="flex cursor-pointer items-center justify-between gap-3">Road height<Switch checked={show.height} onCheckedChange={(v) => setShow((s) => ({ ...s, height: v }))} /></label>
                    </PopoverContent>
                  </Popover>
                  {mainView === "3d" && (
                    <Button size="sm" variant="ghost" aria-pressed={sun.open} className={cn("h-7 gap-1 px-2", sun.open && "bg-accent")} onClick={() => setSun({ open: !sun.open, playing: false })} title="Sun study: time of day, date and shadows">
                      <Sun className="size-3.5" aria-hidden />Sun
                    </Button>
                  )}
                  {mainView === "3d" && (
                    <Button size="sm" variant="ghost" aria-pressed={streetLife} className={cn("h-7 gap-1 px-2", streetLife && "bg-accent")} onClick={() => setStreetLife((v) => !v)} title="Street life: moving vehicles and people (illustrative)">
                      <CarFront className="size-3.5" aria-hidden />Street life
                    </Button>
                  )}
                  <span className="h-5 w-px shrink-0 bg-border" />
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => setFocusKey((k) => k + 1)} title="Recentre the view" aria-label="Recentre the view"><Crosshair className="size-3.5" aria-hidden /></Button>
                </div>
                {mainView === "3d" && sun.open && <SunBar className={cn("px-2 py-1.5", FLOAT)} />}
                {rulesOff && (
                  <div className="max-w-full rounded-md bg-primary px-2 py-1 text-center type-caption text-primary-foreground shadow-float">
                    Showing the space without {!show.setbacks && !show.height ? "setbacks or the road height rule" : !show.setbacks ? "setbacks" : "the road height rule"}. Designs still obey every rule.
                  </div>
                )}
              </div>
              {mainView === "map" && (
                <div className={cn("pointer-events-none absolute bottom-10 right-3 z-10 hidden px-3 py-2 type-caption text-muted-foreground sm:block", FLOAT)}>
                  Drag a corner to reshape · click an edge to mark or unmark the road · right-click a corner to remove it
                </div>
              )}
              {mainView === "3d" && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="sm" variant="outline" className="absolute bottom-3 right-3 z-10 h-7 gap-1 bg-card px-2 shadow-float"><Info className="size-3.5" aria-hidden />Key</Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" side="top" className="w-auto space-y-1 type-caption">
                    <div className="flex items-center gap-2"><span className="size-2.5 border border-space bg-space/25" />Allowed space{design ? (design.tier === "tall" ? " · tall or extra-large class" : " · under 23 m and 10,000 m²") : ""}</div>
                    <div className="flex items-center gap-2"><span className="size-2.5" style={{ backgroundColor: THEME.scene.use[study.use] }} />Selected design · {USES[study.use].label.toLowerCase()}</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 bg-scene-planted" />Planted ground, sized to the required area</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 bg-scene-park" />Park, garden or grass, as mapped · trees in them are illustrative</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 bg-scene-water" />Water</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 bg-scene-parking" />Car park, as mapped</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 bg-scene-market" />Marketplace, as mapped</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 bg-scene-works" />Construction or cleared site, as mapped</div>
                    <div className="flex items-center gap-2"><span className="flex"><span className="size-2.5 bg-scene-land-homes" /><span className="size-2.5 bg-scene-land-business" /><span className="size-2.5 bg-scene-land-civic" /></span>Land used for homes, business, civic grounds: who uses it, not what covers it</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 border border-input bg-scene-ground" />Bare ground: nothing mapped here. Not necessarily vacant</div>
                    <div className="flex items-center gap-2"><span className="h-0.5 w-2.5 bg-brand" />Road edge</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-scene-sun" />Sun dial: where the sunlight comes from, hour by hour</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 border border-input bg-scene-estimated" />Paler buildings: height estimated · roof shapes are a guess</div>
                    <div className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-muted-foreground" />Signals and crossings as mapped · vehicles, people and tree shapes are illustrative (models by Kenney, CC0)</div>
                    <div className="pt-1 text-muted-foreground">Drag to orbit · scroll to zoom · right-drag to pan</div>
                  </PopoverContent>
                </Popover>
              )}
            </>
          )}
          {zonesError && <div className="absolute inset-x-3 bottom-10 z-20 rounded-md bg-destructive px-3 py-2 font-medium text-white">Zone data failed to load. Reload the page.</div>}
        </main>

        {results && <Inspector result={result} design={design} onDesign={setDesignId} notice={notice} onFix={() => notice && goTo(notice.to)} />}
      </div>
    </div>
  );
}
