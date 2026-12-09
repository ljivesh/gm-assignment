// Facades drawn in code: one tile is one bay wide and one floor high, repeated along each wall, so the floor
// lines in the picture are the real floors. Tonal, like a card model: no photographs.
import * as THREE from "three";
import type { UseType } from "../core/rules";
import { THEME } from "./theme";

export type FacadeKind = UseType | "ground" | "neighbour";

/** Width of one bay in metres. */
export const BAY: Record<FacadeKind, number> = { condo: 6, hotel: 4, office: 3, retail: 8, ground: 6, neighbour: 4 };

const C = THEME.scene;
const N = 256;

type Draw = (g: CanvasRenderingContext2D, box: (x0: number, y0: number, x1: number, y1: number, colour: string) => void) => void;

/** Coordinates run 0 to 1, with y measured up from the floor. */
const DRAW: Record<FacadeKind, Draw> = {
  condo: (_, box) => {
    box(0, 0, 1, 1, C.design);
    box(0.1, 0.04, 0.6, 0.8, C.designGlass); // balcony door
    box(0.06, 0.04, 0.64, 0.36, C.designTrim); // balcony front
    box(0.72, 0.32, 0.92, 0.76, C.designGlass); // bedroom window
    box(0, 0.93, 1, 1, C.designTrim); // slab edge
  },
  hotel: (_, box) => {
    box(0, 0, 1, 1, C.design);
    box(0.2, 0.2, 0.8, 0.8, C.designTrim);
    box(0.23, 0.23, 0.77, 0.77, C.designGlass);
    box(0, 0.95, 1, 1, C.designTrim);
  },
  office: (_, box) => {
    box(0, 0, 1, 1, C.design);
    box(0, 0.28, 1, 0.88, C.designGlass); // ribbon glazing
    box(0, 0.28, 0.035, 0.88, C.designTrim); // mullions
    box(0.5, 0.28, 0.535, 0.88, C.designTrim);
    box(0, 0.94, 1, 1, C.designTrim);
  },
  retail: (_, box) => {
    box(0, 0, 1, 1, C.design);
    box(0.08, 0.72, 0.92, 0.84, C.designGlass); // high strip window
    box(0, 0, 0.012, 1, C.designTrim); // panel joints
    box(0.5, 0, 0.512, 1, C.designTrim);
    box(0, 0.95, 1, 1, C.designTrim);
  },
  ground: (_, box) => {
    box(0, 0, 1, 1, C.design);
    box(0.05, 0, 0.95, 0.82, C.designGlass); // shopfront
    box(0.49, 0, 0.51, 0.82, C.designTrim);
    box(0, 0.86, 1, 1, C.designTrim); // canopy
  },
  neighbour: (_, box) => {
    box(0, 0, 1, 1, "#ffffff"); // multiplied by the building's own grey
    box(0.24, 0.3, 0.76, 0.7, C.buildingWindow);
  },
};

const cache = new Map<FacadeKind, THREE.Texture>();

export function facade(kind: FacadeKind): THREE.Texture {
  let t = cache.get(kind);
  if (t) return t;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const g = canvas.getContext("2d")!;
  DRAW[kind](g, (x0, y0, x1, y1, colour) => {
    g.fillStyle = colour;
    g.fillRect(Math.round(x0 * N), Math.round((1 - y1) * N), Math.round((x1 - x0) * N), Math.round((y1 - y0) * N));
  });
  t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  cache.set(kind, t);
  return t;
}
