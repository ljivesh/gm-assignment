// Ready-made models for the small, illustrative things in the scene: vehicles and trees.
// From Kenney's Car Kit and Nature Kit (www.kenney.nl), both CC0; see public/models/LICENSE.txt.
// Each model is loaded once, flattened to a single geometry and drawn through an instanced mesh.
import { useEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { THEME } from "./theme";

export type Prop = { geometry: THREE.BufferGeometry; material: THREE.Material };

export const CAR_MODELS = ["sedan", "taxi", "suv", "van", "sedan", "suv"] as const;
export const TRUCK_MODELS = ["delivery", "van"] as const;
export const TREE_MODELS = ["tree_default", "tree_oak", "tree_detailed", "tree_default", "tree_oak", "tree_palmTall"] as const;

const cache = new Map<string, Promise<Prop | null>>();
const loader = new GLTFLoader();

function flatten(scene: THREE.Object3D): { geometry: THREE.BufferGeometry; materials: THREE.Material[]; parts: { start: number; count: number; material: THREE.Material }[] } | null {
  scene.updateMatrixWorld(true);
  const gs: THREE.BufferGeometry[] = [], parts: { start: number; count: number; material: THREE.Material }[] = [];
  let at = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    src.applyMatrix4(m.matrixWorld);
    const n = src.getAttribute("position").count;
    const groups = m.geometry.groups.length && mats.length > 1 ? m.geometry.groups : [{ start: 0, count: m.geometry.index ? m.geometry.index.count : n, materialIndex: 0 }];
    for (const g of groups) parts.push({ start: at + g.start, count: g.count, material: mats[g.materialIndex ?? 0] });
    at += n;
    const g = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "uv"]) { const a = src.getAttribute(name); if (a) g.setAttribute(name, a); }
    if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    gs.push(g);
  });
  if (!gs.length) return null;
  const geometry = mergeGeometries(gs, false);
  return geometry ? { geometry, materials: parts.map((p) => p.material), parts } : null;
}

/** A vehicle: nose along +x, wheels on the ground, centred, one unit long. Keeps the kit's own colours. */
function asVehicle(scene: THREE.Object3D): Prop | null {
  const f = flatten(scene);
  if (!f) return null;
  const g = f.geometry;
  g.rotateY(Math.PI / 2); // the kit's cars face +z
  g.computeBoundingBox();
  const b = g.boundingBox!, len = b.max.x - b.min.x || 1;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(1 / len, 1 / len, 1 / len);
  const material = f.materials[0];
  (material as THREE.MeshStandardMaterial).metalness = 0;
  (material as THREE.MeshStandardMaterial).roughness = 0.7;
  return { geometry: g, material };
}

/** A tree: standing on the ground, one unit tall, recoloured to the scene's own green and bark. */
function asTree(scene: THREE.Object3D): Prop | null {
  const f = flatten(scene);
  if (!f) return null;
  const g = f.geometry, n = g.getAttribute("position").count, col = new Float32Array(n * 3);
  const leaf = new THREE.Color(THEME.scene.tree), bark = new THREE.Color(THEME.scene.trunk);
  for (const p of f.parts) {
    const c = /leaf/i.test(p.material.name) ? leaf : bark;
    for (let i = p.start; i < p.start + p.count && i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.deleteAttribute("uv");
  g.computeBoundingBox();
  const b = g.boundingBox!, h = b.max.y - b.min.y || 1;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(1 / h, 1 / h, 1 / h);
  return { geometry: g, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }) };
}

function load(name: string, kind: "vehicle" | "tree"): Promise<Prop | null> {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`/models/${name}.glb`).then((g) => (kind === "vehicle" ? asVehicle(g.scene) : asTree(g.scene))).catch(() => null);
    cache.set(name, p);
  }
  return p;
}

/** The named models once they have all loaded, or null until then (and for good if any fails): callers draw their plain stand-ins meanwhile. */
export function useProps(names: readonly string[], kind: "vehicle" | "tree"): Prop[] | null {
  const [props, setProps] = useState<Prop[] | null>(null);
  const key = names.join(",");
  useEffect(() => {
    let live = true;
    Promise.all(key.split(",").map((n) => load(n, kind))).then((list) => { if (live && list.every(Boolean)) setProps(list as Prop[]); });
    return () => { live = false; };
  }, [key, kind]);
  return props;
}
