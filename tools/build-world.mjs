// Xom OSM (models-src/osm/qarshi-full.json, tools/fetch-osm.mjs) → o'yin uchun tayyor dunyo fayllari (public/world/):
//   meta.json    — dunyo boshi, katak o'lchami, chegaralar, kataklar ro'yxati
//   roads.json   — butun shahar yo'llari (navigatsiya, trafik, svetoforlar, xarita uchun — bir marta yuklanadi)
//   places.json  — nomli joylar (xaritada qidirish uchun)
//   tiles/i_j.json — har bir 400×400 m katakdagi binolar, parklar, suv, daraxtlar (mashina atrofida yuklanadi)
// Koordinatalar desimetrda (butun son) — fayllar kichik bo'lsin.
// Ishlatish: node tools/build-world.mjs
import { readFile, writeFile, mkdir, rm, rename } from 'node:fs/promises';
import { ORIGIN, project, TILE, tileOf, tileKey } from '../src/geo.js';
import { ROAD, GREEN } from '../src/roadTypes.js';

const src = JSON.parse(await readFile(new URL('../models-src/osm/qarshi-full.json', import.meta.url)));
const OUT = new URL('../public/world/', import.meta.url);
// Kataklar avval vaqtinchalik papkaga yoziladi, keyin bir zumda almashtiriladi — o'yin ochiq bo'lsa ham kataklar yo'qolmaydi
const TMP = new URL('tiles.tmp/', OUT), OLD = new URL('tiles.old/', OUT);
await rm(TMP, { recursive: true, force: true });
await mkdir(TMP, { recursive: true });

const dm = (v) => Math.round(v * 10);
const flatPts = (pts) => pts.flatMap(([x, z]) => [dm(x), dm(z)]);
const P = (g) => project(g.lat, g.lon);
const tiles = new Map();
const tile = (x, z) => {
  const k = tileKey(...tileOf(x, z));
  if (!tiles.has(k)) tiles.set(k, { b: [], g: [], w: [], wl: [], t: [] });
  return tiles.get(k);
};
const centroid = (pts) => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };

const roads = [], signals = [], bus = [], places = [];
let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
const ext = ([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };

for (const el of src.elements) {
  const t = el.tags || {};
  if (el.type === 'node') {
    const p = project(el.lat, el.lon);
    if (t.highway === 'traffic_signals') signals.push(dm(p[0]), dm(p[1]));
    else if (t.highway === 'bus_stop') bus.push(dm(p[0]), dm(p[1]));
    else if (t.natural === 'tree') tile(...p).t.push(dm(p[0]), dm(p[1]));
    if (t.name && (t.amenity || t.shop || t.tourism || t.office || t.leisure || t.historic))
      places.push([t['name:uz'] || t.name, t.amenity || t.shop || t.tourism || t.office || t.leisure || 'historic', dm(p[0]), dm(p[1])]);
    continue;
  }
  if (!el.geometry || el.geometry.length < 2) continue;
  const pts = el.geometry.map(P);
  const closed = pts.length > 3 && el.geometry[0].lat === el.geometry.at(-1).lat && el.geometry[0].lon === el.geometry.at(-1).lon;
  const c = centroid(pts);
  if (t.name && !t.highway && (t.building || t.amenity || t.shop || t.leisure || t.tourism || t.office))
    places.push([t['name:uz'] || t.name, t.amenity || t.shop || t.leisure || t.tourism || t.office || 'building', dm(c[0]), dm(c[1])]);

  if (t.highway && ROAD[t.highway]) {
    pts.forEach(ext);
    roads.push([t.highway, t['name:uz'] || t.name || '', t.oneway === 'yes' ? 1 : 0, parseInt(t.maxspeed) || 0, flatPts(pts)]);
  } else if (t.building && closed) {
    const shop = t.building === 'retail' || t.building === 'commercial' || !!t.shop || t.amenity === 'restaurant' || t.amenity === 'bank';
    // [id, tur, qavat, balandlik, do'konmi, kontur, vazifasi (amenity), tom rangi]
    tile(...c).b.push([el.id, t.building, parseFloat(t['building:levels']) || 0, parseFloat(t.height) || 0, shop ? 1 : 0, flatPts(pts), t.amenity || '', t['roof:colour'] || '']);
    ext(c);
  } else if (closed && (GREEN.has(t.leisure) || GREEN.has(t.landuse) || GREEN.has(t.natural))) {
    tile(...c).g.push(flatPts(pts));
  } else if (closed && (t.natural === 'water' || t.waterway === 'riverbank')) {
    tile(...c).w.push(flatPts(pts));
  } else if (t.waterway && !closed) {
    tile(...c).wl.push([t.waterway === 'river' ? 30 : t.waterway === 'canal' ? 8 : 2.5, flatPts(pts)]);
  }
}

const list = {};
let nb = 0;
for (const [k, d] of tiles) {
  await writeFile(new URL(`${k}.json`, TMP), JSON.stringify(d));
  list[k] = d.b.length;
  nb += d.b.length;
}
await rm(OLD, { recursive: true, force: true });
await rename(new URL('tiles/', OUT), OLD).catch(() => {});
await rename(TMP, new URL('tiles/', OUT));
await rm(OLD, { recursive: true, force: true });
const meta = { version: 1, origin: ORIGIN, tile: TILE, built: new Date().toISOString(), source: 'OpenStreetMap (ODbL)', bounds: [x0, z0, x1, z1].map(Math.round), tiles: list };
await writeFile(new URL('meta.json', OUT), JSON.stringify(meta));
await writeFile(new URL('roads.json', OUT), JSON.stringify({ roads, signals, bus }));
await writeFile(new URL('places.json', OUT), JSON.stringify(places));
console.log(`Yo'llar: ${roads.length}, binolar: ${nb}, kataklar: ${tiles.size}, joylar: ${places.length}, svetofor: ${signals.length / 2}, bekat: ${bus.length / 2}`);
console.log('Chegara (m):', meta.bounds);
