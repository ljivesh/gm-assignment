// The 3D view: the plot among its real neighbours, the allowed space, and the chosen design.
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Sky } from "@react-three/drei";
import { Bloom, EffectComposer, GodRays } from "@react-three/postprocessing";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Design, Slice } from "../core/analyse";
import { centroid, inset, orient, pointInRing, selfIntersects, shapeArea, subtract, unionShapes, type Pt, type Ring, type Shape } from "../core/geom";
import { detailFor, type Part } from "./detail";
import { grounds, scatter } from "./landscape";
import { BAY, facade, type FacadeKind } from "./facades";
import { buildingsGeometry, facadeWalls, flatShape, mergePrisms, outlines, roadMarkings, flyoverGeometry, roadsGeometry, roofCaps, shell } from "./meshes";
import { designColours, THEME } from "./theme";
import { sunPosition } from "../core/sun";
import { useSun } from "./sunStore";
import StreetLife from "./StreetLife";
import { TREE_MODELS, useProps } from "./props";

const TREE_MODELS_UNIQUE = [...new Set<string>(TREE_MODELS)];
import type { UseType } from "../core/rules";
import type { Site, SiteGreen } from "./site";

export type SceneEdge = { road: boolean; width: number; name: string };

type Props = {
  site: Site | null;
  plot: Ring;
  edges: SceneEdge[];
  envelope: Slice[];
  design: Design | null;
  showEnvelope: boolean;
  showDesign: boolean;
  focusKey: number;
  /** Vehicles and people moving on the streets. */
  streetLife: boolean;
  /** True while the view is hidden: nothing is drawn. */
  paused?: boolean;
};

const RADIUS = 560;
/** Width of the footpath drawn each side of a road, in metres. An assumption: footpaths are not in the map data. */
const PAVEMENT = 1.8;
const C = THEME.scene;
/**
 * Flat ground layers lie within centimetres of each other, too close for the depth buffer from far away.
 * Each is pushed back by a step, the lowest furthest, so they always stack in the same order without flicker.
 */
const back = (n: number) => ({ polygonOffset: true, polygonOffsetFactor: n, polygonOffsetUnits: n * 4 });

function useDisposable<T extends THREE.BufferGeometry | null>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(make, deps);
  useEffect(() => () => { g?.dispose(); }, [g]);
  return g;
}

function Context({ site, plot }: { site: Site; plot: Ring }) {
  const c = plot.length ? centroid(plot) : { x: 0, y: 0 };
  const cellX = Math.round(c.x / 120), cellY = Math.round(c.y / 120);
  const near = useMemo(() => {
    const cx = cellX * 120, cy = cellY * 120;
    return {
      buildings: site.buildings.filter((b) => Math.hypot(b.cx - cx, b.cy - cy) < RADIUS),
      ground: site.roads.filter((r) => !r.elevated && r.line.some((p) => Math.hypot(p.x - cx, p.y - cy) < RADIUS + 80)),
      elevated: site.roads.filter((r) => r.elevated && r.line.some((p) => Math.hypot(p.x - cx, p.y - cy) < RADIUS + 80)),
      green: (site.green ?? []).filter((g) => g.ring.some((p) => Math.hypot(p.x - cx, p.y - cy) < RADIUS)),
      trees: site.trees.filter((p) => Math.hypot(p.x - cx, p.y - cy) < RADIUS),
      paved: site.paved.filter((g) => g.ring.some((p) => Math.hypot(p.x - cx, p.y - cy) < RADIUS)),
      land: site.land.filter((g) => g.ring.some((p) => Math.hypot(p.x - cx, p.y - cy) < RADIUS * 1.5)),
    };
  }, [site, cellX, cellY]);
  // Buildings standing on the plot are cleared: the study assumes a redeveloped site.
  const onPlot = plot.length >= 3 ? near.buildings.map((b, i) => (pointInRing({ x: b.cx, y: b.cy }, plot) ? i : -1)).filter((i) => i >= 0) : [];
  const onPlotKey = onPlot.join(",");
  const buildings = useMemo(() => {
    const skip = new Set(onPlot);
    return buildingsGeometry(near.buildings.filter((_, i) => !skip.has(i)), BAY.neighbour);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, onPlotKey]);
  useEffect(() => () => { buildings.walls.dispose(); buildings.roofs.dispose(); }, [buildings]);
  const ground = useDisposable(() => roadsGeometry(near.ground, 0.04), [near]);
  // A pavement each side of every public road: the carriageway widened by a footpath's width, laid just under it.
  const pavement = useDisposable(() => roadsGeometry(near.ground.filter((r) => r.kind !== "service").map((r) => ({ ...r, w: r.w + 2 * PAVEMENT })), 0.034), [near]);
  const lot = (kind: "parking" | "market" | "works") => flatShape(unionShapes(near.paved.filter((g) => g.kind === kind).map((g) => orient(g.ring))), 0.026);
  const parking = useDisposable(() => lot("parking"), [near]);
  const market = useDisposable(() => lot("market"), [near]);
  const works = useDisposable(() => lot("works"), [near]);
  // Land use sits lowest of all: a faint tint that says whose ground this is, under anything known to cover it.
  const use = (kind: "homes" | "business" | "civic") => flatShape(unionShapes(near.land.filter((g) => g.kind === kind).map((g) => orient(g.ring))), 0.02);
  const homes = useDisposable(() => use("homes"), [near]);
  const business = useDisposable(() => use("business"), [near]);
  const civic = useDisposable(() => use("civic"), [near]);
  const elevated = useMemo(() => flyoverGeometry(near.elevated, near.ground, 9), [near]);
  useEffect(() => () => { elevated.structure.dispose(); elevated.surface.dispose(); elevated.marks.dispose(); }, [elevated]);
  const marks = useDisposable(() => {
    const cx = cellX * 120, cy = cellY * 120;
    return roadMarkings(near.ground.filter((r) => r.line.some((p) => Math.hypot(p.x - cx, p.y - cy) < 300)), 0.06);
  }, [near]);
  // Mapped open ground: parks, gardens and grass, water, and sports pitches. Each kind is merged so overlaps do not flicker.
  const patch = (kind: SiteGreen["kind"], y: number) => flatShape(unionShapes(near.green.filter((g) => g.kind === kind).map((g) => orient(g.ring))), y);
  const park = useDisposable(() => patch("green", 0.015), [near]);
  const pitch = useDisposable(() => patch("pitch", 0.022), [near]);
  const water = useDisposable(() => patch("water", 0.03), [near]);
  // Mapped trees, plus trees dotted through parks, gardens and woods. None on the plot or inside a building.
  const trees = useMemo(() => {
    const dotted = scatter(near.green.filter((g) => g.wooded).map((g) => g.ring));
    const inBuilding = (p: Pt) => near.buildings.some((b) => Math.abs(b.cx - p.x) < 60 && Math.abs(b.cy - p.y) < 60 && pointInRing(p, b.ring));
    const inWater = (p: Pt) => near.green.some((g) => g.kind === "water" && pointInRing(p, g.ring));
    return [...near.trees, ...dotted.filter((p) => !inBuilding(p) && !inWater(p))].filter((p) => plot.length < 3 || !pointInRing(p, plot));
  }, [near, plot]);
  return (
    <>
      {park && <mesh geometry={park} receiveShadow><meshStandardMaterial color={C.park} roughness={1} side={THREE.DoubleSide} {...back(7)} /></mesh>}
      {pitch && <mesh geometry={pitch} receiveShadow><meshStandardMaterial color={C.pitch} roughness={1} side={THREE.DoubleSide} {...back(6)} /></mesh>}
      {water && <mesh geometry={water} receiveShadow><meshStandardMaterial color={C.water} roughness={0.35} side={THREE.DoubleSide} {...back(5)} /></mesh>}
      {parking && <mesh geometry={parking} receiveShadow><meshStandardMaterial color={C.parking} roughness={1} side={THREE.DoubleSide} {...back(5)} /></mesh>}
      {homes && <mesh geometry={homes} receiveShadow><meshStandardMaterial color={C.landHomes} roughness={1} side={THREE.DoubleSide} {...back(8.6)} /></mesh>}
      {business && <mesh geometry={business} receiveShadow><meshStandardMaterial color={C.landBusiness} roughness={1} side={THREE.DoubleSide} {...back(8.3)} /></mesh>}
      {civic && <mesh geometry={civic} receiveShadow><meshStandardMaterial color={C.landCivic} roughness={1} side={THREE.DoubleSide} {...back(8)} /></mesh>}
      {works && <mesh geometry={works} receiveShadow><meshStandardMaterial color={C.works} roughness={1} side={THREE.DoubleSide} {...back(6)} /></mesh>}
      {market && <mesh geometry={market} receiveShadow><meshStandardMaterial color={C.market} roughness={1} side={THREE.DoubleSide} {...back(5)} /></mesh>}
      <mesh geometry={pavement} receiveShadow><meshStandardMaterial color={C.pavement} roughness={1} side={THREE.DoubleSide} {...back(4)} /></mesh>
      <Trees points={trees} />
      <mesh geometry={ground} receiveShadow><meshStandardMaterial color={C.road} roughness={1} side={THREE.DoubleSide} {...back(3)} /></mesh>
      <mesh geometry={marks}><meshBasicMaterial color={C.marking} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={elevated.structure} castShadow receiveShadow><meshStandardMaterial color={C.elevatedRoad} roughness={1} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={elevated.surface} castShadow receiveShadow><meshStandardMaterial color={C.road} roughness={1} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={elevated.marks}><meshBasicMaterial color={C.marking} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={buildings.walls} castShadow receiveShadow><meshStandardMaterial vertexColors map={facade("neighbour")} roughness={0.95} side={THREE.DoubleSide} dispose={null} /></mesh>
      <mesh geometry={buildings.roofs} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} /></mesh>
    </>
  );
}

function PlotMarks({ plot, edges }: { plot: Ring; edges: SceneEdge[] }) {
  const fill = useDisposable(() => (plot.length >= 3 && !selfIntersects(plot) ? flatShape([plot], 0.07) : null), [plot]);
  if (plot.length < 3) return null;
  return (
    <>
      {fill && <mesh geometry={fill} receiveShadow><meshStandardMaterial color={C.plot} roughness={1} side={THREE.DoubleSide} /></mesh>}
      {plot.map((a, i) => {
        const b = plot[(i + 1) % plot.length], e = edges[i];
        const road = !!e?.road;
        return (
          <group key={i}>
            <Line points={[[a.x, 0.2, -a.y], [b.x, 0.2, -b.y]]} color={road ? THEME.brand : THEME.text} lineWidth={road ? 4 : 2} />
            {road && (
              <Html position={[(a.x + b.x) / 2, 0.5, -(a.y + b.y) / 2]} center zIndexRange={[5, 0]} className="tag tag-road">
                {e.name || "Road"} · {e.width} m
              </Html>
            )}
          </group>
        );
      })}
    </>
  );
}

function Envelope({ slices }: { slices: Slice[] }) {
  const mass = useDisposable(() => shell(slices), [slices]);
  // Contour lines every 4 m, at the base and at the top; one per slice would read as a solid wall.
  const lines = useDisposable(() => outlines(slices.flatMap((s, i) => [
    ...(i === slices.length - 1 || Math.floor(s.z1 / 4) > Math.floor(s.z0 / 4) ? [{ shape: s.shape, z: s.z1 }] : []),
    ...(s.z0 === 0 ? [{ shape: s.shape, z: 0.12 }] : []),
  ])), [slices]);
  if (!mass) return null;
  return (
    <>
      <mesh geometry={mass} renderOrder={2}>
        <meshBasicMaterial color={THEME.space} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={lines} renderOrder={3}>
        <lineBasicMaterial color={THEME.spaceLine} transparent opacity={0.45} depthWrite={false} />
      </lineSegments>
    </>
  );
}

/** Which drawn facade each floor of a design wears: a glazed ground floor, an office-like podium, then the type's own. */
function facadeGroups(design: Design): { kind: FacadeKind; floors: Design["floors"] }[] {
  const podium = design.form === "podium" ? design.floors.filter((f) => f.level > 1 && f.shape === design.floors[0].shape) : [];
  const upper = design.floors.filter((f) => f.level > 1 && !podium.includes(f));
  return [
    { kind: "ground" as const, floors: design.floors.slice(0, 1) },
    { kind: "office" as const, floors: podium },
    { kind: design.use, floors: upper },
  ].filter((g) => g.floors.length > 0);
}

function Walls({ kind, use, floors }: { kind: FacadeKind; use: UseType; floors: Part[] }) {
  const g = useDisposable(() => facadeWalls(floors, BAY[kind]), [floors, kind]);
  if (!g) return null;
  return (
    <mesh geometry={g} castShadow receiveShadow>
      <meshStandardMaterial key={`${kind}|${use}`} map={facade(kind, use)} roughness={0.75} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
    </mesh>
  );
}

/** Trees: instanced models once they have loaded, and a plain trunk and ball until then. */
function Trees({ points }: { points: Pt[] }) {
  const trunks = useRef<THREE.InstancedMesh>(null), crowns = useRef<THREE.InstancedMesh>(null);
  const models = useProps(TREE_MODELS_UNIQUE, "tree");
  const grove = useRef<(THREE.InstancedMesh | null)[]>([]);
  const count = points.length;
  // Which model each tree is, and its size, are fixed by where it stands, so they never change between renders.
  const cast = useMemo(() => {
    const slots = TREE_MODELS_UNIQUE.map(() => [] as number[]);
    points.forEach((p, i) => {
      const pick = Math.abs(Math.round(p.x * 5 + p.y * 11)) % TREE_MODELS.length;
      slots[TREE_MODELS_UNIQUE.indexOf(TREE_MODELS[pick])].push(i);
    });
    return slots;
  }, [points]);
  useEffect(() => {
    const o = new THREE.Object3D();
    const size = (p: Pt) => 0.85 + ((Math.abs(Math.round(p.x * 7 + p.y * 13)) % 7) / 6) * 0.4;
    if (models) {
      cast.forEach((list, k) => {
        const mesh = grove.current[k];
        if (!mesh) return;
        list.forEach((i, slot) => {
          const p = points[i], palm = TREE_MODELS_UNIQUE[k].includes("palm");
          o.position.set(p.x, 0, -p.y); o.rotation.set(0, (p.x * 1.7 + p.y * 2.3) % (Math.PI * 2), 0); o.scale.setScalar((palm ? 7.5 : 5.2) * size(p)); o.updateMatrix();
          mesh.setMatrixAt(slot, o.matrix);
        });
        mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
      });
      return;
    }
    const m = new THREE.Matrix4();
    points.forEach((p, i) => {
      const k = size(p);
      trunks.current?.setMatrixAt(i, m.makeScale(1, k, 1).setPosition(p.x, 1.1 * k, -p.y));
      crowns.current?.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p.x, 3.4 * k, -p.y));
    });
    for (const r of [trunks.current, crowns.current]) if (r) { r.count = count; r.instanceMatrix.needsUpdate = true; r.computeBoundingSphere(); }
  }, [points, count, models, cast]);
  if (!count) return null;
  if (models) return (
    <>
      {models.map((m, k) => cast[k].length > 0 && (
        <instancedMesh key={`${TREE_MODELS_UNIQUE[k]}${cast[k].length}`} ref={(el) => { grove.current[k] = el; }} args={[m.geometry, m.material, cast[k].length]} castShadow dispose={null} />
      ))}
    </>
  );
  return (
    <>
      <instancedMesh key={`t${count}`} ref={trunks} args={[undefined, undefined, count]} castShadow>
        <cylinderGeometry args={[0.14, 0.18, 2.2, 6]} />
        <meshStandardMaterial color={C.trunk} roughness={1} />
      </instancedMesh>
      <instancedMesh key={`c${count}`} ref={crowns} args={[undefined, undefined, count]} castShadow>
        <icosahedronGeometry args={[1.7, 1]} />
        <meshStandardMaterial color={C.tree} roughness={1} flatShading />
      </instancedMesh>
    </>
  );
}

/** Open ground round the design: paving, the planted band the zone asks for, and trees in it. */
function Grounds({ plot, design }: { plot: Ring; design: Design }) {
  const g = useMemo(() => grounds(plot, design.floors[0].shape, 0.5 * 0.045 * design.gfa), [plot, design]);
  const paving = useDisposable(() => (g ? flatShape(g.open, 0.09) : null), [g]);
  const planted = useDisposable(() => (g ? flatShape(g.planted, 0.12) : null), [g]);
  if (!g) return null;
  return (
    <>
      {paving && <mesh geometry={paving} receiveShadow><meshStandardMaterial color={C.paving} roughness={1} side={THREE.DoubleSide} /></mesh>}
      {planted && <mesh geometry={planted} receiveShadow><meshStandardMaterial color={C.planted} roughness={1} side={THREE.DoubleSide} /></mesh>}
      <Trees points={g.trees} />
    </>
  );
}

/** Planted terraces where the building steps back. */
function roofDetails(design: Design) {
  const terraces: { shape: Shape; z: number }[] = [];
  design.floors.forEach((f, i) => {
    const next = design.floors[i + 1];
    if (!next || next.shape === f.shape) return;
    const t = inset(subtract(f.shape, next.shape), 1.2);
    if (shapeArea(t) > 6) terraces.push({ shape: t, z: f.z1 + 0.04 });
  });
  return { terraces };
}

/** A set of solid parts as one mesh in one colour. */
function Solid({ parts, color, opacity, shadow = true }: { parts: Part[]; color: string; opacity?: number; shadow?: boolean }) {
  const g = useDisposable(() => mergePrisms(parts), [parts]);
  if (!g) return null;
  return (
    <mesh geometry={g} castShadow={shadow && opacity == null} receiveShadow>
      <meshStandardMaterial color={color} roughness={0.8} side={THREE.DoubleSide} transparent={opacity != null} opacity={opacity ?? 1} />
    </mesh>
  );
}

function Flat({ at, color, rough = 1 }: { at: { shape: Shape; z: number } | null; color: string; rough?: number }) {
  const g = useDisposable(() => (at ? flatShape(at.shape, at.z) : null), [at]);
  if (!g) return null;
  return <mesh geometry={g} receiveShadow><meshStandardMaterial color={color} roughness={rough} side={THREE.DoubleSide} /></mesh>;
}

/**
 * The design. Its outline and height are exactly the ones the checklist was run on; the detail (glass set back
 * behind slab edges, piers, balcony fronts, a parapet, what is on the roof) is carved inside that, never added.
 */
function Building({ design, door }: { design: Design; door: Pt | null }) {
  const doorX = door?.x, doorY = door?.y;
  const detail = useMemo(() => detailFor(design, BAY[design.use], doorX == null || doorY == null ? null : { x: doorX, y: doorY }), [design, doorX, doorY]);
  const groups = useMemo(() => facadeGroups(design).map((g) => ({ kind: g.kind, floors: g.floors.map((f) => detail.glass[f.level - 1]) })), [design, detail]);
  // Terraces where the building steps back keep their own level; the top deck is the sunk one.
  const mass = useDisposable(() => roofCaps(design.floors.slice(0, -1)), [design]);
  const tint = designColours(design.use);
  const roof = useMemo(() => roofDetails(design), [design]);
  const frame = useMemo(() => [...detail.slabs, ...detail.piers, ...detail.rim], [detail]);
  const way = useMemo(() => (detail.entrance ? [detail.entrance] : []), [detail]);
  // Outlines at the ground and wherever a roof or terrace starts; the drawn facade already shows each floor.
  const lines = useDisposable(() => outlines([
    { shape: design.floors[0].shape, z: 0.1 },
    ...design.floors.filter((f, i) => design.floors[i + 1]?.shape !== f.shape).map((f) => ({ shape: f.shape, z: f.z1 })),
  ]), [design]);
  const terraces = useDisposable(() => {
    const gs = roof.terraces.map((t) => flatShape(t.shape, t.z)).filter((g): g is THREE.BufferGeometry => !!g);
    if (!gs.length) return null;
    const merged = mergeGeometries(gs, false);
    gs.forEach((g) => g.dispose());
    return merged;
  }, [roof]);
  const top = design.floors[design.floors.length - 1];
  const tc = centroid(top.shape[0]);
  return (
    <>
      {groups.map((g) => <Walls key={g.kind} kind={g.kind} use={design.use} floors={g.floors} />)}
      <Solid parts={frame} color={tint.trim} />
      <Solid parts={detail.rails} color={tint.glass} opacity={0.45} />
      <Solid parts={way} color={tint.line} />
      {mass && (
        <mesh geometry={mass} castShadow receiveShadow>
          <meshStandardMaterial color={tint.roof} roughness={0.9} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
        </mesh>
      )}
      <Flat at={detail.deck} color={tint.roof} />
      <Flat at={detail.poolDeck} color={C.timber} />
      <Flat at={detail.pool} color={C.pool} rough={0.2} />
      <Solid parts={detail.panels} color={C.solar} />
      <Solid parts={detail.bays} color={C.marking} shadow={false} />
      <Solid parts={detail.plant} color={C.roofUnit} />
      {terraces && <mesh geometry={terraces} receiveShadow><meshStandardMaterial color={C.planted} roughness={1} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} /></mesh>}
      <lineSegments geometry={lines}><lineBasicMaterial color={tint.line} transparent opacity={0.55} /></lineSegments>
      <Html position={[tc.x, top.z1 + 2, -tc.y]} center zIndexRange={[5, 0]} className="tag tag-height">
        {design.height.toFixed(1)} m · {design.floors.length} floors
      </Html>
    </>
  );
}

function Rig({ plot, focusKey, height }: { plot: Ring; focusKey: number; height: number }) {
  const { camera, controls } = useThree();
  const state = useRef({ plot, height });
  state.current = { plot, height };
  const ready = plot.length >= 3;
  useEffect(() => {
    const p = state.current.plot;
    if (p.length < 3 || !controls) return;
    const c = centroid(p);
    const size = Math.max(...p.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
    const reach = Math.max(size * 5, state.current.height * 3, 300);
    const oc = controls as unknown as { target: THREE.Vector3; update: () => void };
    oc.target.set(c.x, Math.min(state.current.height * 0.35, 25), -c.y);
    camera.position.set(c.x - reach * 0.45, reach * 0.85, -c.y + reach * 0.7);
    oc.update();
  // `ready` covers the first load, where the plot arrives after the controls exist.
  }, [focusKey, camera, controls, ready]);
  return null;
}

const mixColour = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

/** The light for the sun's place in the sky: warm and weak when it is low, white and full from about 35 degrees up. */
function useDaylight() {
  const { day, hour } = useSun();
  return useMemo(() => {
    const { altitude, azimuth } = sunPosition(day, hour);
    const alt = (Math.max(altitude, 0) * Math.PI) / 180, az = (azimuth * Math.PI) / 180;
    const high = Math.min(1, Math.max(0, altitude / 30));
    return {
      // Scene axes: x is east, y is up, z is minus north.
      dir: new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)),
      altitude, high,
      sun: mixColour(C.sunLow, "#ffffff", high),
      // Fades in over the first few degrees, so there are no endless shadows at sunrise and sunset.
      sunPower: Math.min(1, Math.max(0, (altitude - 1) / 5)) * (1.1 + 0.45 * high),
      // Sky light is kept well under 1 so sunlit ground does not burn out to white and shadows stay readable.
      // (A directional light needs about three times the number to add the same brightness.)
      skyPower: 0.64 + 0.04 * high,
      skyLight: mixColour(C.skyDawn, C.skyLight, 0.7 + 0.3 * high),
      horizon: mixColour(C.skyDawn, C.sky, high),
      zenith: mixColour(C.skyTopDawn, C.skyTop, high),
    };
  }, [day, hour]);
}

const sunDir = (day: number, hour: number) => {
  const { altitude, azimuth } = sunPosition(day, hour);
  const alt = (altitude * Math.PI) / 180, az = (azimuth * Math.PI) / 180;
  // Scene axes: x is east, y is up, z is minus north.
  return { altitude, v: new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)) };
};

const SKY = 2000; // how far off the sun and its path are drawn: out at the sky, well beyond the fog

/**
 * The sun made visible, two ways. In the sky: the sun and its path for the chosen day, far off, for a low view.
 * On the ground: a dial round the plot with a mark for each hour's bearing and an arrow showing where the
 * sunlight comes from now, for the view from above.
 */
function SunPath({ x, z, reach }: { x: number; z: number; reach: number }) {
  const { day, hour, open } = useSun();
  const now = sunDir(day, hour);
  const marks = useMemo(() => {
    const sky: [number, number, number][] = [], hours: { sky: [number, number, number]; ground: [number, number, number]; h: number }[] = [];
    for (let h = 5.5; h <= 19; h += 0.125) {
      const s = sunDir(day, h);
      if (s.altitude < 0) continue;
      const at: [number, number, number] = [x + s.v.x * SKY, s.v.y * SKY, z + s.v.z * SKY];
      sky.push(at);
      const flat = Math.hypot(s.v.x, s.v.z) || 1;
      if (Number.isInteger(h)) hours.push({ sky: at, ground: [x + (s.v.x / flat) * reach, 0.4, z + (s.v.z / flat) * reach], h });
    }
    const ring: [number, number, number][] = Array.from({ length: 73 }, (_, k) => [x + Math.cos((k / 72) * 2 * Math.PI) * reach, 0.4, z + Math.sin((k / 72) * 2 * Math.PI) * reach]);
    return { sky, hours, ring };
  }, [day, x, z, reach]);
  if (!open || marks.sky.length < 2) return null;
  const up = now.altitude > 0;
  const flat = Math.hypot(now.v.x, now.v.z) || 1, fx = now.v.x / flat, fz = now.v.z / flat;
  const overlay = { transparent: true, depthTest: false, fog: false } as const;
  return (
    <>
      <Line points={marks.sky} color={C.sun} lineWidth={1.5} dashed dashSize={30} gapSize={22} transparent opacity={0.8} fog={false} />
      {marks.hours.map((m) => (
        <group key={m.h}>
          <mesh position={m.sky}><sphereGeometry args={[11, 10, 8]} /><meshBasicMaterial color={C.sun} fog={false} /></mesh>
          <mesh position={m.ground} renderOrder={5}><sphereGeometry args={[reach * 0.008, 10, 8]} /><meshBasicMaterial color={C.sun} {...overlay} opacity={0.9} /></mesh>
          {m.h % 2 === 0 && <Html position={m.ground} center zIndexRange={[4, 0]} className="tag tag-hour">{m.h}:00</Html>}
        </group>
      ))}
      <Line points={marks.ring} color={C.sun} lineWidth={1} opacity={0.45} renderOrder={5} {...overlay} />
      {up && (
        <>
          {/* Sunlight travels from the dial's rim towards the plot. */}
          <Line points={[[x + fx * reach, 0.4, z + fz * reach], [x + fx * reach * 0.55, 0.4, z + fz * reach * 0.55]]} color={C.sun} lineWidth={3} opacity={0.95} renderOrder={6} {...overlay} />
          <mesh position={[x + fx * reach * 0.52, 0.4, z + fz * reach * 0.52]} rotation={[Math.PI / 2, 0, Math.atan2(fx, -fz)]} renderOrder={6}>
            <coneGeometry args={[reach * 0.035, reach * 0.09, 3]} />
            <meshBasicMaterial color={C.sun} {...overlay} />
          </mesh>
          <Html position={[x + fx * reach * 1.08, 0.4, z + fz * reach * 1.08]} center zIndexRange={[4, 0]} className="tag tag-height">Sun · {Math.round(now.altitude)}° up</Html>
        </>
      )}
    </>
  );
}

/** Sunlight, sky light, a sky dome and fog, all set by the time of day. */
function Daylight({ x, z }: { x: number; z: number }) {
  const d = useDaylight();
  const light = useRef<THREE.DirectionalLight>(null);
  const [disc, setDisc] = useState<THREE.Mesh | null>(null);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.position.set(x + d.dir.x * 500, d.dir.y * 500, z + d.dir.z * 500);
    l.target.position.set(x, 0, z);
    l.target.updateMatrixWorld();
  }, [x, z, d]);
  return (
    <>
      <color attach="background" args={[d.horizon]} />
      <fog attach="fog" args={[d.horizon, 520, 1150]} />
      <hemisphereLight args={[d.skyLight, C.groundLight, d.skyPower]} />
      <directionalLight
        ref={light} color={d.sun} intensity={d.sunPower} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.6}
        shadow-camera-left={-460} shadow-camera-right={460} shadow-camera-top={460} shadow-camera-bottom={-460}
        shadow-camera-near={10} shadow-camera-far={1400}
      />
      {/* The sky itself: atmospheric scattering, hazier and redder as the sun gets low. */}
      <Sky distance={2300} sunPosition={d.dir} turbidity={0.6 + 1.6 * (1 - d.high)} rayleigh={0.35 + 1.4 * (1 - d.high)} mieCoefficient={0.002} mieDirectionalG={0.95} />
      {/* The sun's disc, far off: what the light shafts are cast from. */}
      <mesh ref={setDisc} position={[x + d.dir.x * SKY, d.dir.y * SKY, z + d.dir.z * SKY]} visible={d.altitude > 0}>
        <sphereGeometry args={[42, 24, 16]} />
        <meshBasicMaterial color="#fff1cf" fog={false} transparent depthWrite={false} />
      </mesh>
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.06} intensity={0.2} />
        {disc && d.altitude > 0 ? <GodRays sun={disc} samples={40} density={0.92} decay={0.93} weight={0.18} exposure={0.22} clampMax={1} blur /> : <></>}
      </EffectComposer>
    </>
  );
}

export default function Scene(props: Props) {
  const { site, plot, edges, envelope, design, showEnvelope, showDesign, focusKey } = props;
  const c = plot.length >= 3 ? centroid(plot) : { x: 0, y: 0 };
  // The entrance faces the widest road the plot fronts.
  let door: Pt | null = null, widest = 0;
  edges.forEach((e, i) => {
    if (!e.road || e.width <= widest || plot.length < 3) return;
    const a = plot[i], b = plot[(i + 1) % plot.length];
    widest = e.width; door = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  });
  return (
    <Canvas flat shadows frameloop={props.paused ? "never" : "always"} dpr={[1, 1.75]} camera={{ fov: 35, near: 1, far: 5000, position: [-140, 150, 200] }} gl={{ antialias: true }}>
      <Daylight x={c.x} z={-c.y} />
      {plot.length >= 3 && <SunPath x={c.x} z={-c.y} reach={Math.max(140, (design?.height ?? 30) * 1.6, ...plot.map((p) => Math.hypot(p.x - c.x, p.y - c.y) * 3))} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x, 0, -c.y]} receiveShadow>
        <planeGeometry args={[5000, 5000]} />
        <meshStandardMaterial color={C.ground} roughness={1} {...back(9)} />
      </mesh>
      {site && <Context site={site} plot={plot} />}
      {site && <StreetLife site={site} plot={plot} moving={props.streetLife} />}
      <PlotMarks plot={plot} edges={edges} />
      {showDesign && design && <Building design={design} door={door} />}
      {showDesign && design && <Grounds plot={plot} design={design} />}
      {showEnvelope && envelope.length > 0 && <Envelope slices={envelope} />}
      <Rig plot={plot} focusKey={focusKey} height={design?.height ?? 30} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI / 2 - 0.04} minDistance={25} maxDistance={900} />
    </Canvas>
  );
}
