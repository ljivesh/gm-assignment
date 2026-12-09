// Street life in the 3D view: zebra crossings and signal poles where they are mapped, and illustrative
// vehicles and people moving along the real roads.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { centroid, type Ring } from "../core/geom";
import { zebraGeometry } from "./meshes";
import { CAR_MODELS, TRUCK_MODELS, useProps } from "./props";
import type { Site } from "./site";
import { at, buildStreet, signalState, step, VEHICLE, walkerAt, type Lamp } from "./street";
import { THEME } from "./theme";

const C = THEME.scene;
const LAMPS: Lamp[] = ["red", "amber", "green"];
const POLE = 6, HEAD = 1.9;
const MODELS = [...new Set<string>([...CAR_MODELS, ...TRUCK_MODELS])];

export default function StreetLife({ site, plot, moving }: { site: Site; plot: Ring; moving: boolean }) {
  // Rebuilt only when the plot moves a fair way, like the rest of the surroundings.
  const c = plot.length ? centroid(plot) : { x: 0, y: 0 };
  const cellX = Math.round(c.x / 120), cellY = Math.round(c.y / 120);
  const street = useMemo(() => buildStreet(site.roads, site.signals, { x: cellX * 120, y: cellY * 120 }), [site, cellX, cellY]);
  const zebra = useMemo(() => {
    const cx = cellX * 120, cy = cellY * 120;
    return zebraGeometry(site.crossings.filter((p) => Math.hypot(p.x - cx, p.y - cy) < 420), site.roads, 0.07);
  }, [site, cellX, cellY]);
  useEffect(() => () => zebra.dispose(), [zebra]);

  const bodies = useRef<THREE.InstancedMesh>(null), cabins = useRef<THREE.InstancedMesh>(null), people = useRef<THREE.InstancedMesh>(null);
  const poles = useRef<THREE.InstancedMesh>(null), heads = useRef<THREE.InstancedMesh>(null), lamps = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0), shown = useRef("");
  // Cars and trucks are drawn from models once those have loaded; until then, and for motorcycles, plain boxes.
  const models = useProps(MODELS, "vehicle");
  const fleet = useRef<(THREE.InstancedMesh | null)[]>([]);
  const cast = useMemo(() => {
    const slots = MODELS.map(() => [] as number[]);
    const of = street.vehicles.map((v, i) => {
      if (v.kind === "bike") return null;
      const name = v.kind === "truck" ? TRUCK_MODELS[v.tint % TRUCK_MODELS.length] : CAR_MODELS[v.tint % CAR_MODELS.length];
      const m = MODELS.indexOf(name);
      return { m, slot: slots[m].push(i) - 1 };
    });
    return { of, counts: slots.map((l) => l.length) };
  }, [street]);
  const nV = street.vehicles.length, nW = street.walkers.length, nP = street.poles.length;

  // Colours and the things that never move are set once per street.
  useEffect(() => {
    const col = new THREE.Color(), o = new THREE.Object3D();
    street.vehicles.forEach((v, i) => {
      const paints = v.kind === "truck" ? C.trucks : C.vehicles;
      bodies.current?.setColorAt(i, col.set(paints[v.tint % paints.length]));
    });
    street.walkers.forEach((w, i) => people.current?.setColorAt(i, col.set(C.people[w.tint % C.people.length])));
    street.poles.forEach((p, i) => {
      o.rotation.set(0, Math.atan2(p.uy, p.ux), 0);
      o.scale.set(1, 1, 1);
      o.position.set(p.x, POLE / 2, -p.y); o.updateMatrix(); poles.current?.setMatrixAt(i, o.matrix);
      o.position.set(p.x, POLE + HEAD / 2, -p.y); o.updateMatrix(); heads.current?.setMatrixAt(i, o.matrix);
      LAMPS.forEach((_, k) => {
        // Lamps face both ways along the road, so they read from either side.
        o.position.set(p.x, POLE + HEAD - 0.35 - k * 0.6, -p.y); o.updateMatrix(); lamps.current?.setMatrixAt(i * 3 + k, o.matrix);
      });
    });
    for (const m of [bodies.current, people.current, poles.current, heads.current, lamps.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    shown.current = "";
  }, [street]);

  useFrame((_, delta) => {
    const dt = moving ? Math.min(delta, 0.1) : 0;
    clock.current += dt;
    const t = clock.current, o = new THREE.Object3D();
    if (dt > 0) step(street, dt, t);
    if (bodies.current && cabins.current && nV) {
      street.vehicles.forEach((v, i) => {
        const d = VEHICLE[v.kind], h = at(street.lanes[v.lane], v.s), as = models ? cast.of[i] : null;
        o.rotation.set(0, Math.atan2(h.uy, h.ux), 0);
        const mesh = as ? fleet.current[as.m] : null;
        if (as && mesh) {
          // The model is one unit long, so its scale is the vehicle's length. Its stand-in box shrinks to nothing.
          o.position.set(h.x, 0.05, -h.y); o.scale.setScalar(d.len); o.updateMatrix();
          mesh.setMatrixAt(as.slot, o.matrix);
          o.scale.setScalar(0); o.updateMatrix();
          bodies.current!.setMatrixAt(i, o.matrix); cabins.current!.setMatrixAt(i, o.matrix);
          return;
        }
        o.position.set(h.x, 0.25 + d.height / 2, -h.y); o.scale.set(d.len, d.height, d.width); o.updateMatrix();
        bodies.current!.setMatrixAt(i, o.matrix);
        // The glass: a cabin on a car, a window band round a truck, the rider on a motorcycle.
        if (v.kind === "truck") { o.position.y = 0.25 + d.height * 0.66; o.scale.set(d.len * 0.97, d.height * 0.3, d.width * 1.02); }
        else if (v.kind === "bike") { o.position.y = 0.25 + d.height + 0.3; o.scale.set(0.45, 0.75, 0.45); }
        else { o.position.set(h.x - h.ux * 0.25, 0.25 + d.height + 0.27, -(h.y - h.uy * 0.25)); o.scale.set(d.len * 0.5, 0.55, d.width * 0.9); }
        o.updateMatrix();
        cabins.current!.setMatrixAt(i, o.matrix);
      });
      bodies.current.instanceMatrix.needsUpdate = true; cabins.current.instanceMatrix.needsUpdate = true;
      for (const m of fleet.current) if (m) m.instanceMatrix.needsUpdate = true;
    }
    if (people.current && nW) {
      street.walkers.forEach((w, i) => {
        const h = walkerAt(street, w, t);
        o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.set(h.x, 0.86, -h.y); o.updateMatrix();
        people.current!.setMatrixAt(i, o.matrix);
      });
      people.current.instanceMatrix.needsUpdate = true;
    }
    // Lamps are recoloured only when a signal changes.
    const states = signalState(0, t) + signalState(1, t);
    if (lamps.current && nP && states !== shown.current) {
      shown.current = states;
      const col = new THREE.Color();
      street.poles.forEach((p, i) => {
        const lit = signalState(p.axis, t);
        LAMPS.forEach((l, k) => lamps.current!.setColorAt(i * 3 + k, col.set(l === lit ? C.lamp[l] : C.lamp.off)));
      });
      if (lamps.current.instanceColor) lamps.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      <mesh geometry={zebra}><meshBasicMaterial color={C.marking} side={THREE.DoubleSide} /></mesh>
      {nP > 0 && (
        <>
          <instancedMesh key={`p${nP}`} ref={poles} args={[undefined, undefined, nP]} castShadow frustumCulled={false}>
            <cylinderGeometry args={[0.14, 0.18, POLE, 6]} />
            <meshStandardMaterial color={C.pole} roughness={0.9} />
          </instancedMesh>
          <instancedMesh key={`h${nP}`} ref={heads} args={[undefined, undefined, nP]} castShadow frustumCulled={false}>
            <boxGeometry args={[0.6, HEAD, 0.7]} />
            <meshStandardMaterial color={C.lamp.off} roughness={0.9} />
          </instancedMesh>
          <instancedMesh key={`l${nP}`} ref={lamps} args={[undefined, undefined, nP * 3]} frustumCulled={false}>
            <sphereGeometry args={[0.33, 10, 8]} />
            <meshBasicMaterial toneMapped={false} />
          </instancedMesh>
        </>
      )}
      {moving && nV > 0 && (
        <>
          <instancedMesh key={`b${nV}`} ref={bodies} args={[undefined, undefined, nV]} castShadow frustumCulled={false}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial roughness={0.6} />
          </instancedMesh>
          <instancedMesh key={`c${nV}`} ref={cabins} args={[undefined, undefined, nV]} castShadow frustumCulled={false}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color={C.vehicleGlass} roughness={0.35} />
          </instancedMesh>
        </>
      )}
      {moving && models && models.map((m, k) => cast.counts[k] > 0 && (
        <instancedMesh key={`${MODELS[k]}${cast.counts[k]}`} ref={(el) => { fleet.current[k] = el; }} args={[m.geometry, m.material, cast.counts[k]]} castShadow frustumCulled={false} dispose={null} />
      ))}
      {moving && nW > 0 && (
        <instancedMesh key={`w${nW}`} ref={people} args={[undefined, undefined, nW]} castShadow frustumCulled={false}>
          <capsuleGeometry args={[0.24, 1.2, 3, 8]} />
          <meshStandardMaterial roughness={0.9} />
        </instancedMesh>
      )}
    </>
  );
}
