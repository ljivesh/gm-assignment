// The few shared pieces every panel is built from. Sizes, colours and spacing follow DESIGN.md.
import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Anything that floats over the map or the 3D view. */
export const FLOAT = "rounded-lg border bg-card shadow-float";

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="type-label text-muted-foreground">{children}</h2>
      {action}
    </div>
  );
}

/** A labelled figure. */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="type-caption text-muted-foreground">{label}</div>
      <div className="num truncate font-semibold">{value}</div>
    </div>
  );
}

/** Something the user has to act on or know before the result can be trusted. */
export function Notice({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("rounded-md border border-brand/40 bg-brand/5 p-3", className)}>
      <div className="flex gap-2">
        <TriangleAlert className="mt-px size-4 shrink-0 text-brand-ink" aria-hidden />
        <div className="min-w-0">{children}</div>
      </div>
      {action && <div className="mt-3 pl-6">{action}</div>}
    </div>
  );
}

/** A plain text button inside running text ("reset", "Edit"). */
export function TextButton({ children, onClick }: { children: ReactNode; onClick: (e: React.MouseEvent) => void }) {
  return <button type="button" onClick={onClick} className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground">{children}</button>;
}
