// The 3D view: the plot among its real neighbours, the allowed space, and the chosen design.
import { useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Design, Slice } from "../core/analyse";
import { centroid, pointInRing, type Ring } from "../core/geom";
import { buildingsGeometry, flatShape, mergePrisms, outlines, roadsGeometry, shell } from "./meshes";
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
  const buildings = useDisposable(() => {
    const skip = new Set(onPlot);
    return buildingsGeometry(near.buildings.filter((_, i) => !skip.has(i)));
  }, [near, onPlotKey]);
  const ground = useDisposable(() => roadsGeometry(near.ground, 0.04), [near]);
  const elevated = useDisposable(() => roadsGeometry(near.elevated, 11), [near]);
  return (
    <>
      <mesh geometry={ground} receiveShadow><meshStandardMaterial color={C.road} roughness={1} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={elevated} castShadow><meshStandardMaterial color={C.elevatedRoad} roughness={1} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={buildings} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} /></mesh>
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

function Building({ design }: { design: Design }) {
  const mass = useDisposable(() => mergePrisms(design.floors), [design]);
  const lines = useDisposable(() => outlines(design.floors.flatMap((f) => [{ shape: f.shape, z: f.z1 }, ...(f.level === 1 ? [{ shape: f.shape, z: 0.1 }] : [])])), [design]);
  if (!mass) return null;
  const top = design.floors[design.floors.length - 1];
  const tc = centroid(top.shape[0]);
  return (
    <>
      <mesh geometry={mass} castShadow receiveShadow>
        <meshStandardMaterial color={C.design} roughness={0.75} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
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
    <Canvas flat shadows dpr={[1, 1.75]} camera={{ fov: 35, near: 1, far: 5000, position: [-140, 150, 200] }} gl={{ antialias: true }}>
      <color attach="background" args={[C.sky]} />
      <fog attach="fog" args={[C.sky, 520, 1150]} />
      <hemisphereLight args={[C.skyLight, C.groundLight, 1.9]} />
      <Sun x={c.x} z={-c.y} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[c.x, 0, -c.y]} receiveShadow>
        <planeGeometry args={[5000, 5000]} />
        <meshStandardMaterial color={C.ground} roughness={1} />
      </mesh>
      {site && <Context site={site} plot={plot} />}
      <PlotMarks plot={plot} edges={edges} />
      {showDesign && design && <Building design={design} />}
      {showEnvelope && envelope.length > 0 && <Envelope slices={envelope} />}
      <Rig plot={plot} focusKey={focusKey} height={design?.height ?? 30} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI / 2 - 0.04} minDistance={25} maxDistance={900} />
    </Canvas>
  );
}
