import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/** A number field that lets the user type freely and commits valid values only. */
export default function NumberField({ value, min, max, step, onCommit, label, unit = "m" }: {
  value: number; min: number; max: number; step: number; onCommit: (v: number) => void; label: string; unit?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const valid = (t: string) => { const v = Number(t); return t.trim() !== "" && Number.isFinite(v) && v >= min && v <= max; };
  return (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
      <Input
        className="h-8 w-[4.5rem] px-2 text-right tabular-nums text-foreground" type="number" inputMode="decimal" aria-label={label}
        aria-invalid={!valid(text)} title={`${min} to ${max} ${unit}`}
        value={text} min={min} max={max} step={step}
        onChange={(e) => { setText(e.target.value); if (valid(e.target.value)) onCommit(Number(e.target.value)); }}
        onBlur={(e) => { if (!valid(e.target.value)) setText(String(value)); }}
      />
      {unit}
    </span>
  );
}
