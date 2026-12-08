// Workspace, left: the inputs in brief (still editable) and the designs to choose from.
import { Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Design, Result } from "../core/analyse";
import type { UseType } from "../core/rules";
import { cn } from "@/lib/utils";
import { BuildingInputs, RoadInputs, type PanelEdge } from "./Inputs";
import type { Step } from "./TopBar";

type Props = {
  result: Result | null;
  design: Design | null;
  blockName: string | null;
  hasSite: boolean;
  edges: PanelEdge[];
  station: { name: string; dist: number } | null;
  nearStation: boolean;
  stationManual: boolean;
  use: UseType;
  floorHeight: number;
  onWidth: (edge: number, w: number) => void;
  onResetEdge: (edge: number) => void;
  onStation: (v: boolean | null) => void;
  onUse: (u: UseType) => void;
  onFloorHeight: (h: number) => void;
  onDesign: (id: string) => void;
  onStep: (s: Step) => void;
};

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
const n1 = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function Section({ title, onEdit, children }: { title: string; onEdit?: () => void; children: React.ReactNode }) {
  return (
    <section className="border-b px-4 py-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {onEdit && <button onClick={onEdit} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Pencil className="size-3" />Edit</button>}
      </div>
      {children}
    </section>
  );
}

export default function LeftPanel(p: Props) {
  const r = p.result;
  return (
    <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-r bg-card lg:w-[320px]">
      <Section title="Plot" onEdit={() => p.onStep("plot")}>
        <div className="grid grid-cols-3 gap-2">
          <div><div className="text-xs text-muted-foreground">Area</div><div className="font-semibold tabular-nums">{r ? `${n0(r.plotArea)} m²` : "–"}</div></div>
          <div><div className="text-xs text-muted-foreground">Max floor area</div><div className="font-semibold tabular-nums">{r?.maxFloorArea ? `${n0(r.maxFloorArea)} m²` : "–"}</div></div>
          <div><div className="text-xs text-muted-foreground">Frontage</div><div className="font-semibold tabular-nums">{r?.frontage ? `${n1(r.frontage)} m` : "none"}</div></div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{p.blockName ? `Block ${p.blockName}` : "Outside zone ย.9"}{p.blockName && !p.hasSite ? " · surroundings loading or not available" : ""}</p>
      </Section>

      <Section title="Road">
        <RoadInputs edges={p.edges} station={p.station} nearStation={p.nearStation} stationManual={p.stationManual} onWidth={p.onWidth} onResetEdge={p.onResetEdge} onStation={p.onStation} />
      </Section>

      <Section title="Building">
        <BuildingInputs use={p.use} floorHeight={p.floorHeight} onUse={p.onUse} onFloorHeight={p.onFloorHeight} />
      </Section>

      <Section title="Designs that fit">
        {(!r || r.designs.length === 0) && <p className="text-muted-foreground">No design to show yet.</p>}
        <div className="space-y-2">
          {r?.designs.map((d) => {
            const on = p.design?.id === d.id;
            return (
              <button
                key={d.id} onClick={() => p.onDesign(d.id)} aria-pressed={on}
                className={cn("w-full rounded-lg border px-3 py-2.5 text-left transition-colors", on ? "border-brand bg-brand/5 ring-1 ring-brand" : "hover:bg-accent")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{d.name}</span>
                  <Badge variant="outline" className={d.passes ? "border-ok/40 text-ok" : "border-destructive/40 text-destructive"}>{d.passes ? "Passes" : "Fails"}</Badge>
                </div>
                <div className="mt-0.5 text-lg font-semibold tabular-nums leading-tight">{n0(d.gfa)} m²</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{d.floors.length} {d.floors.length === 1 ? "floor" : "floors"} · {n1(d.height)} m · FAR {d.far.toFixed(2)} · {Math.round((d.openArea / r.plotArea) * 100)}% open</div>
              </button>
            );
          })}
        </div>
      </Section>

      <footer className="mt-auto space-y-1.5 px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
        <p>A first-pass study, not a permit check. Zone outlines are a copy of the city's map; the legal map is the one attached to the regulation. Side walls are assumed to have windows, and the plot's road edge is taken as the road boundary.</p>
        <p>Surroundings © OpenStreetMap contributors. <a className="underline underline-offset-2 hover:text-foreground" href="/writeup">Method and limits</a></p>
      </footer>
    </aside>
  );
}
