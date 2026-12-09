// The map: shows the ย.9 zone, and lets the user draw and reshape the plot and pick its road edges.
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MlMap, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// The worker is shipped as a separate file; bundle it as an asset so it loads in the production build too.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

maplibregl.setWorkerUrl(workerUrl);
import { selfIntersects, type LngLat } from "../core/geom";
import { THEME } from "./theme";

export type MapEdge = { road: boolean };

type Props = {
  zones: unknown | null;
  corners: LngLat[];
  edges: MapEdge[];
  drawing: boolean;
  focusKey: number;
  onCorners: (corners: LngLat[], kind: "move" | "new") => void;
  onInsert: (edge: number, at: LngLat) => void;
  onDelete: (corner: number) => void;
  onToggleEdge: (edge: number) => void;
  onDrawingDone: (cancelled: boolean) => void;
};

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const ROAD = THEME.brand, EDGE = THEME.text, ZONE = THEME.zone, WHITE = THEME.surface, MUTED = THEME.textMuted;
type Data = Parameters<GeoJSONSource["setData"]>[0];
const fc = (features: unknown[]) => ({ type: "FeatureCollection", features }) as unknown as Data;

export default function MapView(props: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const live = useRef(props);
  live.current = props;
  const draft = useRef<LngLat[]>([]);
  // The base map comes from another server and can take seconds: say so instead of showing a blank panel.
  const [loaded, setLoaded] = useState(false);
  const cursor = useRef<LngLat | null>(null);

  const fit = (duration: number) => {
    const map = mapRef.current;
    const c = live.current.corners;
    if (!map || c.length < 3) return;
    const b = new maplibregl.LngLatBounds(c[0] as [number, number], c[0] as [number, number]);
    for (const p of c) b.extend(p as [number, number]);
    const small = (el.current?.clientWidth ?? 999) < 420;
    map.fitBounds(b, { padding: small ? 34 : 110, maxZoom: 18.2, duration });
  };

  const render = () => {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const { corners, edges, drawing } = live.current;
    const set = (id: string, data: Data) => (map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
    const closed = corners.length >= 3 && !drawing;
    // An outline that crosses itself has no inside to fill; its edges and corners stay, so it can be fixed.
    const crossed = closed && selfIntersects(corners.map(([x, y]) => ({ x, y })));
    set("plot", fc(closed && !crossed ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...corners, corners[0]]] } }] : []));
    set("edges", fc(closed ? corners.map((c, i) => ({ type: "Feature", properties: { i, road: edges[i]?.road ? 1 : 0 }, geometry: { type: "LineString", coordinates: [c, corners[(i + 1) % corners.length]] } })) : []));
    const handles: unknown[] = [];
    if (closed) {
      corners.forEach((c, i) => {
        handles.push({ type: "Feature", properties: { kind: "v", i }, geometry: { type: "Point", coordinates: c } });
        const d = corners[(i + 1) % corners.length];
        handles.push({ type: "Feature", properties: { kind: "m", i }, geometry: { type: "Point", coordinates: [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2] } });
      });
    }
    set("handles", fc(handles));
    const pts = draft.current;
    const line = drawing && pts.length ? [...pts, ...(cursor.current ? [cursor.current] : [])] : [];
    set("draft", fc([
      ...(line.length >= 2 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } }] : []),
      ...pts.map((c, i) => ({ type: "Feature", properties: { first: i === 0 ? 1 : 0 }, geometry: { type: "Point", coordinates: c } })),
    ]));
    map.getCanvas().style.cursor = drawing ? "crosshair" : "";
  };

  useEffect(() => {
    const map = new maplibregl.Map({ container: el.current!, style: STYLE, center: [100.5565, 13.7652], zoom: 16.6, attributionControl: { compact: true } });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
    map.doubleClickZoom.disable();
    map.once("idle", () => setLoaded(true));

    map.on("load", () => {
      const empty = fc([]);
      for (const id of ["zones", "plot", "edges", "handles", "draft"]) map.addSource(id, { type: "geojson", data: empty });
      map.addLayer({ id: "zones-fill", type: "fill", source: "zones", paint: { "fill-color": ZONE, "fill-opacity": 0.1 } });
      map.addLayer({ id: "zones-line", type: "line", source: "zones", paint: { "line-color": ZONE, "line-width": 1.5, "line-opacity": 0.7, "line-dasharray": [3, 2] } });
      map.addLayer({ id: "plot-fill", type: "fill", source: "plot", paint: { "fill-color": EDGE, "fill-opacity": 0.14 } });
      map.addLayer({ id: "edge-line", type: "line", source: "edges", layout: { "line-cap": "round" }, paint: { "line-color": ["case", ["==", ["get", "road"], 1], ROAD, EDGE], "line-width": ["case", ["==", ["get", "road"], 1], 5, 2.5] } });
      map.addLayer({ id: "edge-hit", type: "line", source: "edges", paint: { "line-color": EDGE, "line-opacity": 0, "line-width": 16 } });
      map.addLayer({ id: "mid", type: "circle", source: "handles", filter: ["==", ["get", "kind"], "m"], paint: { "circle-radius": 4.5, "circle-color": WHITE, "circle-stroke-color": MUTED, "circle-stroke-width": 1.5, "circle-opacity": 0.9 } });
      map.addLayer({ id: "vertex", type: "circle", source: "handles", filter: ["==", ["get", "kind"], "v"], paint: { "circle-radius": 6.5, "circle-color": WHITE, "circle-stroke-color": EDGE, "circle-stroke-width": 2.5 } });
      map.addLayer({ id: "draft-line", type: "line", source: "draft", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": EDGE, "line-width": 2, "line-dasharray": [2, 1.5] } });
      map.addLayer({ id: "draft-pts", type: "circle", source: "draft", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": ["case", ["==", ["get", "first"], 1], 7, 5], "circle-color": WHITE, "circle-stroke-color": ["case", ["==", ["get", "first"], 1], ROAD, EDGE], "circle-stroke-width": 2.5 } });
      ready.current = true;
      if (live.current.zones) (map.getSource("zones") as GeoJSONSource).setData(live.current.zones as Data);
      render();
    });

    const ll = (e: MapMouseEvent): LngLat => [+e.lngLat.lng.toFixed(7), +e.lngLat.lat.toFixed(7)];
    const finish = () => {
      const pts = draft.current;
      draft.current = []; cursor.current = null;
      if (pts.length >= 3) { live.current.onCorners(pts, "new"); live.current.onDrawingDone(false); }
      else live.current.onDrawingDone(true);
    };

    let dragging: number | null = null;
    let frame = 0;
    let pending: LngLat | null = null;
    let moved = false;

    map.on("click", (e) => {
      const p = live.current;
      if (p.drawing) {
        const pts = draft.current;
        if (pts.length >= 3) {
          const first = map.project(pts[0] as [number, number]);
          if (Math.hypot(first.x - e.point.x, first.y - e.point.y) < 14) return finish();
        }
        const last = pts[pts.length - 1];
        if (last) { const lp = map.project(last as [number, number]); if (Math.hypot(lp.x - e.point.x, lp.y - e.point.y) < 4) return; }
        draft.current = [...pts, ll(e)];
        return render();
      }
      if (moved) { moved = false; return; }
      if (map.queryRenderedFeatures(e.point, { layers: ["vertex", "mid"] }).length) return;
      const hit = map.queryRenderedFeatures(e.point, { layers: ["edge-hit"] })[0];
      if (hit) p.onToggleEdge(hit.properties.i as number);
    });
    map.on("dblclick", () => { if (live.current.drawing) finish(); });
    map.on("mousemove", (e) => {
      if (live.current.drawing) { cursor.current = ll(e); return render(); }
      if (dragging !== null) {
        moved = true;
        pending = ll(e);
        if (!frame) frame = requestAnimationFrame(() => {
          frame = 0;
          if (pending && dragging !== null) {
            const next = live.current.corners.slice();
            next[dragging] = pending;
            live.current.onCorners(next, "move");
          }
        });
        return;
      }
      const over = map.queryRenderedFeatures(e.point, { layers: ["vertex", "mid", "edge-hit"] })[0];
      map.getCanvas().style.cursor = !over ? "" : over.layer.id === "edge-hit" ? "pointer" : "grab";
    });
    const grab = (e: MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
      if (live.current.drawing || !e.features?.length) return;
      if (e.originalEvent.button !== 0) return;
      e.preventDefault();
      const f = e.features[0];
      const i = f.properties.i as number;
      if (f.properties.kind === "m") { live.current.onInsert(i, ll(e)); dragging = i + 1; }
      else dragging = i;
      moved = false;
      map.dragPan.disable();
      map.getCanvas().style.cursor = "grabbing";
    };
    map.on("mousedown", "vertex", grab);
    map.on("mousedown", "mid", grab);
    const drop = () => {
      if (dragging === null) return;
      dragging = null; pending = null;
      // The click that ends a drag is swallowed below. When the map does not send one (a long drag), forget the drag
      // on the next tick, or the visitor's next real click would be swallowed instead.
      setTimeout(() => { moved = false; }, 0);
      map.dragPan.enable();
      map.getCanvas().style.cursor = "";
    };
    map.on("mouseup", drop);
    map.getCanvas().addEventListener("mouseleave", drop);
    map.on("contextmenu", "vertex", (e) => {
      e.preventDefault();
      const f = e.features?.[0];
      if (f && !live.current.drawing) live.current.onDelete(f.properties.i as number);
    });
    const key = (e: KeyboardEvent) => {
      if (!live.current.drawing) return;
      if (e.key === "Escape") { draft.current = []; cursor.current = null; live.current.onDrawingDone(true); }
      if (e.key === "Enter") finish();
      if (e.key === "Backspace" && draft.current.length) { draft.current = draft.current.slice(0, -1); render(); }
    };
    window.addEventListener("keydown", key);
    // The map is shown large or as a small inset; when its box changes that much, frame the plot again.
    let lastW = el.current!.clientWidth;
    const ro = new ResizeObserver(() => {
      map.resize();
      const w = el.current?.clientWidth ?? 0;
      if (w && lastW && (w > lastW * 1.6 || w < lastW / 1.6)) fit(0);
      if (w) lastW = w;
    });
    ro.observe(el.current!);
    return () => { window.removeEventListener("keydown", key); ro.disconnect(); ready.current = false; map.remove(); mapRef.current = null; };
    // The map is created once; handlers read the latest props through `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (!props.drawing) { draft.current = []; cursor.current = null; } render(); });

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.zones) return;
    const apply = () => (map.getSource("zones") as GeoJSONSource | undefined)?.setData(props.zones as Data);
    if (ready.current) apply(); else map.once("load", apply);
    // With no plot yet, show all the land the tool covers, so a first visit starts with where it works.
    if (live.current.corners.length < 3) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const walk = (c: unknown): void => {
        if (!Array.isArray(c)) return;
        if (typeof c[0] === "number") { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
        else c.forEach(walk);
      };
      for (const f of (props.zones as { features?: { geometry?: { coordinates?: unknown } }[] }).features ?? []) walk(f.geometry?.coordinates);
      if (x0 < x1) map.fitBounds([[x0, y0], [x1, y1]], { padding: { top: 40, bottom: 40, left: (el.current?.clientWidth ?? 0) > 900 ? 420 : 40, right: 40 }, duration: 0 });
    }
  }, [props.zones]);

  useEffect(() => { fit(600); }, [props.focusKey]);

  return (
    <>
      <div ref={el} className="map" />
      {!loaded && <div className="pointer-events-none absolute inset-0 grid place-items-center type-caption text-muted-foreground">Loading map…</div>}
    </>
  );
}
