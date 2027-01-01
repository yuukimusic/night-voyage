// Builds geo.json: projected country paths, bboxes, adjacency (land + sea routes)
const fs = require("fs");
const wc = require("world-countries");
const topo = require("world-atlas/countries-50m.json");
const tc = require("topojson-client");
const ts = require("topojson-simplify");
const d3 = require("d3-geo");
const ct = require("countries-and-timezones");

const CAPS = require("./capitals.json");
const EXTRA = ["VAT", "UNK", "COK", "NIU"];
const sel = wc.filter(c => c.unMember || EXTRA.includes(c.cca3));
const byNum = {}; sel.forEach(c => { if (c.ccn3) byNum[c.ccn3] = c; });

// simplify
let t = ts.presimplify(topo);
t = ts.simplify(t, ts.quantile(t, 0.12));
// merge Somaliland into Somalia, N. Cyprus into Cyprus
const geoms = t.objects.countries.geometries;
function mergeInto(targetId, otherName) {
  const tgt = geoms.find(g => g.id === targetId), oth = geoms.find(g => g.properties.name === otherName);
  if (!tgt || !oth) return;
  const merged = tc.merge(t, [tgt, oth]);
  return merged;
}
const mergedGeo = { "706": mergeInto("706", "Somaliland"), "196": mergeInto("196", "N. Cyprus") };
const feats = tc.feature(t, t.objects.countries).features
  .filter(f => !["Somaliland", "N. Cyprus", "Antarctica", "Fr. S. Antarctic Lands", "Heard I. and McDonald Is.", "S. Geo. and the Is."].includes(f.properties.name));
feats.forEach(f => { if (mergedGeo[f.id]) f.geometry = mergedGeo[f.id]; });

const topo10 = require("world-atlas/countries-10m.json");
let t10 = ts.presimplify(topo10); t10 = ts.simplify(t10, 1e-9);
const f10 = tc.feature(t10, t10.objects.countries).features;
function feat10(c) { const cand = f10.filter(x => c.cca3 === "UNK" ? x.properties.name === "Kosovo" : x.id === c.ccn3); cand.sort((a, b) => d3.geoArea(b) - d3.geoArea(a)); return cand[0]; }
const W = 1000;
const proj = d3.geoNaturalEarth1().rotate([-150, 0]).fitWidth(W, { type: "Sphere" });
const H = Math.ceil(d3.geoPath(proj).bounds({ type: "Sphere" })[1][1]);
const path = d3.geoPath(proj).digits(1);
const pathFine = d3.geoPath(proj).digits(3);

function codeOf(f) {
  if (f.properties.name === "Kosovo") return "UNK";
  return byNum[f.id] ? byNum[f.id].cca3 : null;
}
function polys(g) { return g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; }

const out = { W, H, bg: [], c: {} };
const featByCode = {};
for (const f of feats) {
  const code = codeOf(f);
  if (!code) { const d = path(f); if (d) out.bg.push(d); continue; }
  if (!featByCode[code] || d3.geoArea(f) > d3.geoArea(featByCode[code])) featByCode[code] = f;
}

for (const c of sel) {
  const code = c.cca3; let f = featByCode[code]; let P = path;
  { let small = !f; if (f) { const b = path.bounds(f); small = (b[1][0] - b[0][0]) < 8 && (b[1][1] - b[0][1]) < 8; }
    if (small) { const h = feat10(c); if (h) { f = h; P = pathFine; } } }
  if (code === "VAT") { f = { type: "Feature", geometry: { type: "Polygon", coordinates: [[[12.4457,41.9030],[12.4470,41.9010],[12.4510,41.9010],[12.4560,41.9002],[12.4583,41.9028],[12.4547,41.9070],[12.4500,41.9075],[12.4457,41.9030]].reverse()] } }; P = d3.geoPath(proj).digits(4); }
  const e = { n: c.name.common, ll: c.latlng, area: c.area, reg: c.region, sub: c.subregion, a2: c.cca2, lang: Object.keys(c.languages || {}), cap: c.capital?.[0] || "", capll: c.capitalInfo?.latlng };
  if (f) { // fix inverted rings per polygon
    const fixP = p => d3.geoArea({ type: "Polygon", coordinates: p }) > 2 * Math.PI ? p.map(r => r.slice().reverse()) : p;
    const gm = f.geometry; const ng = gm.type === "Polygon" ? { type: "Polygon", coordinates: fixP(gm.coordinates) } : { type: "MultiPolygon", coordinates: gm.coordinates.map(fixP) };
    f = { type: "Feature", id: f.id, properties: f.properties, geometry: ng };
  }
  if (f) {
    e.d = P(f);
    // main parts: polygons within 2000km of largest polygon
    const ps = polys(f.geometry).map(p => ({ p, a: d3.geoArea({ type: "Polygon", coordinates: p }), c: d3.geoCentroid({ type: "Polygon", coordinates: p }) }));
    ps.sort((a, b) => b.a - a.a);
    const big = ps[0];
    const bx = proj(big.c)[0];
    // chain clustering: keep parts within 1000km of an already kept part (keeps Alaska, Arctic islands; drops Hawaii, overseas territories)
    const smp = p => { const r = p[0], st = Math.max(1, Math.floor(r.length / 40)), o = []; for (let i = 0; i < r.length; i += st) o.push(r[i]); return o; };
    ps.forEach(q => q.s = smp(q.p));
    const near = (a, b) => { if (d3.geoDistance(a.c, b.c) * 6371 > 6000) return false; for (const x of a.s) for (const y of b.s) if (d3.geoDistance(x, y) * 6371 < (["USA","CAN"].includes(code) ? 1000 : 700)) return true; return false; };
    const main = [big]; let grew = true;
    const cand = ps.filter(q => q !== big && Math.abs(proj(q.c)[0] - bx) < W / 2);
    while (grew) { grew = false; for (const q of cand) { if (main.includes(q)) continue; if (main.some(m => near(m, q))) { main.push(q); grew = true; } } }
    const mg = { type: "MultiPolygon", coordinates: main.map(q => q.p) };
    if (main.length !== ps.length) e.m = P(mg);
    const b = path.bounds(mg);
    e.bb = b.flat().map(v => +v.toFixed(P === path ? 1 : 3));
    e.la = +Math.sqrt(path.area(f)).toFixed(4);
    const ce = proj(d3.geoCentroid(mg));
    e.cx = +ce[0].toFixed(3); e.cy = +ce[1].toFixed(3);
    e._geom = f.geometry;
  } else {
    const p = proj([c.latlng[1], c.latlng[0]]);
    e.cx = +p[0].toFixed(1); e.cy = +p[1].toFixed(1);
    e.bb = [e.cx - 1, e.cy - 1, e.cx + 1, e.cy + 1];
    e._pt = [c.latlng[1], c.latlng[0]];
  }
  { const ll = CAPS[code]; const p = ll ? proj([ll[1], ll[0]]) : null;
    if (!ll) console.log("no capital", code);
    if (p && code !== "VAT") { e.kx = +p[0].toFixed(3); e.ky = +p[1].toFixed(3);
      if (f && !d3.geoContains(f, [ll[1], ll[0]]) && (e.la || 0) > 4) console.log("capital outside shape", code); }
    else { e.kx = e.cx; e.ky = e.cy; } }
  const w = e.bb[2] - e.bb[0], h = e.bb[3] - e.bb[1];
  if (w < 8 && h < 8) e.tiny = 1;
  out.c[code] = e;
}

// ---- adjacency ----
const codes = Object.keys(out.c);
const edges = {}; // "A|B" -> weight
function addEdge(a, b, w) {
  if (a === b || !out.c[a] || !out.c[b]) return;
  const k = [a, b].sort().join("|");
  if (edges[k] === undefined || edges[k] > w) edges[k] = w;
}
for (const c of sel) for (const b of c.borders || []) addEdge(c.cca3, b, 1);

// sample points for distance
function samplePts(e) {
  if (e._pt) return [e._pt];
  const pts = [];
  for (const p of polys(e._geom)) for (const ring of p.slice(0, 1)) {
    const step = Math.max(1, Math.floor(ring.length / 60));
    for (let i = 0; i < ring.length; i += step) pts.push(ring[i]);
  }
  return pts;
}
const P = {}; codes.forEach(k => P[k] = samplePts(out.c[k]));
const distCache = {};
const LL = {}; codes.forEach(k => { const e = out.c[k]; LL[k] = [e.ll[1], e.ll[0]]; });
function cand(k, n) { return codes.filter(o => o !== k).map(o => [o, d3.geoDistance(LL[k], LL[o])]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]); }
function dist(a, b) {
  const k = a < b ? a + b : b + a; if (distCache[k] !== undefined) return distCache[k];
  let m = Infinity;
  for (const p of P[a]) for (const q of P[b]) { const d = d3.geoDistance(p, q); if (d < m) m = d; }
  return distCache[k] = m * 6371;
}
const STRAIT_KM = 700;
const wOf = km => km < STRAIT_KM ? 1 : 3;

// explicit routes [a,b,weight]
const routes = [
  ["GBR", "FRA", 1], ["GBR", "IRL", 1], ["GBR", "NLD", 1], ["GBR", "BEL", 1], ["ESP", "MAR", 1], ["DNK", "SWE", 1], ["DNK", "NOR", 1],
  ["EST", "FIN", 1], ["ITA", "MLT", 1], ["ITA", "ALB", 1], ["ITA", "TUN", 1], ["GRC", "CYP", 1], ["TUR", "CYP", 1],
  ["JPN", "KOR", 1], ["JPN", "RUS", 1], ["JPN", "CHN", 1], ["IND", "LKA", 1], ["LKA", "MDV", 1], ["IND", "MDV", 1],
  ["SAU", "BHR", 1], ["QAT", "BHR", 1], ["YEM", "DJI", 1], ["SAU", "EGY", 1], ["MOZ", "MDG", 1], ["MDG", "MUS", 1], ["MUS", "SYC", 3], ["MDG", "COM", 1],
  ["MYS", "SGP", 1], ["IDN", "SGP", 1], ["PHL", "MYS", 1], ["AUS", "PNG", 1], ["AUS", "IDN", 3], ["AUS", "NZL", 3], ["AUS", "TLS", 1],
  ["USA", "CUB", 1], ["USA", "BHS", 1], ["VEN", "TTO", 1], ["GNQ", "STP", 1], ["SEN", "CPV", 1],
  // ocean
  ["JPN", "USA", 3], ["RUS", "USA", 3], ["GBR", "CAN", 3], ["PRT", "BRA", 3], ["BRA", "SEN", 3], ["ZAF", "AUS", 3], ["CHL", "NZL", 3], ["ISL", "GBR", 3], ["ISL", "NOR", 3], ["ISL", "CAN", 3],
];
routes.forEach(([a, b, w]) => addEdge(a, b, w));

// islands / no-neighbour: connect to nearest 2
const deg = k => Object.keys(edges).filter(e => e.split("|").includes(k)).length;
for (const k of codes) {
  const landN = (sel.find(c => c.cca3 === k).borders || []).length;
  if (landN > 0) continue;
  const near = cand(k, 12).map(o => [o, dist(k, o)]).sort((a, b) => a[1] - b[1]).slice(0, 2);
  for (const [o, d] of near) addEdge(k, o, wOf(d));
}
// connectivity
function comps() {
  const adj = {}; codes.forEach(k => adj[k] = []);
  for (const e in edges) { const [a, b] = e.split("|"); adj[a].push(b); adj[b].push(a); }
  const seen = {}, res = [];
  for (const k of codes) if (!seen[k]) { const st = [k], cp = []; seen[k] = 1; while (st.length) { const x = st.pop(); cp.push(x); for (const y of adj[x]) if (!seen[y]) { seen[y] = 1; st.push(y); } } res.push(cp); }
  return res;
}
let cs;
while ((cs = comps()).length > 1) {
  cs.sort((a, b) => a.length - b.length);
  const small = cs[0], rest = cs.slice(1).flat();
  let best = null;
  const restSet = new Set(rest);
  for (const a of small) for (const b of cand(a, 40).filter(x => restSet.has(x))) { const d = dist(a, b); if (!best || d < best[2]) best = [a, b, d]; }
  console.log("link component", small.join(","), "->", best[1], Math.round(best[2]) + "km");
  addEdge(best[0], best[1], wOf(best[2]));
}
out.e = Object.entries(edges).map(([k, w]) => [...k.split("|"), w]);

// timezone of capital (standard offset vs JST)
const capTZ = { USA: "America/New_York", RUS: "Europe/Moscow", CAN: "America/Toronto", BRA: "America/Sao_Paulo", AUS: "Australia/Sydney", MEX: "America/Mexico_City", IDN: "Asia/Jakarta", KAZ: "Asia/Almaty", MNG: "Asia/Ulaanbaatar", CHL: "America/Santiago", ECU: "America/Guayaquil", ESP: "Europe/Madrid", PRT: "Europe/Lisbon", FRA: "Europe/Paris", NZL: "Pacific/Auckland", KIR: "Pacific/Tarawa", FSM: "Pacific/Pohnpei", PNG: "Pacific/Port_Moresby", COD: "Africa/Kinshasa", ARG: "America/Argentina/Buenos_Aires", GBR: "Europe/London", NLD: "Europe/Amsterdam", DNK: "Europe/Copenhagen", UKR: "Europe/Kiev", MYS: "Asia/Kuala_Lumpur", UZB: "Asia/Tashkent", COK: "Pacific/Rarotonga", NIU: "Pacific/Niue", PLW: "Pacific/Palau", MHL: "Pacific/Majuro", CHN: "Asia/Shanghai", UNK: "Europe/Belgrade" };
function offMin(tz, date) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" });
  const s = f.formatToParts(date).find(p => p.type === "timeZoneName").value; // GMT+05:30
  const m = s.match(/GMT([+-])(\d\d):?(\d\d)?/); if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (parseInt(m[2]) * 60 + parseInt(m[3] || 0));
}
for (const k of codes) {
  const e = out.c[k];
  let tz = capTZ[k];
  if (!tz) { const z = ct.getCountry(e.a2); tz = z && z.timezones && z.timezones[0]; }
  if (!tz) { console.log("no tz", k); continue; }
  try {
    const a = offMin(tz, new Date("2026-01-15T00:00:00Z")), b = offMin(tz, new Date("2026-07-15T00:00:00Z"));
    e.tz = Math.min(a, b) - 540; if (a !== b) e.dst = 1;
  } catch (er) { console.log("tz err", k, tz); }
}

for (const k of codes) { delete out.c[k]._geom; delete out.c[k]._pt; }
fs.writeFileSync("geo.json", JSON.stringify(out));
console.log("countries", codes.length, "edges", out.e.length, "size", fs.statSync("geo.json").size);
const degs = codes.map(k => [k, deg(k)]).filter(x => x[1] === 0); console.log("deg0", degs);
