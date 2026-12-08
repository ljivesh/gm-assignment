// Workspace, right: the selected design measured against every rule, its floor areas, and the rules themselves.
import { CircleCheck, CircleHelp, CircleX, Info, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Design, Floor, Result } from "../core/analyse";
import { cn } from "@/lib/utils";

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
  pass: <CircleCheck className="size-4 text-ok" aria-label="Pass" />,
  fail: <CircleX className="size-4 text-destructive" aria-label="Fail" />,
  info: <Info className="size-4 text-muted-foreground" aria-label="Note" />,
  unchecked: <CircleHelp className="size-4 text-muted-foreground" aria-label="Not checked" />,
};

export default function Inspector({ result, design, notice, onFix }: {
  result: Result | null; design: Design | null;
  /** Shown when there is nothing to inspect: what is wrong and where to fix it. */
  notice: { text: string; action: string } | null;
  onFix: () => void;
}) {
  const fails = design ? design.checks.filter((c) => c.status === "fail").length : 0;
  const checked = design ? design.checks.filter((c) => c.status === "pass" || c.status === "fail").length : 0;
  return (
    <aside className="flex w-full shrink-0 flex-col overflow-hidden border-l bg-card lg:w-[360px]">
      {notice && (
        <div className="m-4 rounded-lg border border-brand/30 bg-brand/5 p-3.5">
          <div className="flex gap-2.5"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand" /><p>{notice.text}</p></div>
          <Button size="sm" variant="outline" className="mt-3" onClick={onFix}>{notice.action}</Button>
        </div>
      )}
      {!notice && result?.problems.map((m) => (
        <div key={m} className="m-4 mb-0 flex gap-2.5 rounded-lg border border-brand/30 bg-brand/5 p-3.5"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand" /><p>{m}</p></div>
      ))}

      {design && result && (
        <div className="border-b px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-semibold">{design.name}</h2>
            <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", design.passes ? "bg-ok/10 text-ok" : "bg-destructive/10 text-destructive")}>
              {design.passes ? `Passes ${checked} of ${checked} checks` : `Fails ${fails} of ${checked} checks`}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">{design.blurb}</p>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {[
              ["Floor area", `${n0(design.gfa)} m²`],
              ["Floors", `${design.floors.length}`],
              ["Height", `${n1(design.height)} m`],
              ["FAR", design.far.toFixed(2)],
            ].map(([k, v]) => (
              <div key={k}><div className="text-xs text-muted-foreground">{k}</div><div className="font-semibold tabular-nums">{v}</div></div>
            ))}
          </div>
        </div>
      )}

      {result && result.rules.length > 0 && (
        <Tabs defaultValue={design ? "checks" : "rules"} key={design ? "d" : "n"} className="flex min-h-0 flex-1 flex-col gap-0">
          <div className="border-b px-4 py-2">
            <TabsList className="w-full">
              {design && <TabsTrigger value="checks">Checklist</TabsTrigger>}
              {design && <TabsTrigger value="floors">Floor areas</TabsTrigger>}
              <TabsTrigger value="rules">Rules</TabsTrigger>
            </TabsList>
          </div>

          {design && (
            <TabsContent value="checks" className="min-h-0 flex-1 overflow-y-auto">
              <ul className="divide-y">
                {design.checks.map((c) => (
                  <li key={c.id} className="flex gap-3 px-4 py-3">
                    <span className="mt-0.5 shrink-0">{ICON[c.status]}</span>
                    <div className="min-w-0">
                      <div className="font-medium leading-snug">{c.label}</div>
                      <div className="mt-0.5 text-[13px]"><span className="tabular-nums">{c.value}</span> <span className="text-muted-foreground">· {c.limit}</span></div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground/80">{c.clause}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </TabsContent>
          )}

          {design && (
            <TabsContent value="floors" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              <table className="w-full text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-1.5 font-medium">Floors</th><th className="py-1.5 text-right font-medium">Top at</th>
                    <th className="py-1.5 text-right font-medium">Each</th><th className="py-1.5 text-right font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule(design.floors).map((r) => (
                    <tr key={r.from} className="border-b border-border/60">
                      <td className="py-1.5">{r.from === r.to ? r.from : `${r.from} to ${r.to}`}</td>
                      <td className="py-1.5 text-right">{n1(r.z1)} m</td>
                      <td className="py-1.5 text-right">{n1(r.area)} m²</td>
                      <td className="py-1.5 text-right">{n1(Math.round(r.area * (r.to - r.from + 1) * 10) / 10)} m²</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold"><td className="py-2" colSpan={3}>Total floor area</td><td className="py-2 text-right">{n1(design.gfa)} m²</td></tr>
                  <tr className="text-muted-foreground"><td colSpan={3}>Allowed (7 : 1)</td><td className="text-right">{n1(result.maxFloorArea)} m²</td></tr>
                </tfoot>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">Each floor's area is measured from the same outline that is drawn in 3D, to 0.1 m².</p>
            </TabsContent>
          )}

          <TabsContent value="rules" className="min-h-0 flex-1 overflow-y-auto">
            <dl className="divide-y">
              {result.rules.map((r) => (
                <div key={r.id} className="px-4 py-3">
                  <dt className="text-xs text-muted-foreground">{r.label}</dt>
                  <dd>
                    <div className="font-medium">{r.value}</div>
                    {r.detail && <div className="mt-0.5 text-[13px] text-muted-foreground">{r.detail}</div>}
                    <div className="mt-0.5 text-[11px] text-muted-foreground/80">{r.clause}</div>
                  </dd>
                </div>
              ))}
            </dl>
          </TabsContent>
        </Tabs>
      )}
    </aside>
  );
}
