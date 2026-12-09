// The sun study's date and time. Kept outside React state so that playing the day re-renders only the sun
// control and the 3D lights, not the whole workspace.
import { useSyncExternalStore } from "react";

export type SunState = { day: number; hour: number; playing: boolean; /** The sun study is on screen: its controls, the dial and the path. */ open: boolean };

export const SUN_HOURS = { from: 6, to: 18.5 };

let state: SunState = { day: 80, hour: 10, playing: false, open: false };
const listeners = new Set<() => void>();

export function setSun(patch: Partial<SunState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const getSun = () => state;
export function useSun(): SunState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getSun);
}
