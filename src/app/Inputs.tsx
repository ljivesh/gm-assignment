// The road and building inputs, shared by the guided steps and the workspace's left panel.
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { USES, type UseType } from "../core/rules";
import NumberField from "./NumberField";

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
    <div className="space-y-2.5">
      {roads.length === 0 && (
        <p className="rounded-md border border-brand/30 bg-brand/5 px-3 py-2 text-[13px]">
          No road is marked. Click the edge of the plot that faces a public road.
        </p>
      )}
      {roads.map((e) => (
        <div key={e.index} className="flex items-center justify-between gap-3 rounded-md border border-l-[3px] border-l-brand bg-card px-3 py-2">
          <div className="min-w-0">
            <div className="truncate font-medium" title={e.name || "Road"}>{e.name || "Road"}</div>
            <div className="text-xs text-muted-foreground">
              {e.auto ? (e.estimated ? "Width estimated from the map" : "Width from the map") : "Set by you"}
              {!e.auto && <> · <button className="underline underline-offset-2 hover:text-foreground" onClick={() => p.onResetEdge(e.index)}>reset</button></>}
            </div>
          </div>
          <NumberField label={`Width of ${e.name || "road"}`} value={e.width} min={2} max={100} step={0.5} onCommit={(w) => p.onWidth(e.index, w)} />
        </div>
      ))}
      <label className="flex cursor-pointer items-start gap-2.5 pt-1">
        <Checkbox className="mt-0.5" checked={p.nearStation} onCheckedChange={(v) => p.onStation(v === true)} />
        <span>
          Rail station within 500 m
          <span className="block text-xs text-muted-foreground">
            {p.station ? `${p.station.name}, about ${n0(p.station.dist)} m away` : "No station data here; tick it if you know there is one"}
            {p.stationManual && <> · <button className="underline underline-offset-2 hover:text-foreground" onClick={(ev) => { ev.preventDefault(); p.onStation(null); }}>reset</button></>}
          </span>
        </span>
      </label>
    </div>
  );
}

export function BuildingInputs(p: { use: UseType; floorHeight: number; onUse: (u: UseType) => void; onFloorHeight: (h: number) => void }) {
  return (
    <div className="space-y-3">
      <ToggleGroup type="single" variant="outline" size="sm" className="w-full" value={p.use} onValueChange={(v) => { if (v) p.onUse(v as UseType); }} aria-label="Building type">
        {(Object.keys(USES) as UseType[]).map((u) => (
          <ToggleGroupItem key={u} value={u} className="min-w-0 flex-1 px-1 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground" title={USES[u].label}>{u === "condo" ? "Condo" : USES[u].label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="flex items-center justify-between">
        <span>Floor-to-floor height</span>
        <NumberField label="Floor-to-floor height" value={p.floorHeight} min={2.4} max={6} step={0.1} onCommit={p.onFloorHeight} />
      </div>
    </div>
  );
}
