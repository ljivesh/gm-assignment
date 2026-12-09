// The road and building inputs, shared by the guided steps and the workspace's left panel.
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { USES, type UseType } from "../core/rules";
import { THEME } from "./theme";
import NumberField from "./NumberField";
import { Notice, TextButton } from "./ui";

export type PanelEdge = { index: number; road: boolean; width: number; name: string; estimated: boolean; auto: boolean };
export type Show = { setbacks: boolean; height: boolean; envelope: boolean; design: boolean };

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");

export function RoadInputs(p: {
  edges: PanelEdge[];
  station: { name: string; dist: number } | null;
  nearStation: boolean;
  stationManual: boolean;
  onWidth: (edge: number, w: number) => void;
  onResetEdge: (edge: number) => void;
  onStation: (v: boolean | null) => void;
}) {
  const roads = p.edges.filter((e) => e.road);
  return (
    <div className="space-y-2">
      {roads.length === 0 && (
        <Notice>No road is marked. Click the edge of the plot that faces a public road.</Notice>
      )}
      {roads.map((e) => (
        <div key={e.index} className="flex items-center justify-between gap-3 rounded-md border border-l-[3px] border-l-brand bg-card py-2 pl-3 pr-2">
          <div className="min-w-0">
            <div className="truncate font-medium" title={e.name || "Road"}>{e.name || "Road"}</div>
            <div className="type-caption text-muted-foreground">
              {e.auto ? (e.estimated ? "Width estimated from the map" : "Width from the map") : "Set by you"}
              {!e.auto && <> · <TextButton onClick={() => p.onResetEdge(e.index)}>reset</TextButton></>}
            </div>
          </div>
          <NumberField label={`Width of ${e.name || "road"}`} value={e.width} min={2} max={100} step={0.5} onCommit={(w) => p.onWidth(e.index, w)} />
        </div>
      ))}
      <label className="flex cursor-pointer items-start gap-2 pt-1">
        <Checkbox className="mt-px" checked={p.nearStation} onCheckedChange={(v) => p.onStation(v === true)} />
        <span>
          Rail station within 500 m
          <span className="block type-caption text-muted-foreground">
            {p.station ? `${p.station.name}, about ${n0(p.station.dist)} m away` : "No station data here; tick it if you know there is one"}
            {p.stationManual && <> · <TextButton onClick={(ev) => { ev.preventDefault(); p.onStation(null); }}>reset</TextButton></>}
          </span>
        </span>
      </label>
    </div>
  );
}

export function TypeButtons(p: { use: UseType; onUse: (u: UseType) => void }) {
  return (
    <ToggleGroup type="single" variant="outline" size="sm" className="w-full" value={p.use} onValueChange={(v) => { if (v) p.onUse(v as UseType); }} aria-label="Building type">
      {(Object.keys(USES) as UseType[]).map((u) => (
        <ToggleGroupItem key={u} value={u} className="min-w-0 flex-1 px-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground" title={USES[u].label}>
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: THEME.scene.use[u] }} aria-hidden />
          {u === "condo" ? "Condo" : USES[u].label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function FloorHeight(p: { floorHeight: number; onFloorHeight: (h: number) => void }) {
  return (
    <div className="flex items-center justify-between">
      <span>Floor-to-floor height</span>
      <NumberField label="Floor-to-floor height" value={p.floorHeight} min={2.4} max={6} step={0.1} onCommit={p.onFloorHeight} />
    </div>
  );
}

export function BuildingInputs(p: { use: UseType; floorHeight: number; onUse: (u: UseType) => void; onFloorHeight: (h: number) => void }) {
  return (
    <div className="space-y-3">
      <TypeButtons use={p.use} onUse={p.onUse} />
      <FloorHeight floorHeight={p.floorHeight} onFloorHeight={p.onFloorHeight} />
    </div>
  );
}
