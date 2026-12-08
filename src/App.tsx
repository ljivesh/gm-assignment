import { useCallback, useEffect, useMemo, useState } from "react";
import { analyse } from "./core/analyse";
import { centroid, makeProjection, type LngLat } from "./core/geom";
import { STATION_RADIUS, type UseType } from "./core/rules";
import MapView from "./app/MapView";
import Panel, { type PanelEdge, type Show } from "./app/Panel";
import Scene from "./app/Scene";
import { loadSite, loadZones, locate, nearestStation, roadForEdge, type Site, type ZoneBlock } from "./app/site";
import { decode, encode, EXAMPLE, type Study } from "./app/state";

const DEFAULT_WIDTH = 10;

export default function App() {
  const [zones, setZones] = useState<{ blocks: ZoneBlock[]; geojson: unknown } | null>(null);
  const [zonesError, setZonesError] = useState(false);
  const [study, setStudy] = useState<Study>(() => decode(window.location.hash) ?? EXAMPLE);
  const [drawing, setDrawing] = useState(false);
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
      setDrawing(false); setStudy(next); setDesignId(null); setFocusKey((k) => k + 1);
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
      if (choice) return { index: i, road: choice.road, width: choice.width, name: match?.name ?? (choice.road ? "Road" : ""), estimated: false, auto: false };
      return match
        ? { index: i, road: true, width: match.width, name: match.name, estimated: match.estimated, auto: true }
        : { index: i, road: false, width: 0, name: "", estimated: false, auto: true };
    });
  }, [plot, siteHere, study.choices]);

  const station = useMemo(() => (plot.length >= 3 ? nearestStation(plot, siteHere) : null), [plot, siteHere]);
  const nearStation = study.station ?? (station ? station.dist <= STATION_RADIUS : false);

  const status = study.corners.length < 3 ? "empty" : !zones ? "empty" : located.inside ? "ready" : block ? "partial" : "outside";
  const result = useMemo(() => {
    if (status !== "ready") return null;
    return analyse({
      plot, edges: edges.map((e) => ({ road: e.road, width: e.width, name: e.name })), use: study.use,
      floorHeight: study.floorHeight, nearStation, show: { setbacks: show.setbacks, height: show.height },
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

  return (
    <div className="app">
      <Panel
        status={status} blockName={block?.subzone ?? null} hasSite={!!siteHere} result={result} design={design} edges={edges}
        use={study.use} floorHeight={study.floorHeight} station={station} nearStation={nearStation} stationManual={study.station !== null}
        show={show} drawing={drawing}
        onUse={(use: UseType) => setStudy((s) => ({ ...s, use }))}
        onFloorHeight={(floorHeight) => setStudy((s) => ({ ...s, floorHeight }))}
        onWidth={(i, w) => setChoice(i, { road: true, width: w })}
        onResetEdge={(i) => setChoice(i, null)}
        onStation={(v) => setStudy((s) => ({ ...s, station: v }))}
        onShow={setShow} onDesign={setDesignId}
        onDraw={() => setDrawing((d) => !d)}
        onExample={() => { setDrawing(false); setStudy(EXAMPLE); setDesignId(null); setFocusKey((k) => k + 1); }}
      />
      <main className="views">
        <div className="view">
          <MapView
            zones={zones?.geojson ?? null} corners={study.corners} edges={edges} drawing={drawing} focusKey={focusKey}
            onCorners={onCorners} onInsert={onInsert} onDelete={onDelete} onToggleEdge={onToggleEdge}
            onDrawingDone={() => setDrawing(false)}
          />
          <div className="caption">Map · drag corners to reshape, click an edge to set the road side, right-click a corner to remove it</div>
          {zonesError && <div className="banner">Zone data failed to load. Reload the page.</div>}
        </div>
        <div className="view">
          <Scene
            site={siteHere} plot={status === "empty" || drawing ? [] : plot} edges={edges} envelope={envelope} design={design}
            showEnvelope={show.envelope} showDesign={show.design} focusKey={focusKey}
          />
          <div className="caption">3D · drag to orbit, scroll to zoom, right-drag to pan · pale buildings have estimated heights</div>
          {status === "ready" && study.corners.length >= 3 && !drawing && (
            <button className="btn recenter" onClick={() => setFocusKey((k) => k + 1)}>Recentre</button>
          )}
        </div>
      </main>
    </div>
  );
}
