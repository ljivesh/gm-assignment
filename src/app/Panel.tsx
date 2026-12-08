// The side panel: inputs, the rules that apply, the designs and the checklist.
import { useEffect, useState } from "react";
import type { Design, Floor, Result } from "../core/analyse";
import { USES, type UseType } from "../core/rules";

export type PanelEdge = { index: number; road: boolean; width: number; name: string; estimated: boolean; auto: boolean };
export type Show = { setbacks: boolean; height: boolean; envelope: boolean; design: boolean };

type Props = {
  status: "empty" | "outside" | "partial" | "ready";
  blockName: string | null;
  hasSite: boolean;
  result: Result | null;
  design: Design | null;
  edges: PanelEdge[];
  use: UseType;
  floorHeight: number;
  station: { name: string; dist: number } | null;
  nearStation: boolean;
  stationManual: boolean;
  show: Show;
  drawing: boolean;
  onUse: (u: UseType) => void;
  onFloorHeight: (h: number) => void;
  onWidth: (edge: number, w: number) => void;
  onResetEdge: (edge: number) => void;
  onStation: (v: boolean | null) => void;
  onShow: (s: Show) => void;
  onDesign: (id: string) => void;
  onDraw: () => void;
  onExample: () => void;
};

const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
const n1 = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** A number field that lets the user type freely and commits valid values only. */
function NumberField({ value, min, max, step, onCommit, label }: { value: number; min: number; max: number; step: number; onCommit: (v: number) => void; label: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (t: string) => {
    const v = Number(t);
    if (t.trim() !== "" && Number.isFinite(v) && v >= min && v <= max) onCommit(v);
    else setText(String(value));
  };
  return (
    <input
      className="num" type="number" inputMode="decimal" aria-label={label} value={text} min={min} max={max} step={step}
      onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v) && v >= min && v <= max) onCommit(v); }}
      onBlur={(e) => commit(e.target.value)}
    />
  );
}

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

const ICON: Record<string, string> = { pass: "✓", fail: "✕", info: "i", unchecked: "?" };

export default function Panel(p: Props) {
  const { result, design } = p;
  const [copied, setCopied] = useState(false);
  const roadEdges = p.edges.filter((e) => e.road);
  const copy = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  };

  return (
    <aside className="panel">
      <header className="head">
        <div>
          <h1>Plot study</h1>
          <p>Bangkok · zone ย.9 · Comprehensive Plan 2013</p>
        </div>
        <div className="actions">
          <button className={p.drawing ? "btn primary on" : "btn primary"} onClick={p.onDraw}>{p.drawing ? "Cancel drawing" : "Draw a plot"}</button>
          <button className="btn" onClick={p.onExample}>Example</button>
          <button className="btn" onClick={copy} disabled={p.status === "empty"}>{copied ? "Link copied" : "Copy link"}</button>
        </div>
      </header>

      {p.drawing && <div className="note">Click the map to place each corner. Click the first corner again, or press Enter, to finish. Backspace removes the last corner; Esc cancels.</div>}
      {!p.drawing && p.status === "empty" && <div className="note">Draw your plot on the map, or load the example. The tool covers land zoned ย.9 (shaded brown on the map).</div>}
      {!p.drawing && p.status === "outside" && <div className="note warn"><b>This plot is outside zone ย.9.</b> The tool only covers ย.9 land, shaded brown on the map. Other zones have different limits, so no result is shown rather than a wrong one.</div>}
      {!p.drawing && p.status === "partial" && <div className="note warn"><b>Part of this plot lies outside zone ย.9{p.blockName ? ` (block ${p.blockName})` : ""}.</b> Move the corners inside the shaded area. A plot across two zones is assessed zone by zone, which this tool does not do.</div>}

      {p.status === "ready" && result && (
        <>
          <section>
            <div className="stats">
              <div><span>Plot area</span><b>{n0(result.plotArea)} m²</b></div>
              <div><span>Max floor area</span><b>{n0(result.maxFloorArea)} m²</b></div>
              <div><span>Road frontage</span><b>{result.frontage ? `${n1(result.frontage)} m` : "none"}</b></div>
            </div>
            <p className="meta">Block {p.blockName}{p.hasSite ? "" : " · surroundings not available for this block"}</p>
          </section>

          <section>
            <h2>Building type</h2>
            <div className="seg" role="radiogroup" aria-label="Building type">
              {(Object.keys(USES) as UseType[]).map((u) => (
                <button key={u} role="radio" aria-checked={p.use === u} className={p.use === u ? "on" : ""} onClick={() => p.onUse(u)}>{USES[u].label}</button>
              ))}
            </div>
            <label className="row"><span>Floor-to-floor height</span><span className="field"><NumberField label="Floor-to-floor height" value={p.floorHeight} min={2.4} max={6} step={0.1} onCommit={p.onFloorHeight} /> m</span></label>
          </section>

          <section>
            <h2>Road</h2>
            {roadEdges.length === 0 && <div className="note warn">No road found along this plot. Click the edge of the plot that faces a public road.</div>}
            {roadEdges.map((e) => (
              <div className="road" key={e.index}>
                <div>
                  <b>{e.name || "Road"}</b>
                  <small>{e.auto ? (e.estimated ? "Width estimated from the map. Correct it if you know the right-of-way." : "Width from the map") : "Set by you"}{!e.auto && <> · <button className="link" onClick={() => p.onResetEdge(e.index)}>reset</button></>}</small>
                </div>
                <span className="field"><NumberField label={`Width of ${e.name || "road"}`} value={e.width} min={2} max={100} step={0.5} onCommit={(w) => p.onWidth(e.index, w)} /> m</span>
              </div>
            ))}
            <p className="hint">Click any plot edge on the map to mark or unmark it as facing a road.</p>
            <label className="row check">
              <input type="checkbox" checked={p.nearStation} onChange={(e) => p.onStation(e.target.checked)} />
              <span>Rail station within 500 m{p.station ? <small>{p.station.name}, about {n0(p.station.dist)} m away{p.stationManual && <> · <button className="link" onClick={(ev) => { ev.preventDefault(); p.onStation(null); }}>reset</button></>}</small> : <small>No station data for this block</small>}</span>
            </label>
          </section>

          {result.problems.map((m) => <div className="note warn" key={m}>{m}</div>)}

          {result.rules.length > 0 && (
            <section>
              <h2>Rules that apply</h2>
              <table className="rules">
                <tbody>
                  {result.rules.map((r) => (
                    <tr key={r.id}>
                      <th>{r.label}</th>
                      <td><b>{r.value}</b>{r.detail && <small>{r.detail}</small>}<cite>{r.clause}</cite></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {result.designs.length > 0 && (
            <section>
              <h2>Allowed space</h2>
              <p className="hint">The blue volume is where a {design?.tier === "tall" ? "tall or extra-large building" : "building under 23 m and 10,000 m²"} may stand. Switch a rule off to see what it removes.</p>
              <div className="toggles">
                <label><input type="checkbox" checked={p.show.envelope} onChange={(e) => p.onShow({ ...p.show, envelope: e.target.checked })} /> Show allowed space</label>
                <label><input type="checkbox" checked={p.show.design} onChange={(e) => p.onShow({ ...p.show, design: e.target.checked })} /> Show design</label>
                <label><input type="checkbox" checked={p.show.setbacks} onChange={(e) => p.onShow({ ...p.show, setbacks: e.target.checked })} /> Setbacks</label>
                <label><input type="checkbox" checked={p.show.height} onChange={(e) => p.onShow({ ...p.show, height: e.target.checked })} /> Road height line</label>
              </div>
            </section>
          )}

          {result.designs.length > 0 && (
            <section>
              <h2>Designs that fit</h2>
              <div className="cards">
                {result.designs.map((d) => (
                  <button key={d.id} className={design?.id === d.id ? "card on" : "card"} onClick={() => p.onDesign(d.id)} aria-pressed={design?.id === d.id}>
                    <span className="card-top"><b>{d.name}</b><em className={d.passes ? "ok" : "bad"}>{d.passes ? "Passes" : "Fails"}</em></span>
                    <span className="big">{n0(d.gfa)} m²</span>
                    <span className="sub">{d.floors.length} floors · {n1(d.height)} m · FAR {d.far.toFixed(2)} · {Math.round((d.openArea / result.plotArea) * 100)}% open</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {design && (
            <section>
              <h2>{design.name}</h2>
              <p className="hint">{design.blurb}</p>
              <ul className="checks">
                {design.checks.map((c) => (
                  <li key={c.id} className={c.status}>
                    <i aria-label={c.status}>{ICON[c.status]}</i>
                    <div>
                      <b>{c.label}</b>
                      <span>{c.value} <small>· {c.limit}</small></span>
                      <cite>{c.clause}</cite>
                    </div>
                  </li>
                ))}
              </ul>
              <h3>Floor areas</h3>
              <table className="floors">
                <thead><tr><th>Floors</th><th>Top at</th><th>Each</th><th>Subtotal</th></tr></thead>
                <tbody>
                  {schedule(design.floors).map((r) => (
                    <tr key={r.from}>
                      <td>{r.from === r.to ? r.from : `${r.from} to ${r.to}`}</td>
                      <td>{n1(r.z1)} m</td>
                      <td>{n1(r.area)} m²</td>
                      <td>{n1(Math.round(r.area * (r.to - r.from + 1) * 10) / 10)} m²</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={3}>Total floor area</td><td>{n1(design.gfa)} m²</td></tr></tfoot>
              </table>
            </section>
          )}
        </>
      )}

      <footer>
        <p>A first-pass study, not a permit check. Zone outlines are a copy of the city's map; the legal map is the one attached to the regulation. Side walls are assumed to have windows, and the plot's road edge is taken as the road boundary.</p>
        <p>Rules: Bangkok Comprehensive Plan 2013, BMA Building Control Ordinance 2001, Ministerial Regulation 33. Surroundings © OpenStreetMap contributors. <a href="/writeup">Method and limits</a></p>
      </footer>
    </aside>
  );
}
