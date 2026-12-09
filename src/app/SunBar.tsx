// The sun study control: time of day, three dates, and play.
import { useEffect } from "react";
import { Pause, Play, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { SUN_DAYS } from "../core/sun";
import { getSun, setSun, SUN_HOURS, useSun } from "./sunStore";
import { FLOAT } from "./ui";

const DAY_SECONDS = 12; // how long a played day takes

const clock = (hour: number) => {
  const m = Math.round(hour * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export default function SunBar({ className }: { className?: string }) {
  const sun = useSun();
  useEffect(() => {
    if (!sun.playing) return;
    let frame = 0, last = performance.now();
    const tick = (now: number) => {
      const span = SUN_HOURS.to - SUN_HOURS.from;
      const next = getSun().hour + ((now - last) / 1000) * (span / DAY_SECONDS);
      last = now;
      setSun({ hour: next > SUN_HOURS.to ? SUN_HOURS.from : next });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [sun.playing]);

  return (
    <div className={cn("flex items-center gap-2 px-2 py-1.5", FLOAT, className)}>
      <Button size="icon" variant="ghost" className="size-7" onClick={() => setSun({ playing: !sun.playing })} title={sun.playing ? "Pause the day" : "Play the day"} aria-label={sun.playing ? "Pause the day" : "Play the day"}>
        {sun.playing ? <Pause /> : <Play />}
      </Button>
      <Sun className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <input
        type="range" min={SUN_HOURS.from} max={SUN_HOURS.to} step={1 / 12} value={sun.hour}
        onChange={(e) => setSun({ hour: Number(e.target.value), playing: false })}
        aria-label="Time of day" aria-valuetext={clock(sun.hour)} className="h-6 w-28 accent-foreground sm:w-44"
      />
      <span className="num w-10 type-body font-medium">{clock(sun.hour)}</span>
      <ToggleGroup type="single" variant="outline" size="sm" value={String(sun.day)} onValueChange={(v) => { if (v) setSun({ day: Number(v) }); }} aria-label="Date">
        {SUN_DAYS.map((d) => <ToggleGroupItem key={d.id} value={String(d.day)} className="h-7 px-2 type-caption">{d.label}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}
