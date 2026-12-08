// The bar across the top: title, the four steps, and the study-level actions.
import { Check, Link2, MapPinned } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type Step = "plot" | "road" | "use" | "results";
export const STEPS: { id: Step; label: string }[] = [
  { id: "plot", label: "Plot" },
  { id: "road", label: "Road" },
  { id: "use", label: "Building" },
  { id: "results", label: "Results" },
];

export default function TopBar(p: { step: Step; reach: number; canCopy: boolean; onStep: (s: Step) => void; onExample: () => void }) {
  const [copied, setCopied] = useState(false);
  const at = STEPS.findIndex((s) => s.id === p.step);
  const copy = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  };
  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b bg-card px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"><MapPinned className="size-4" /></span>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-[15px] font-semibold">Plot study</h1>
          <p className="truncate text-xs text-muted-foreground">Bangkok · zone ย.9 · Comprehensive Plan 2013</p>
        </div>
      </div>

      <nav aria-label="Steps" className="mx-auto flex items-center gap-1">
        <span className="text-xs text-muted-foreground md:hidden">Step {at + 1} of {STEPS.length}</span>
        {STEPS.map((s, i) => {
          const done = i < at, current = i === at, open = i <= p.reach;
          return (
            <div key={s.id} className="hidden items-center gap-1 md:flex">
              {i > 0 && <span className={cn("h-px w-6", i <= at ? "bg-primary" : "bg-border")} />}
              <button
                disabled={!open} onClick={() => p.onStep(s.id)} aria-current={current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[13px] transition-colors",
                  current ? "bg-primary text-primary-foreground" : open ? "hover:bg-accent" : "cursor-not-allowed text-muted-foreground/60",
                )}
              >
                <span className={cn(
                  "grid size-5 place-items-center rounded-full text-[11px] font-semibold",
                  current ? "bg-primary-foreground text-primary" : done ? "bg-ok text-white" : "border",
                )}>
                  {done ? <Check className="size-3" /> : i + 1}
                </span>
                {s.label}
              </button>
            </div>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="sm" onClick={p.onExample}>Example</Button>
        <Button variant="outline" size="sm" onClick={copy} disabled={!p.canCopy}><Link2 />{copied ? "Copied" : "Copy link"}</Button>
        <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex"><a href="/writeup">Method</a></Button>
      </div>
    </header>
  );
}
