// Qarshi markazi xaritasini OpenStreetMap'dan yuklab public/qarshi.json ga saqlaydi.
// Ishlatish: npm run map
import { writeFile, mkdir } from 'node:fs/promises';
const [lat, lon, d] = [38.8606, 65.7891, 0.012];
// Sharq tomoni kengroq: eski shahar (Odina, Sardoba, Bektemir, Qilichboy madrasalari) ham kirsin
const E = 0.021;
const b = `(${lat - d},${lon - d},${lat + d},${lon + E})`;
const q = `[out:json][timeout:90];(
  way["highway"]${b};
  way["building"]${b};
  way["leisure"~"park|garden|pitch|stadium"]${b};
  way["landuse"~"grass|recreation_ground|cemetery|forest|orchard"]${b};
  way["natural"~"water|wood|scrub"]${b};
  way["waterway"]${b};
  node["natural"="tree"]${b};
  node["highway"~"traffic_signals|street_lamp|bus_stop"]${b};
);out geom;`;
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: 'data=' + encodeURIComponent(q),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'qashqadaryo-drive/0.1', Accept: 'application/json' },
});
if (!res.ok) throw new Error('Overpass xatosi: ' + res.status);
const json = await res.json();
await mkdir(new URL('../public/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/qarshi.json', import.meta.url), JSON.stringify({ center: [lat, lon], elements: json.elements }));
const count = {};
for (const e of json.elements) { const t = e.tags || {}; const k = t.building ? 'bino' : t.highway && e.type === 'way' ? "yo'l" : t.natural === 'tree' ? 'daraxt' : t.highway || t.leisure || t.landuse || t.natural || t.waterway || 'boshqa'; count[k] = (count[k] || 0) + 1; }
console.log('Saqlandi:', json.elements.length, 'obyekt', count);
