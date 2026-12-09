// The 3D view: the plot among its real neighbours, the allowed space, and the chosen design.
import { useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Design, Slice } from "../core/analyse";
import { centroid, inset, pointInRing, shrinkToArea, shapeArea, subtract, type Ring, type Shape } from "../core/geom";
import { grounds } from "./landscape";
import { BAY, facade, type FacadeKind } from "./facades";
import { buildingsGeometry, facadeWalls, flatShape, outlines, roadMarkings, roadsGeometry, roofCaps, shell } from "./meshes";
import { THEME } from "./theme";
import type { Site } from "./site";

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
};

const RADIUS = 560;
const C = THEME.scene;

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
  const elevated = useDisposable(() => roadsGeometry(near.elevated, 11), [near]);
  const marks = useDisposable(() => {
    const cx = cellX * 120, cy = cellY * 120;
    return roadMarkings(near.ground.filter((r) => r.line.some((p) => Math.hypot(p.x - cx, p.y - cy) < 300)), 0.06);
  }, [near]);
  return (
    <>
      <mesh geometry={ground} receiveShadow><meshStandardMaterial color={C.road} roughness={1} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={marks}><meshBasicMaterial color={C.marking} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={elevated} castShadow><meshStandardMaterial color={C.elevatedRoad} roughness={1} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={buildings.walls} castShadow receiveShadow><meshStandardMaterial vertexColors map={facade("neighbour")} roughness={0.95} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={buildings.roofs} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} /></mesh>
    </>
  );
}

function PlotMarks({ plot, edges }: { plot: Ring; edges: SceneEdge[] }) {
  const fill = useDisposable(() => (plot.length >= 3 ? flatShape([plot], 0.07) : null), [plot]);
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

function Walls({ kind, floors }: { kind: FacadeKind; floors: Design["floors"] }) {
  const g = useDisposable(() => facadeWalls(floors, BAY[kind]), [floors, kind]);
  if (!g) return null;
  return (
    <mesh geometry={g} castShadow receiveShadow>
      <meshStandardMaterial map={facade(kind)} roughness={0.75} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
    </mesh>
  );
}

/** Open ground round the design: paving, the planted band the zone asks for, and trees in it. */
function Grounds({ plot, design }: { plot: Ring; design: Design }) {
  const g = useMemo(() => grounds(plot, design.floors[0].shape, 0.5 * 0.045 * design.gfa), [plot, design]);
  const paving = useDisposable(() => (g ? flatShape(g.open, 0.09) : null), [g]);
  const planted = useDisposable(() => (g ? flatShape(g.planted, 0.12) : null), [g]);
  const trunks = useRef<THREE.InstancedMesh>(null), crowns = useRef<THREE.InstancedMesh>(null);
  const count = g?.trees.length ?? 0;
  useEffect(() => {
    if (!g) return;
    const m = new THREE.Matrix4();
    g.trees.forEach((p, i) => {
      // Sizes vary a little from tree to tree, fixed by position so they do not jump between renders.
      const k = 0.85 + ((Math.abs(Math.round(p.x * 7 + p.y * 13)) % 7) / 6) * 0.4;
      trunks.current?.setMatrixAt(i, m.makeScale(1, k, 1).setPosition(p.x, 1.1 * k, -p.y));
      crowns.current?.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p.x, 3.4 * k, -p.y));
    });
    for (const r of [trunks.current, crowns.current]) if (r) { r.count = g.trees.length; r.instanceMatrix.needsUpdate = true; }
  }, [g]);
  if (!g) return null;
  return (
    <>
      {paving && <mesh geometry={paving} receiveShadow><meshStandardMaterial color={C.paving} roughness={1} side={THREE.DoubleSide} /></mesh>}
      {planted && <mesh geometry={planted} receiveShadow><meshStandardMaterial color={C.planted} roughness={1} side={THREE.DoubleSide} /></mesh>}
      {count > 0 && (
        <>
          <instancedMesh key={`t${count}`} ref={trunks} args={[undefined, undefined, count]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 2.2, 6]} />
            <meshStandardMaterial color={C.elevatedRoad} roughness={1} />
          </instancedMesh>
          <instancedMesh key={`c${count}`} ref={crowns} args={[undefined, undefined, count]} castShadow>
            <icosahedronGeometry args={[1.7, 1]} />
            <meshStandardMaterial color={C.tree} roughness={1} flatShading />
          </instancedMesh>
        </>
      )}
    </>
  );
}

/** Flat roof details: planted terraces where the building steps back, a walkway line round each roof, and the core on top. */
function roofDetails(design: Design) {
  const terraces: { shape: Shape; z: number }[] = [], lines: { shape: Shape; z: number }[] = [];
  design.floors.forEach((f, i) => {
    const next = design.floors[i + 1];
    if (next && next.shape === f.shape) return;
    const exposed = next ? subtract(f.shape, next.shape) : f.shape;
    if (next) { const t = inset(exposed, 1.2); if (shapeArea(t) > 6) terraces.push({ shape: t, z: f.z1 + 0.04 }); }
    else {
      lines.push({ shape: inset(f.shape, 1), z: f.z1 + 0.05 });
      if (f.shape.length === 1) lines.push({ shape: shrinkToArea(f.shape, f.area * 0.12), z: f.z1 + 0.05 });
    }
  });
  return { terraces, lines };
}

function Building({ design }: { design: Design }) {
  const groups = useMemo(() => facadeGroups(design), [design]);
  const mass = useDisposable(() => roofCaps(design.floors), [design]);
  const roof = useMemo(() => roofDetails(design), [design]);
  // Outlines at the ground and wherever a roof or terrace starts; the drawn facade already shows each floor.
  const lines = useDisposable(() => outlines([
    { shape: design.floors[0].shape, z: 0.1 },
    ...design.floors.filter((f, i) => design.floors[i + 1]?.shape !== f.shape).map((f) => ({ shape: f.shape, z: f.z1 })),
    ...roof.lines,
  ]), [design, roof]);
  const terraces = useDisposable(() => {
    const gs = roof.terraces.map((t) => flatShape(t.shape, t.z)).filter((g): g is THREE.BufferGeometry => !!g);
    if (!gs.length) return null;
    const merged = mergeGeometries(gs, false);
    gs.forEach((g) => g.dispose());
    return merged;
  }, [roof]);
  if (!mass) return null;
  const top = design.floors[design.floors.length - 1];
  const tc = centroid(top.shape[0]);
  return (
    <>
      {groups.map((g) => <Walls key={g.kind} kind={g.kind} floors={g.floors} />)}
      <mesh geometry={mass} castShadow receiveShadow>
        <meshStandardMaterial color={C.designRoof} roughness={0.9} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
      {terraces && <mesh geometry={terraces} receiveShadow><meshStandardMaterial color={C.planted} roughness={1} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} /></mesh>}
      <lineSegments geometry={lines}><lineBasicMaterial color={C.designLine} transparent opacity={0.55} /></lineSegments>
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

/** A dome that fades from pale blue overhead to the horizon colour, which the fog also uses. */
function Sky({ x, z }: { x: number; z: number }) {
  const g = useDisposable(() => {
    const s = new THREE.SphereGeometry(2400, 24, 12);
    const top = new THREE.Color(C.skyTop), low = new THREE.Color(C.sky), col: number[] = [];
    const p = s.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, p.getY(i) / 2400) * 2.5);
      const c = low.clone().lerp(top, t);
      col.push(c.r, c.g, c.b);
    }
    s.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return s;
  }, []);
  return <mesh geometry={g} position={[x, 0, z]}><meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>;
}

function Sun({ x, z }: { x: number; z: number }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(x, 0, z);
    l.target.updateMatrixWorld();
  }, [x, z]);
  return (
    <directionalLight
      ref={light} position={[x - 180, 320, z + 140]} intensity={1.6} castShadow
      shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.6}
      shadow-camera-left={-420} shadow-camera-right={420} shadow-camera-top={420} shadow-camera-bottom={-420}
      shadow-camera-near={10} shadow-camera-far={900}
    />
  );
}

export default function Scene(props: Props) {
  const { site, plot, edges, envelope, design, showEnvelope, showDesign, focusKey } = props;
  const c = plot.length >= 3 ? centroid(plot) : { x: 0, y: 0 };
  return (
    <Canvas flat shadows="soft" dpr={[1, 1.75]} camera={{ fov: 35, near: 1, far: 5000, position: [-140, 150, 200] }} gl={{ antialias: true }}>
      <color attach="background" args={[C.sky]} />
      <fog attach="fog" args={[C.sky, 520, 1150]} />
      <Sky x={c.x} z={-c.y} />
      <hemisphereLight args={[C.skyLight, C.groundLight, 1.9]} />
      <Sun x={c.x} z={-c.y} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x, 0, -c.y]} receiveShadow>
        <planeGeometry args={[5000, 5000]} />
        <meshStandardMaterial color={C.ground} roughness={1} />
      </mesh>
      {site && <Context site={site} plot={plot} />}
      <PlotMarks plot={plot} edges={edges} />
      {showDesign && design && <Building design={design} />}
      {showDesign && design && <Grounds plot={plot} design={design} />}
      {showEnvelope && envelope.length > 0 && <Envelope slices={envelope} />}
      <Rig plot={plot} focusKey={focusKey} height={design?.height ?? 30} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI / 2 - 0.04} minDistance={25} maxDistance={900} />
    </Canvas>
  );
}
