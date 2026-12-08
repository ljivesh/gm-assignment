// The guided inputs: a card floating over the map, one step at a time.
import { ArrowLeft, ArrowRight, PenLine } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { UseType } from "../core/rules";
import { BuildingInputs, RoadInputs, type PanelEdge } from "./Inputs";
import { STEPS, type Step } from "./TopBar";

type Props = {
  step: Exclude<Step, "results">;
  drawing: boolean;
  hasPlot: boolean;
  plotArea: number | null;
  blockName: string | null;
  /** Why the plot cannot be used yet, if it cannot. */
  plotProblem: string | null;
  edges: PanelEdge[];
  station: { name: string; dist: number } | null;
  nearStation: boolean;
  stationManual: boolean;
  use: UseType;
  floorHeight: number;
  onDraw: () => void;
  onExample: () => void;
  onWidth: (edge: number, w: number) => void;
  onResetEdge: (edge: number) => void;
  onStation: (v: boolean | null) => void;
  onUse: (u: UseType) => void;
  onFloorHeight: (h: number) => void;
  onStep: (s: Step) => void;
};

const TITLE = { plot: "Draw the plot", road: "Confirm the road", use: "Choose the building" };
const n0 = (v: number) => Math.round(v).toLocaleString("en-US");

export default function StepFlow(p: Props) {
  const i = STEPS.findIndex((s) => s.id === p.step);
  const hasRoad = p.edges.some((e) => e.road);
  let body: ReactNode, blocked: string | null = null;

  if (p.step === "plot") {
    blocked = p.drawing ? "Finish the outline first." : !p.hasPlot ? "Draw a plot or load the example." : p.plotProblem;
    body = (
      <>
        <p className="text-muted-foreground">
          {p.drawing
            ? "Click the map to place each corner. Click the first corner again, or press Enter, to finish. Backspace removes the last corner; Esc cancels."
            : p.hasPlot
              ? "Drag a corner to reshape, click a small dot to add a corner, right-click a corner to remove it."
              : "Trace the land on the map. The tool covers land zoned ย.9, shaded brown."}
        </p>
        {p.hasPlot && !p.drawing && p.plotArea !== null && (
          <div className="flex gap-6 rounded-md bg-muted px-3 py-2">
            <div><div className="text-xs text-muted-foreground">Plot area</div><div className="font-semibold tabular-nums">{n0(p.plotArea)} m²</div></div>
            {p.blockName && <div><div className="text-xs text-muted-foreground">Zone block</div><div className="font-semibold">{p.blockName}</div></div>}
          </div>
        )}
        {!p.drawing && p.plotProblem && <p className="rounded-md border border-brand/30 bg-brand/5 px-3 py-2 text-[13px]">{p.plotProblem}</p>}
        <div className="flex gap-2">
          <Button variant={p.hasPlot && !p.drawing ? "outline" : "default"} size="sm" onClick={p.onDraw}>
            <PenLine />{p.drawing ? "Cancel drawing" : p.hasPlot ? "Draw again" : "Start drawing"}
          </Button>
          {!p.hasPlot && <Button variant="outline" size="sm" onClick={p.onExample}>Use the example plot</Button>}
        </div>
      </>
    );
  } else if (p.step === "road") {
    blocked = hasRoad ? null : "Mark the edge that faces a public road.";
    body = (
      <>
        <p className="text-muted-foreground">
          Setbacks and height are measured from the public road. Road edges are orange: click any edge on the map to mark or unmark it, and correct the width if you know the right-of-way.
        </p>
        <RoadInputs edges={p.edges} station={p.station} nearStation={p.nearStation} stationManual={p.stationManual} onWidth={p.onWidth} onResetEdge={p.onResetEdge} onStation={p.onStation} />
      </>
    );
  } else {
    body = (
      <>
        <p className="text-muted-foreground">The building type sets the open-space share and, for larger hotels, offices and shops, the road width the zone asks for.</p>
        <BuildingInputs use={p.use} floorHeight={p.floorHeight} onUse={p.onUse} onFloorHeight={p.onFloorHeight} />
      </>
    );
  }

  return (
    <div className="absolute left-3 top-3 z-10 w-[min(380px,calc(100%-4.5rem))] rounded-xl border bg-card/95 shadow-lg backdrop-blur">
      <div className="border-b px-4 py-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Step {i + 1} of {STEPS.length}</div>
        <h2 className="text-base font-semibold">{TITLE[p.step]}</h2>
      </div>
      <div className="space-y-3 px-4 py-3">{body}</div>
      <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
        {i > 0 ? <Button variant="ghost" size="sm" onClick={() => p.onStep(STEPS[i - 1].id)}><ArrowLeft />Back</Button> : <span />}
        <div className="flex items-center gap-3">
          {blocked && <span className="max-w-[11rem] text-right text-xs leading-tight text-muted-foreground">{p.step === "plot" && p.plotProblem && !p.drawing ? "Fix the plot to continue." : blocked}</span>}
          <Button size="sm" disabled={!!blocked} onClick={() => p.onStep(STEPS[i + 1].id)}>
            {p.step === "use" ? "Show results" : "Continue"}<ArrowRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
