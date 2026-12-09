// Workspace, left: the building type, the designs to choose from, and the inputs folded into a short summary.
import { useState } from "react";
import { ChevronUp, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Design, Result } from "../core/analyse";
import type { UseType } from "../core/rules";
import { cn } from "@/lib/utils";
import { FloorHeight, RoadInputs, TypeButtons, type PanelEdge } from "./Inputs";
import type { Step } from "./TopBar";
import { SectionTitle, Stat, TextButton } from "./ui";

type Props = {
  result: Result | null;
  design: Design | null;
  blockName: string | null;
  hasSite: boolean;
  edges: PanelEdge[];
  through: string[];
  station: { name: string; dist: number } | null;
  nearStation: boolean;
  /** Share of the ground within 500 m mapped as green, or null without data. */
  green: number | null;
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

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-b p-4">
      <SectionTitle action={action}>{title}</SectionTitle>
      {children}
    </section>
  );
}

export default function LeftPanel(p: Props) {
  const r = p.result;
  const [editing, setEditing] = useState(false);
  const roads = p.edges.filter((e) => e.road);
  return (
    <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-r bg-card lg:w-[320px]">
      <Section title="Building type">
        <TypeButtons use={p.use} onUse={p.onUse} />
      </Section>

      {r?.ceiling && (
        <Section title="Most you can build">
          <div className="type-figure whitespace-nowrap">{n0(r.ceiling.best)} m²</div>
          <div className="num type-caption text-muted-foreground">{Math.round((r.ceiling.best / r.ceiling.allowed) * 100)}% of the {n0(r.ceiling.allowed)} m² the zone's floor area ratio allows</div>
          {r.ceiling.kind === "far"
            ? <p className="mt-2 type-caption">Nothing holds it back: the largest design uses the floor area the zone allows.</p>
            : <p className="mt-2 type-caption"><span className="text-muted-foreground">Held back by · </span>{r.ceiling.reason}</p>}
          {r.ceiling.unlock && <p className="mt-1 type-caption text-muted-foreground">{r.ceiling.unlock}</p>}
        </Section>
      )}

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

      <Section title="Plot and road" action={
        <button type="button" onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="-my-1 flex h-6 items-center gap-1 rounded-md px-1 type-caption text-muted-foreground hover:bg-accent hover:text-foreground">
          {editing ? <><ChevronUp className="size-3.5" aria-hidden />Done</> : <><Pencil className="size-3.5" aria-hidden />Edit</>}
        </button>
      }>
        {!editing && (p.through.length > 0 || roads.some((e) => e.unmapped)) && (
          <p className="mb-2 type-caption text-brand-ink">
            {p.through.length > 0 ? `A mapped road (${p.through.join(", ")}) runs through this plot. ` : ""}
            {roads.some((e) => e.unmapped) ? "A road edge was marked where no public road is mapped. " : ""}
            <TextButton onClick={() => setEditing(true)}>Check the inputs</TextButton>
          </p>
        )}
        {!editing && (
          <dl className="num space-y-1">
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Plot</dt><dd className="truncate text-right">{r && r.plotArea > 0 ? `${n0(r.plotArea)} m²` : "–"}{p.blockName ? ` · block ${p.blockName}` : " · outside zone ย.9"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Road</dt><dd className="truncate text-right">{roads.length ? `${roads[0].name || "Road"}, ${roads[0].width} m${roads.length > 1 ? ` + ${roads.length - 1} more` : ""}` : "None marked"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Floors</dt><dd className="text-right">{p.floorHeight} m{p.nearStation ? " · station within 500 m" : ""}</dd></div>
            {p.green != null && (
              <div className="flex justify-between gap-3" title="Parks, gardens and grass as mapped in OpenStreetMap. Street trees and private gardens are mostly missing, so the real figure is likely higher.">
                <dt className="text-muted-foreground">Green nearby</dt><dd className="text-right">{p.green < 0.005 ? "under 1%" : `about ${Math.round(p.green * 100)}%`} within 500 m</dd>
              </div>
            )}
          </dl>
        )}
        {editing && (
          <div className="space-y-4">
            <div>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Area" value={r && r.plotArea > 0 ? `${n0(r.plotArea)} m²` : "–"} />
                <Stat label="Max floor area" value={r?.maxFloorArea ? `${n0(r.maxFloorArea)} m²` : "–"} />
                <Stat label="Frontage" value={r?.frontage ? `${n1(r.frontage)} m` : "None"} />
              </div>
              <p className="mt-2 type-caption text-muted-foreground">
                {p.blockName ? `Block ${p.blockName}` : "Outside zone ย.9"}{p.blockName && !p.hasSite ? " · surroundings loading or not available" : ""} · <TextButton onClick={() => p.onStep("plot")}>redraw the plot</TextButton>
              </p>
            </div>
            <RoadInputs through={p.through} edges={p.edges} station={p.station} nearStation={p.nearStation} stationManual={p.stationManual} onWidth={p.onWidth} onResetEdge={p.onResetEdge} onStation={p.onStation} />
            <FloorHeight floorHeight={p.floorHeight} onFloorHeight={p.onFloorHeight} />
          </div>
        )}
      </Section>

      <footer className="mt-auto p-4 type-caption text-muted-foreground">
        A first-pass study, not a permit check. Surroundings © OpenStreetMap contributors. <a className="underline underline-offset-2 hover:text-foreground" href="/method/index.html">Method and limits</a>
      </footer>
    </aside>
  );
}
