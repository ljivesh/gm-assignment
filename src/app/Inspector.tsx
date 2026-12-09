// Workspace, right: the selected design measured against every rule, its floor areas, and the rules themselves.
import { CircleCheck, CircleHelp, CircleX, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Design, Floor, Result } from "../core/analyse";
import { cn } from "@/lib/utils";
import { Notice, Stat } from "./ui";

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
const n1 = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Consecutive floors with the same plate collapse into one row. */
function schedule(floors: Floor[]) {
  const rows: { from: number; to: number; area: number; z1: number }[] = [];
  for (const f of floors) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.area - f.area) < 0.005) { last.to = f.level; last.z1 = f.z1; }
    else rows.push({ from: f.level, to: f.level, area: f.area, z1: f.z1 });
  }
  return rows;
}

const ICON = {
  pass: <CircleCheck className="size-4 text-ok-ink" aria-label="Pass" />,
  fail: <CircleX className="size-4 text-destructive" aria-label="Fail" />,
  info: <Info className="size-4 text-muted-foreground" aria-label="Note" />,
  unchecked: <CircleHelp className="size-4 text-muted-foreground" aria-label="Not checked" />,
};

export default function Inspector({ result, design, notice, onFix, onDesign }: {
  result: Result | null; design: Design | null;
  onDesign: (id: string) => void;
  /** Shown when there is nothing to inspect: what is wrong and where to fix it. */
  notice: { text: string; action: string } | null;
  onFix: () => void;
}) {
  const fails = design ? design.checks.filter((c) => c.status === "fail").length : 0;
  const checked = design ? design.checks.filter((c) => c.status === "pass" || c.status === "fail").length : 0;
  return (
    <aside className="flex w-full shrink-0 flex-col overflow-hidden border-l bg-card lg:w-[360px]">
      {notice && (
        <Notice className="m-4" action={<Button size="sm" variant="outline" onClick={onFix}>{notice.action}</Button>}>{notice.text}</Notice>
      )}
      {!notice && result?.problems.map((m) => (
        <Notice key={m} className="m-4 mb-0">{m}</Notice>
      ))}

      {design && result && (
        <div className="border-b p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="type-title">{design.name}</h2>
            <span className={cn("num shrink-0 rounded-full px-2 py-0.5 type-caption font-medium", design.passes ? "bg-ok/10 text-ok-ink" : "bg-destructive/10 text-destructive")}>
              {design.passes ? `Passes ${checked} of ${checked} checks` : `Fails ${fails} of ${checked} checks`}
            </span>
          </div>
          <p className="mt-1 text-muted-foreground">{design.blurb}</p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[
              ["Floor area", `${n0(design.gfa)} m²`],
              ["Floors", `${design.floors.length}`],
              ["Height", `${n1(design.height)} m`],
              ["FAR", design.far.toFixed(2)],
            ].map(([k, v]) => (
              <Stat key={k} label={k} value={v} />
            ))}
          </div>
          <p className="num mt-3 type-caption text-muted-foreground">Estimated yield: <span className="font-medium text-foreground">{design.headline}</span></p>
        </div>
      )}

      {result && result.rules.length > 0 && (
        <Tabs defaultValue={design ? "checks" : "rules"} key={design ? "d" : "n"} className="flex min-h-0 flex-1 flex-col gap-0">
          <div className="border-b px-4 py-2">
            <TabsList className="w-full">
              {design && <TabsTrigger value="checks">Checklist</TabsTrigger>}
              {design && <TabsTrigger value="floors">Areas</TabsTrigger>}
              {design && result.designs.length > 1 && <TabsTrigger value="compare">Compare</TabsTrigger>}
              <TabsTrigger value="rules">Rules</TabsTrigger>
            </TabsList>
          </div>

          {design && (
            <TabsContent value="checks" className="min-h-0 flex-1 overflow-y-auto">
              <ul className="divide-y">
                {design.checks.map((c) => (
                  <li key={c.id} className="flex gap-3 px-4 py-3">
                    <span className="mt-px shrink-0">{ICON[c.status]}</span>
                    <div className="min-w-0">
                      <div className="font-medium">{c.label}</div>
                      <div className="num mt-1">{c.value} <span className="text-muted-foreground">· {c.limit}</span></div>
                      <div className="mt-1 type-caption text-muted-foreground">{c.clause}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </TabsContent>
          )}

          {design && (
            <TabsContent value="floors" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              <table className="num w-full">
                <thead>
                  <tr className="border-b text-left type-caption text-muted-foreground">
                    <th className="py-2 font-medium">Floors</th><th className="py-2 text-right font-medium">Top at</th>
                    <th className="py-2 text-right font-medium">Each</th><th className="py-2 text-right font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule(design.floors).map((r) => (
                    <tr key={r.from} className="border-b">
                      <td className="py-2">{r.from === r.to ? r.from : `${r.from} to ${r.to}`}</td>
                      <td className="py-2 text-right">{n1(r.z1)} m</td>
                      <td className="py-2 text-right">{n1(r.area)} m²</td>
                      <td className="py-2 text-right">{n1(Math.round(r.area * (r.to - r.from + 1) * 10) / 10)} m²</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold"><td className="py-2" colSpan={3}>Total floor area</td><td className="py-2 text-right">{n1(design.gfa)} m²</td></tr>
                  <tr className="text-muted-foreground"><td colSpan={3}>Allowed (7 : 1)</td><td className="text-right">{n1(result.maxFloorArea)} m²</td></tr>
                </tfoot>
              </table>
              <p className="mt-3 type-caption text-muted-foreground">Each floor's area is measured from the same outline that is drawn in 3D, to 0.1 m².</p>
              <div className="mt-4 rounded-md bg-muted p-3">
                <div className="flex items-center justify-between">
                  <span className="type-label text-muted-foreground">Estimates</span>
                  <span className="type-caption text-muted-foreground">from assumptions, not rules</span>
                </div>
                <dl className="num mt-2 space-y-1">
                  {design.programme.map((f) => (
                    <div key={f.label} className="flex items-baseline justify-between gap-3">
                      <dt>{f.label}</dt>
                      <dd className="text-right"><span className="font-semibold">{f.value}</span> <span className="type-caption text-muted-foreground">{f.note}</span></dd>
                    </div>
                  ))}
                </dl>
              </div>
            </TabsContent>
          )}

          {design && result.designs.length > 1 && (
            <TabsContent value="compare" className="min-h-0 flex-1 overflow-auto px-2 py-3">
              <Compare result={result} current={design.id} onDesign={onDesign} />
            </TabsContent>
          )}

          <TabsContent value="rules" className="min-h-0 flex-1 overflow-y-auto">
            <dl className="divide-y">
              {result.rules.map((r) => (
                <div key={r.id} className="px-4 py-3">
                  <dt className="type-caption text-muted-foreground">{r.label}</dt>
                  <dd>
                    <div className="mt-1 font-medium">{r.value}</div>
                    {r.detail && <div className="mt-1 text-muted-foreground">{r.detail}</div>}
                    <div className="mt-1 type-caption text-muted-foreground">{r.clause}</div>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="border-t px-4 py-3">
              <h3 className="type-label text-muted-foreground">Assumptions, not rules</h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
                {result.assumptions.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </aside>
  );
}

/** The designs side by side: the same figures the cards and checklists show, one column each. */
function Compare({ result, current, onDesign }: { result: Result; current: string; onDesign: (id: string) => void }) {
  const ds = result.designs;
  const checked = (d: Design) => d.checks.filter((c) => c.status === "pass" || c.status === "fail");
  const rows: { label: string; unit?: string; cell: (d: Design) => string; best?: (d: Design) => number }[] = [
    { label: "Floor area", unit: "m²", cell: (d) => n0(d.gfa), best: (d) => d.gfa },
    { label: "Of allowed", cell: (d) => `${Math.round((d.gfa / result.maxFloorArea) * 100)}%` },
    { label: "FAR", cell: (d) => d.far.toFixed(2) },
    { label: "Floors", cell: (d) => String(d.floors.length) },
    { label: "Height", unit: "m", cell: (d) => n1(d.height) },
    { label: "Open ground", cell: (d) => `${Math.round((d.openArea / result.plotArea) * 100)}%`, best: (d) => d.openArea },
    { label: ds[0].use === "condo" ? "Units, about" : ds[0].use === "hotel" ? "Rooms, about" : "Lettable", unit: ds[0].use === "condo" || ds[0].use === "hotel" ? undefined : "m²", cell: (d) => d.headline.match(/[\d,]+/)?.[0] ?? "–" },
    { label: "Checks", cell: (d) => `${checked(d).filter((c) => c.status === "pass").length} of ${checked(d).length}` },
  ];
  return (
    <>
      <table className="num w-full border-separate border-spacing-0 type-caption">
        <thead>
          <tr>
            <th />
            {ds.map((d) => (
              <th key={d.id} scope="col" className={cn("rounded-t-md p-0 align-bottom font-medium", d.id === current && "bg-brand/5")}>
                <button type="button" onClick={() => onDesign(d.id)} aria-pressed={d.id === current} className={cn("w-full px-1.5 py-2 text-right leading-tight hover:text-foreground", d.id === current ? "text-brand-ink" : "text-muted-foreground")}>
                  {d.name}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const top = r.best ? Math.max(...ds.map(r.best)) : null;
            return (
              <tr key={r.label}>
                <th scope="row" className="border-t py-2 pl-2 pr-1 text-left font-normal text-muted-foreground">{r.label}{r.unit && <span className="block">{r.unit}</span>}</th>
                {ds.map((d) => (
                  <td key={d.id} className={cn("border-t px-1.5 py-2 text-right align-top", d.id === current && "bg-brand/5", top !== null && r.best!(d) === top && "font-semibold")}>
                    {r.cell(d)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 px-2 type-caption text-muted-foreground">Bold marks the most floor area and the most open ground. Click a name to see that design. Units, rooms and lettable area are estimates.</p>
    </>
  );
}
