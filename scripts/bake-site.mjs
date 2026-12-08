// Bakes the real surroundings of each ย.9 block into static files, so the app never depends on a live map server.
// Source: OpenStreetMap via the Overpass API. Usage: node scripts/bake-site.mjs [blockIndex ...]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const MARGIN_M = 220; // context kept around each block
const STATION_MARGIN_M = 650;
const root = new URL("../", import.meta.url);
const zones = JSON.parse(readFileSync(new URL("data/zones/y9-2556.geojson", root), "utf8"));
const outDir = new URL("public/data/site/", root);
mkdirSync(outDir, { recursive: true });

const K = Math.PI / 180, R = 6378137;
const rings = (g) => (g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]));

const SKIP_HIGHWAY = new Set(["footway", "path", "steps", "cycleway", "corridor", "elevator", "proposed", "construction", "bridleway", "platform", "pedestrian", "bus_stop", "rest_area", "services"]);
const CLASS_WIDTH = { motorway: 30, motorway_link: 12, trunk: 30, trunk_link: 12, primary: 24, primary_link: 12, secondary: 16, secondary_link: 10, tertiary: 12, tertiary_link: 8, unclassified: 8, residential: 6, living_street: 5, service: 4, road: 6 };

const num = (v) => {
  if (v == null) return null;
  const m = String(v).replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
};
function roadWidth(t) {
  const w = num(t.width);
  if (w && w >= 2 && w <= 80) return [Math.round(w * 10) / 10, 0];
  const lanes = num(t.lanes);
  if (lanes && lanes >= 1 && lanes <= 12) return [Math.round((lanes * 3.25 + 3) * 10) / 10, 1];
  return [CLASS_WIDTH[t.highway] ?? 6, 1];
}
function buildingHeight(t, area) {
  const h = num(t.height);
  if (h && h > 1 && h < 400) return [Math.round(h * 10) / 10, 0];
  const lv = num(t["building:levels"]);
  if (lv && lv >= 1 && lv < 120) return [Math.round(lv * 3.2 * 10) / 10, 0];
  return [area < 60 ? 6 : area < 250 ? 9 : area < 800 ? 12 : 15, 1];
}

async function overpass(query) {
  let lastErr;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 20000)); // the public servers rate-limit
    const ep = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const res = await fetch(ep, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "site-bake/0.1" }, signal: AbortSignal.timeout(150000) });
      const text = await res.text();
      const json = JSON.parse(text);
      if (!Array.isArray(json.elements)) throw new Error("no elements");
      return json.elements;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

const index = [];
const only = process.argv.slice(2).map(Number);
for (let i = 0; i < zones.features.length; i++) {
  const f = zones.features[i];
  const id = `y9-${i}`;
  const rs = rings(f.geometry);
  const all = rs.flat();
  const lon0 = Math.min(...all.map((c) => c[0])), lon1 = Math.max(...all.map((c) => c[0]));
  const lat0 = Math.min(...all.map((c) => c[1])), lat1 = Math.max(...all.map((c) => c[1]));
  const origin = [+((lon0 + lon1) / 2).toFixed(6), +((lat0 + lat1) / 2).toFixed(6)];
  const cos0 = Math.cos(origin[1] * K);
  const toXY = (lon, lat) => [(lon - origin[0]) * K * R * cos0, (lat - origin[1]) * K * R];
  index.push({ id, subzone: f.properties.subzone, areaKm2: f.properties.areaKm2, origin, bbox: [lon0, lat0, lon1, lat1] });
  if (only.length && !only.includes(i)) continue;
  const file = new URL(`${id}.json`, outDir);
  if (!only.length && existsSync(file)) continue;

  const dLat = MARGIN_M / 110574, dLon = MARGIN_M / (111320 * cos0);
  const bb = `${lat0 - dLat},${lon0 - dLon},${lat1 + dLat},${lon1 + dLon}`;
  const sLat = STATION_MARGIN_M / 110574, sLon = STATION_MARGIN_M / (111320 * cos0);
  const sb = `${lat0 - sLat},${lon0 - sLon},${lat1 + sLat},${lon1 + sLon}`;
  await new Promise((r) => setTimeout(r, 5000));
  let els;
  try { els = await overpass(`[out:json][timeout:120];(way["building"](${bb});relation["building"](${bb});way["highway"](${bb}););out tags geom;(nwr["railway"="station"](${sb});nwr["public_transport"="station"]["station"](${sb}););out tags center;`); } catch (e) { console.error(id, "failed:", String(e).slice(0, 80)); continue; }

  const q = (v) => Math.round(v * 10); // decimetres
  const buildings = [], roads = [], stations = [], seenStation = new Set();
  for (const e of els) {
    const t = e.tags || {};
    if (t.railway === "station" || (t.public_transport === "station" && t.station)) {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      const name = t["name:en"] || t.name || "Station";
      if (lat == null || seenStation.has(name)) continue;
      seenStation.add(name);
      const [x, y] = toXY(lon, lat);
      stations.push({ x: Math.round(x), y: Math.round(y), n: name });
      continue;
    }
    let g = e.geometry;
    if (!g && e.members) g = e.members.find((m) => m.role === "outer" && m.geometry)?.geometry;
    if (!g || g.length < 2) continue;
    const pts = g.map((p) => toXY(p.lon, p.lat));
    if (t.building && t.building !== "no") {
      if (pts.length < 4) continue;
      let a = 0;
      for (let k = 0; k < pts.length - 1; k++) a += pts[k][0] * pts[k + 1][1] - pts[k + 1][0] * pts[k][1];
      a = Math.abs(a) / 2;
      if (a < 6) continue;
      const [h, guessed] = buildingHeight(t, a);
      buildings.push({ p: pts.slice(0, -1).flatMap(([x, y]) => [q(x), q(y)]), h, g: guessed });
    } else if (t.highway && !SKIP_HIGHWAY.has(t.highway) && t.area !== "yes") {
      const [w, est] = roadWidth(t);
      const elevated = t.bridge && t.bridge !== "no" ? 1 : 0;
      const tunnel = t.tunnel && t.tunnel !== "no" ? 1 : 0;
      if (tunnel) continue;
      roads.push({ p: pts.flatMap(([x, y]) => [q(x), q(y)]), w, e: est, k: t.highway, n: t["name:en"] || t.name || "", b: elevated });
    }
  }
  const zone = rs.map((r) => r.flatMap(([lon, lat]) => toXY(lon, lat).map(q)));
  writeFileSync(file, JSON.stringify({ id, subzone: f.properties.subzone, origin, unit: 0.1, zone, buildings, roads, stations, source: "© OpenStreetMap contributors (ODbL), via Overpass", baked: new Date().toISOString().slice(0, 10) }));
  console.log(id, f.properties.subzone, "buildings", buildings.length, "roads", roads.length, "stations", stations.length);
}
writeFileSync(new URL("index.json", outDir), JSON.stringify(index));

// The zone outlines the map shades, with the same ids.
const slim = { type: "FeatureCollection", features: zones.features.map((f, i) => ({ type: "Feature", properties: { id: `y9-${i}`, subzone: f.properties.subzone }, geometry: f.geometry })) };
writeFileSync(new URL("public/data/y9-zones.geojson", root), JSON.stringify(slim));
console.log("index and zones written");
