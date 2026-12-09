// Bakes the real surroundings of each ย.9 block into static files, so the app never depends on a live map server.
// Source: OpenStreetMap via the Overpass API. Usage: node scripts/bake-site.mjs [blockIndex ...]
// With --paved it fetches only mapped car parks, marketplaces, construction or cleared sites, and orchards, and adds them the same way.
// With --street it fetches only traffic signals and pedestrian crossings, and adds them the same way.
// With --green it fetches only parks, gardens, grass, water, pitches and trees, and adds them to the files already baked.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const MARGIN_M = 220; // context kept around each block
const STATION_MARGIN_M = 650;
const GREEN_MARGIN_M = 520; // a 500 m circle round any plot in the block stays inside this
// 0 open green, 1 water, 2 sports pitch, 3 green that usually carries trees
const GREEN_KIND = { grass: 0, meadow: 0, recreation_ground: 0, village_green: 0, playground: 0, scrub: 0, grassland: 0, water: 1, pitch: 2, park: 3, garden: 3, forest: 3, wood: 3 };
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
  for (let attempt = 0; attempt < 24; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 10000)); // the public servers rate-limit
    // Mostly the first server, which has been the reliable one; every fourth try goes to one of the others.
    const ep = attempt % 4 === 3 ? ENDPOINTS[1 + (((attempt - 3) / 4) % (ENDPOINTS.length - 1))] : ENDPOINTS[0];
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
const greenMode = process.argv.includes("--green");
const streetMode = process.argv.includes("--street");
const pavedMode = process.argv.includes("--paved");

async function bakePaved(id, file, toXY, lat0, lon0, lat1, lon1, cos0) {
  if (!existsSync(file)) return console.error(id, "has no baked file; run the full bake first");
  const site = JSON.parse(readFileSync(file, "utf8"));
  if (!only.length && site.pavedV === 3) return;
  const dLat = MARGIN_M / 110574, dLon = MARGIN_M / (111320 * cos0);
  const bb = `${lat0 - dLat},${lon0 - dLon},${lat1 + dLat},${lon1 + dLon}`;
  await new Promise((r) => setTimeout(r, 4000));
  let els;
  try { els = await overpass(`[out:json][timeout:90];(way["amenity"~"^(parking|marketplace)$"](${bb});relation["amenity"~"^(parking|marketplace)$"](${bb});way["landuse"~"^(construction|brownfield|orchard|residential|commercial|retail|industrial|institutional|education|religious)$"](${bb});relation["landuse"~"^(construction|brownfield|orchard|residential|commercial|retail|industrial|institutional|education|religious)$"](${bb});way["amenity"~"^(school|university|college|hospital|community_centre|place_of_worship)$"][!"building"](${bb});relation["amenity"~"^(school|university|college|hospital|community_centre|place_of_worship)$"][!"building"](${bb}););out tags geom;`); } catch (e) { return console.error(id, "paved failed:", String(e).slice(0, 80)); }
  const q = (v) => Math.round(v * 10);
  // 0 car park, 1 market, 2 construction or cleared site, 3 orchard; then land use, which says who uses the ground, not what covers it: 4 homes, 5 business, 6 civic.
  const kindOf = (t) => t.amenity === "marketplace" ? 1 : t.amenity === "parking" ? 0 : t.landuse === "orchard" ? 3 : t.landuse === "construction" || t.landuse === "brownfield" ? 2
    : t.landuse === "residential" ? 4 : ["commercial", "retail", "industrial"].includes(t.landuse) ? 5 : 6;
  const paved = [];
  for (const e of els) {
    const t = e.tags || {};
    // Only open ground: car parks inside or under a building are part of that building.
    if (t.building || (t.parking && !["surface", "street_side", "lane"].includes(t.parking))) continue;
    const ringsOf = e.geometry ? [e.geometry] : (e.members || []).filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry);
    for (const g of ringsOf) {
      if (g.length < 4 || g[0].lat !== g[g.length - 1].lat || g[0].lon !== g[g.length - 1].lon) continue;
      const pts = g.map((p) => toXY(p.lon, p.lat));
      let a = 0;
      for (let k = 0; k < pts.length - 1; k++) a += pts[k][0] * pts[k + 1][1] - pts[k + 1][0] * pts[k][1];
      if (Math.abs(a) / 2 < 20) continue;
      paved.push({ p: pts.slice(0, -1).flatMap(([x, y]) => [q(x), q(y)]), k: kindOf(t) });
    }
  }
  writeFileSync(file, JSON.stringify({ ...site, paved, pavedV: 3 }));
  console.log(id, "car parks", paved.filter((p) => p.k === 0).length, "markets", paved.filter((p) => p.k === 1).length, "works", paved.filter((p) => p.k === 2).length, "orchards", paved.filter((p) => p.k === 3).length, "land use", paved.filter((p) => p.k > 3).length);
}

async function bakeStreet(id, file, toXY, lat0, lon0, lat1, lon1, cos0) {
  if (!existsSync(file)) return console.error(id, "has no baked file; run the full bake first");
  const site = JSON.parse(readFileSync(file, "utf8"));
  if (!only.length && site.signals) return;
  const dLat = MARGIN_M / 110574, dLon = MARGIN_M / (111320 * cos0);
  const bb = `${lat0 - dLat},${lon0 - dLon},${lat1 + dLat},${lon1 + dLon}`;
  await new Promise((r) => setTimeout(r, 4000));
  let els;
  try { els = await overpass(`[out:json][timeout:90];node["highway"~"^(traffic_signals|crossing)$"](${bb});out;`); } catch (e) { return console.error(id, "street failed:", String(e).slice(0, 80)); }
  const signals = [], crossings = [];
  for (const e of els) {
    const t = e.tags || {};
    if (e.lat == null || t.crossing === "no") continue;
    (t.highway === "traffic_signals" ? signals : crossings).push(...toXY(e.lon, e.lat).map((v) => Math.round(v * 10)));
  }
  writeFileSync(file, JSON.stringify({ ...site, signals, crossings }));
  console.log(id, "signals", signals.length / 2, "crossings", crossings.length / 2);
}
const only = process.argv.slice(2).filter((a) => !a.startsWith("--")).map(Number);

async function bakeGreen(id, file, toXY, lat0, lon0, lat1, lon1, cos0) {
  if (!existsSync(file)) return console.error(id, "has no baked file; run the full bake first");
  const site = JSON.parse(readFileSync(file, "utf8"));
  if (!only.length && site.green) return;
  const dLat = GREEN_MARGIN_M / 110574, dLon = GREEN_MARGIN_M / (111320 * cos0);
  const bb = `${lat0 - dLat},${lon0 - dLon},${lat1 + dLat},${lon1 + dLon}`;
  await new Promise((r) => setTimeout(r, 5000));
  let els;
  try {
    els = await overpass(`[out:json][timeout:120];(way["leisure"~"^(park|garden|playground|pitch)$"](${bb});relation["leisure"~"^(park|garden)$"](${bb});way["landuse"~"^(grass|forest|meadow|recreation_ground|village_green)$"](${bb});relation["landuse"~"^(grass|forest|meadow|recreation_ground)$"](${bb});way["natural"~"^(wood|scrub|grassland|water|tree_row)$"](${bb});relation["natural"~"^(wood|water)$"](${bb});node["natural"="tree"](${bb}););out tags geom;`);
  } catch (e) { return console.error(id, "green failed:", String(e).slice(0, 80)); }
  const q = (v) => Math.round(v * 10);
  const green = [], trees = [];
  const closed = (g) => g && g.length >= 4 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
  for (const e of els) {
    const t = e.tags || {};
    if (e.type === "node") { if (t.natural === "tree") trees.push(...toXY(e.lon, e.lat).map(q)); continue; }
    if (t.natural === "tree_row" && e.geometry) {
      const pts = e.geometry.map((p) => toXY(p.lon, p.lat));
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 8));
        for (let j = 0; j < n; j++) trees.push(q(ax + ((bx - ax) * j) / n), q(ay + ((by - ay) * j) / n));
      }
      continue;
    }
    const kind = GREEN_KIND[t.leisure] ?? GREEN_KIND[t.landuse] ?? GREEN_KIND[t.natural];
    if (kind == null) continue;
    const ringsOf = e.geometry ? [e.geometry] : (e.members || []).filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry);
    for (const g of ringsOf) {
      if (!closed(g)) continue;
      const pts = g.map((p) => toXY(p.lon, p.lat));
      let a = 0;
      for (let k = 0; k < pts.length - 1; k++) a += pts[k][0] * pts[k + 1][1] - pts[k + 1][0] * pts[k][1];
      if (Math.abs(a) / 2 < 20) continue;
      green.push({ p: pts.slice(0, -1).flatMap(([x, y]) => [q(x), q(y)]), k: kind });
    }
  }
  writeFileSync(file, JSON.stringify({ ...site, green, trees, greenBaked: new Date().toISOString().slice(0, 10) }));
  console.log(id, "green", green.filter((g) => g.k === 0 || g.k === 3).length, "water", green.filter((g) => g.k === 1).length, "pitches", green.filter((g) => g.k === 2).length, "trees", trees.length / 2);
}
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
  if (pavedMode) { await bakePaved(id, file, toXY, lat0, lon0, lat1, lon1, cos0); continue; }
  if (streetMode) { await bakeStreet(id, file, toXY, lat0, lon0, lat1, lon1, cos0); continue; }
  if (greenMode) { await bakeGreen(id, file, toXY, lat0, lon0, lat1, lon1, cos0); continue; }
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
