// Butun Qarshi shahri (OSM chegarasi: relation 15606915) uchun xom OSM ma'lumotini yuklab oladi.
// Natija: models-src/osm/qarshi-full.json (gitga kirmaydi). Keyin: node tools/build-world.mjs
// Ishlatish: node tools/fetch-osm.mjs
import { writeFile, mkdir } from 'node:fs/promises';

// Shahar chegarasining to'rtburchagi + 300 m zaxira
const B = { s: 38.785366 - 0.003, w: 65.7298402 - 0.004, n: 38.903644 + 0.003, e: 65.862412 + 0.004 };
const b = `(${B.s},${B.w},${B.n},${B.e})`;
const q = `[out:json][timeout:300][maxsize:536870912];(
  way["highway"]${b};
  way["building"]${b};
  way["leisure"~"park|garden|pitch|stadium"]${b};
  way["landuse"~"grass|recreation_ground|cemetery|forest|orchard"]${b};
  way["natural"~"water|wood|scrub"]${b};
  way["waterway"]${b};
  node["natural"="tree"]${b};
  node["highway"~"traffic_signals|street_lamp|bus_stop"]${b};
  node["name"]["amenity"]${b};
  node["name"]["shop"]${b};
  node["name"]["tourism"]${b};
  node["name"]["office"]${b};
  node["name"]["leisure"]${b};
  node["name"]["historic"]${b};
);out geom;`;
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: 'data=' + encodeURIComponent(q),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'qashqadaryo-drive/0.1', Accept: 'application/json' },
});
if (!res.ok) throw new Error('Overpass xatosi: ' + res.status + ' ' + (await res.text()).slice(0, 300));
const json = await res.json();
await mkdir(new URL('../models-src/osm/', import.meta.url), { recursive: true });
await writeFile(new URL('../models-src/osm/qarshi-full.json', import.meta.url), JSON.stringify({ bounds: B, fetched: new Date().toISOString(), elements: json.elements }));
console.log('Saqlandi:', json.elements.length, 'obyekt');
