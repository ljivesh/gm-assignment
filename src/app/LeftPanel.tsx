// Workspace, left: the inputs in brief (still editable) and the designs to choose from.
import { Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Design, Result } from "../core/analyse";
import type { UseType } from "../core/rules";
import { cn } from "@/lib/utils";
import { BuildingInputs, RoadInputs, type PanelEdge } from "./Inputs";
import type { Step } from "./TopBar";
import { SectionTitle, Stat } from "./ui";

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
    <section className="border-b p-4">
      <SectionTitle action={onEdit && (
        <button type="button" onClick={onEdit} className="-my-1 flex h-6 items-center gap-1 rounded-md px-1 type-caption text-muted-foreground hover:bg-accent hover:text-foreground">
          <Pencil className="size-3.5" aria-hidden />Edit
        </button>
      )}>{title}</SectionTitle>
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
          <Stat label="Area" value={r ? `${n0(r.plotArea)} m²` : "–"} />
          <Stat label="Max floor area" value={r?.maxFloorArea ? `${n0(r.maxFloorArea)} m²` : "–"} />
          <Stat label="Frontage" value={r?.frontage ? `${n1(r.frontage)} m` : "None"} />
        </div>
        <p className="mt-2 type-caption text-muted-foreground">{p.blockName ? `Block ${p.blockName}` : "Outside zone ย.9"}{p.blockName && !p.hasSite ? " · surroundings loading or not available" : ""}</p>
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
                className={cn("w-full rounded-lg border p-3 text-left transition-colors", on ? "border-brand bg-brand/5 ring-1 ring-brand" : "hover:bg-accent")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{d.name}</span>
                  <Badge variant="outline" className={d.passes ? "border-ok/50 text-ok-ink" : "border-destructive/50 text-destructive"}>{d.passes ? "Passes" : "Fails"}</Badge>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="type-figure">{n0(d.gfa)} m²</span>
                  <span className="num truncate type-caption text-muted-foreground">{d.headline}</span>
                </div>
                <div className="num mt-1 type-caption text-muted-foreground">{d.floors.length} {d.floors.length === 1 ? "floor" : "floors"} · {n1(d.height)} m · FAR {d.far.toFixed(2)} · {Math.round((d.openArea / r.plotArea) * 100)}% open</div>
              </button>
            );
          })}
        </div>
      </Section>

      <footer className="mt-auto space-y-2 p-4 type-caption text-muted-foreground">
        <p>A first-pass study, not a permit check. Zone outlines are a copy of the city's map; the legal map is the one attached to the regulation. Side walls are assumed to have windows, and the plot's road edge is taken as the road boundary.</p>
        <p>Surroundings © OpenStreetMap contributors. <a className="underline underline-offset-2 hover:text-foreground" href="/writeup">Method and limits</a></p>
      </footer>
    </aside>
  );
}
